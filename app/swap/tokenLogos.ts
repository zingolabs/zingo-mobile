import { Buffer } from 'buffer';
import { nymGet } from '@app/walletBackend/utils/nymRequest';

/** A logo as the picker can draw it: a data URI, none yet, or none at all. */
export type LogoState =
  { kind: 'ready'; uri: string } | { kind: 'loading' } | { kind: 'failed' };

const LOGO_TIMEOUT_MS = 45_000;
const LOGO_MAX_BODY = 256 * 1024;
/** The picker lists hundreds of tokens: a few downloads at a time keep the mixnet free for the wallet. */
const MAX_PARALLEL = 3;
/** What the kept logos may weigh together, as zingo-pc #553 caps it: the oldest go first. */
const CACHE_MAX_BYTES = 16 * 1024 * 1024;

const SIGNATURES: ReadonlyArray<{
  mime: string;
  test: (b: Buffer) => boolean;
}> = [
  {
    mime: 'image/png',
    test: b => b.subarray(0, 4).toString('hex') === '89504e47',
  },
  {
    mime: 'image/jpeg',
    test: b => b.subarray(0, 3).toString('hex') === 'ffd8ff',
  },
  {
    mime: 'image/gif',
    test: b => b.subarray(0, 4).toString('latin1') === 'GIF8',
  },
  {
    mime: 'image/webp',
    test: b =>
      b.subarray(0, 4).toString('latin1') === 'RIFF' &&
      b.subarray(8, 12).toString('latin1') === 'WEBP',
  },
];

/** The data URI of an image the app can draw, read from its first bytes, or none. */
export function logoDataUri(body: Buffer): string | undefined {
  const signature = SIGNATURES.find(s => s.test(body));
  return signature
    ? `data:${signature.mime};base64,${body.toString('base64')}`
    : undefined;
}

const states: Map<string, LogoState> = new Map();
const listeners: Map<string, Set<() => void>> = new Map();
const queue: string[] = [];
let running = 0;
let cachedBytes = 0;

const weightOf = (state: LogoState | undefined): number =>
  state?.kind === 'ready' ? state.uri.length : 0;

/** Drops the oldest settled logos until the kept ones fit the cap. */
const evict = () => {
  for (const [url, state] of states) {
    if (cachedBytes <= CACHE_MAX_BYTES) {
      return;
    }
    if (state.kind !== 'loading') {
      states.delete(url);
      cachedBytes -= weightOf(state);
    }
  }
};

/** A settled logo, and whether it is kept: a request Nym did not carry is asked again on the next mount. */
type Outcome = { state: LogoState; keep: boolean };

const settle = (url: string, { state, keep }: Outcome) => {
  cachedBytes -= weightOf(states.get(url));
  states.delete(url);
  if (keep) {
    states.set(url, state);
    cachedBytes += weightOf(state);
    evict();
  }
  listeners.get(url)?.forEach(listener => listener());
};

const download = async (url: string): Promise<Outcome> => {
  const answer = await nymGet(url, {
    timeoutMs: LOGO_TIMEOUT_MS,
    maxBody: LOGO_MAX_BODY,
  });
  if (answer.kind === 'failed') {
    return { state: { kind: 'failed' }, keep: false };
  }
  const uri =
    answer.status >= 200 && answer.status <= 299
      ? logoDataUri(answer.body)
      : undefined;
  return {
    state: uri ? { kind: 'ready', uri } : { kind: 'failed' },
    keep: true,
  };
};

const pump = () => {
  while (running < MAX_PARALLEL && queue.length > 0) {
    const url = queue.shift();
    if (url === undefined) {
      return;
    }
    running += 1;
    download(url)
      .catch((): Outcome => ({ state: { kind: 'failed' }, keep: false }))
      .then(outcome => {
        running -= 1;
        settle(url, outcome);
        pump();
      });
  }
};

/** The logo of `url` as known now, asking for it over Nym when it is not known. */
export function logoState(url: string): LogoState {
  const known = states.get(url);
  if (known) {
    return known;
  }
  states.set(url, { kind: 'loading' });
  queue.push(url);
  pump();
  return { kind: 'loading' };
}

/** The logo of `url` as settled, without asking for it: one Nym did not carry reads as failed. */
export function settledLogo(url: string): LogoState {
  return states.get(url) ?? { kind: 'failed' };
}

/** Calls `listener` when the logo of `url` settles, answering the unsubscribe. */
export function watchLogo(url: string, listener: () => void): () => void {
  const set = listeners.get(url) ?? new Set();
  set.add(listener);
  listeners.set(url, set);
  return () => {
    set.delete(listener);
  };
}

/** Forgets every logo, for tests. */
export function clearLogos(): void {
  states.clear();
  listeners.clear();
  queue.length = 0;
  running = 0;
  cachedBytes = 0;
}
