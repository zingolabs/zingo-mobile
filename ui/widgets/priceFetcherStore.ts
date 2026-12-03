import { useSyncExternalStore } from 'react';
import { AppState, NativeEventSubscription } from 'react-native';
import { ErrorKeyed, errorKeyed } from '@app/AppState';
import { getZecPrice } from '@app/walletBackend';
import { FiatCode } from '@app/price/fiatCurrencies';
import { fetchFiatPrice } from '@app/price/fiatPrice';
import { MixnetStatusKey } from '@app/walletBackend/transforms/mixnetView';

export const PRICE_REFRESH_MIN_MS = 45_000;
export const PRICE_REFRESH_MAX_MS = 75_000;
const PRICE_FETCH_TIMEOUT_MS = 30_000;
const FETCH_BURST_COOLDOWN_MS = 5_000;
const NATIVE_CALL_TTL_MS = 2 * PRICE_REFRESH_MAX_MS;

type PriceInputs = {
  setZecPrice: (price: number, date: number, usd: number) => void;
  currency: FiatCode;
  mixnetStatusKey: MixnetStatusKey;
  priceFetchable: boolean;
};

type PriceSurfaceSnapshot = {
  loading: boolean;
  nextFetchAt: number;
  nextFetchDelayMs: number;
  surfaceActive: boolean;
  // The last fetch ended without a price.
  failed: boolean;
};

type Cadence =
  | { state: 'idle' }
  | {
      state: 'armed';
      timer: ReturnType<typeof setTimeout>;
      deadline: number;
      delayMs: number;
    }
  | { state: 'due'; deadline: number; delayMs: number };

/** ZEC's price in the chosen currency, and in USD when that is known (0 otherwise). */
type Quote =
  | { kind: 'quote'; price: number; usd: number }
  | ErrorKeyed<'info.error-price-fetch' | 'info.error-price-payload'>;

type NativeFlight =
  | { state: 'none' }
  | {
      state: 'inFlight';
      call: Promise<Quote>;
      currency: FiatCode;
      startedAt: number;
    };

type PriceAttempt = Quote | { kind: 'timeout' };

const TIMED_OUT: PriceAttempt = { kind: 'timeout' };

let loading = false;
let entryPending = false;
let deps: PriceInputs | undefined;
let cadence: Cadence = { state: 'idle' };
let attachCount = 0;
let sessionEpoch = 0;
let appStateSub: NativeEventSubscription | undefined;
let appAway = false;
let lastFetchStartAt = 0;
let lastSuccessAt = 0;
let lastReturnFetchAt = 0;
let lastFetchFailed = false;
let nativeFlight: NativeFlight = { state: 'none' };
const listeners = new Set<() => void>();

let snapshotCache: PriceSurfaceSnapshot = {
  loading: false,
  nextFetchAt: 0,
  nextFetchDelayMs: 0,
  surfaceActive: false,
  failed: false,
};

function emit(): void {
  for (const l of listeners) l();
}

function clearAuto(): void {
  if (cadence.state === 'armed') {
    clearTimeout(cadence.timer);
  }
  cadence = { state: 'idle' };
  emit();
}

function surfaceMayFetch(): boolean {
  return (
    deps !== undefined &&
    deps.mixnetStatusKey === 'mixnet.status.ready' &&
    deps.priceFetchable &&
    attachCount > 0 &&
    !appAway
  );
}

function scheduleAuto(): void {
  clearAuto();
  if (!surfaceMayFetch()) return;
  const delayMs = Math.round(
    PRICE_REFRESH_MIN_MS +
      Math.random() * (PRICE_REFRESH_MAX_MS - PRICE_REFRESH_MIN_MS),
  );
  const deadline = Date.now() + delayMs;
  cadence = {
    state: 'armed',
    deadline,
    delayMs,
    timer: setTimeout(() => {
      cadence = { state: 'due', deadline, delayMs };
      doFetch().catch(() => {});
    }, delayMs),
  };
  emit();
}

/** Times one price call over the mixnet and logs how long it took and whether it answered. */
async function timed<T extends { kind: string }>(
  label: string,
  call: Promise<T>,
): Promise<T> {
  const start = Date.now();
  console.log('PRICE', label, 'asked');
  const outcome = await call;
  console.log('PRICE', label, outcome.kind, `${Date.now() - start} ms`);
  return outcome;
}

/** Asks zingolib for the USD price and, for another currency, the mixnet sources for that one too. */

async function quoteIn(currency: FiatCode): Promise<Quote> {
  if (currency === 'USD') {
    const usd = await timed('USD', getZecPrice());
    return usd.kind === 'zecPrice'
      ? { kind: 'quote', price: usd.usd, usd: usd.usd }
      : usd;
  }
  const [fiat, usd] = await Promise.all([
    timed(currency, fetchFiatPrice(currency)),
    timed('USD', getZecPrice()),
  ]);
  return fiat.kind === 'fiatPrice'
    ? {
        kind: 'quote',
        price: fiat.price,
        usd: usd.kind === 'zecPrice' ? usd.usd : 0,
      }
    : fiat;
}

// A wedged native call is reused until its TTL, then replaced.
function startNativeCall(currency: FiatCode): Promise<Quote> {
  if (
    nativeFlight.state === 'inFlight' &&
    nativeFlight.currency === currency &&
    Date.now() - nativeFlight.startedAt <= NATIVE_CALL_TTL_MS
  ) {
    return nativeFlight.call;
  }
  const launched: Promise<Quote> = quoteIn(currency).finally(() => {
    if (nativeFlight.state === 'inFlight' && nativeFlight.call === launched) {
      nativeFlight = { state: 'none' };
    }
  });
  nativeFlight = {
    state: 'inFlight',
    call: launched,
    currency,
    startedAt: Date.now(),
  };
  return launched;
}

// A rejected native call becomes an error outcome; a slow one times out.
async function boundedAttempt(currency: FiatCode): Promise<PriceAttempt> {
  let bound: ReturnType<typeof setTimeout> | undefined;
  const expiry = new Promise<PriceAttempt>(resolve => {
    bound = setTimeout(() => resolve(TIMED_OUT), PRICE_FETCH_TIMEOUT_MS);
  });
  try {
    return await Promise.race<PriceAttempt>([
      startNativeCall(currency),
      expiry,
    ]);
  } catch (thrown: unknown) {
    return errorKeyed('info.error-price-fetch', String(thrown));
  } finally {
    clearTimeout(bound);
  }
}

async function doFetch(): Promise<void> {
  if (loading || !surfaceMayFetch() || !deps) {
    return;
  }
  const d = deps;
  const epoch = sessionEpoch;

  loading = true;
  lastFetchStartAt = Date.now();
  emit();
  try {
    let attempt = await boundedAttempt(d.currency);
    if (
      attempt.kind === 'error' &&
      epoch === sessionEpoch &&
      surfaceMayFetch()
    ) {
      attempt = await boundedAttempt(d.currency);
    }

    if (epoch !== sessionEpoch) {
      return;
    }
    lastFetchFailed = attempt.kind !== 'quote';
    if (attempt.kind === 'quote') {
      entryPending = false;
      lastSuccessAt = Date.now();
      d.setZecPrice(attempt.price, lastSuccessAt, attempt.usd);
    }
  } finally {
    if (epoch === sessionEpoch) {
      loading = false;
      scheduleAuto();
      emit();
      if (entryPending) {
        entryPending = false;
        if (surfaceMayFetch() && deps) {
          lastReturnFetchAt = Date.now();
          doFetch().catch(() => {});
        }
      }
    }
  }
}

function entryOrSchedule(): void {
  if (!surfaceMayFetch() || loading || cadence.state === 'armed') {
    return;
  }
  if (
    Date.now() - lastFetchStartAt < FETCH_BURST_COOLDOWN_MS ||
    Date.now() - lastSuccessAt < PRICE_REFRESH_MIN_MS
  ) {
    scheduleAuto();
  } else {
    doFetch().catch(() => {});
  }
}

// Only foregroundReturned ends the pause, because 'active' can be a locked wallet.
function onAppStateChange(next: string): void {
  if (next === 'background') {
    appAway = true;
    entryPending = false;
    clearAuto();
  }
}

export const priceFetcherStore = {
  setDeps(d: PriceInputs): void {
    if (deps && deps.currency !== d.currency) {
      sessionEpoch++;
      loading = false;
      entryPending = false;
      lastFetchStartAt = 0;
      lastSuccessAt = 0;
      lastFetchFailed = false;
      nativeFlight = { state: 'none' };
      clearAuto();
    }
    deps = d;
    if (!surfaceMayFetch()) {
      clearAuto();
      entryPending = false;
      return;
    }
    entryOrSchedule();
  },
  attach(): () => void {
    attachCount++;
    if (attachCount === 1) {
      appAway = AppState.currentState === 'background';
      appStateSub = AppState.addEventListener('change', onAppStateChange);
      entryOrSchedule();
    }
    return () => {
      attachCount--;
      if (attachCount === 0) {
        sessionEpoch++;
        appStateSub?.remove();
        appStateSub = undefined;
        entryPending = false;
        loading = false;
        lastFetchStartAt = 0;
        lastSuccessAt = 0;
        lastReturnFetchAt = 0;
        lastFetchFailed = false;
        nativeFlight = { state: 'none' };
        deps = undefined;
        clearAuto();
      }
    };
  },
  foregroundReturned(): void {
    appAway = false;
    emit();
    if (!surfaceMayFetch()) return;
    if (loading) {
      entryPending = true;
    } else if (
      Date.now() - lastSuccessAt < FETCH_BURST_COOLDOWN_MS ||
      Date.now() - lastReturnFetchAt < FETCH_BURST_COOLDOWN_MS
    ) {
      if (cadence.state !== 'armed') {
        scheduleAuto();
      }
    } else {
      lastReturnFetchAt = Date.now();
      doFetch().catch(() => {});
    }
  },
  snapshot(): PriceSurfaceSnapshot {
    const next: PriceSurfaceSnapshot = {
      loading,
      nextFetchAt: cadence.state === 'idle' ? 0 : cadence.deadline,
      nextFetchDelayMs: cadence.state === 'idle' ? 0 : cadence.delayMs,
      surfaceActive: surfaceMayFetch(),
      failed: lastFetchFailed,
    };
    if (
      next.loading !== snapshotCache.loading ||
      next.nextFetchAt !== snapshotCache.nextFetchAt ||
      next.nextFetchDelayMs !== snapshotCache.nextFetchDelayMs ||
      next.surfaceActive !== snapshotCache.surfaceActive ||
      next.failed !== snapshotCache.failed
    ) {
      snapshotCache = next;
    }
    return snapshotCache;
  },
  resetForTests(): void {
    lastFetchStartAt = 0;
    lastSuccessAt = 0;
    lastReturnFetchAt = 0;
    lastFetchFailed = false;
    entryPending = false;
    nativeFlight = { state: 'none' };
    loading = false;
    clearAuto();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function usePriceFetcherStore(): PriceSurfaceSnapshot {
  return useSyncExternalStore(
    priceFetcherStore.subscribe,
    priceFetcherStore.snapshot,
  );
}

export type PriceHealth = 'live' | 'stale' | 'absent';

// A live price mutes when the last fetch failed, not by its age. An
// omitted date is a historical conversion and reads live.
export function usePriceHealth(priceDate: number | undefined): PriceHealth {
  const { failed } = usePriceFetcherStore();
  if (priceDate === 0) {
    return 'absent';
  }
  return priceDate !== undefined && failed ? 'stale' : 'live';
}
