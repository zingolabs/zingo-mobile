import { ZNS } from 'zcashname-sdk';
import { ChainNameEnum } from '@app/AppState';
import { znsName } from './znsName';

// Zcash Name Service (ZNS) resolution for the Send recipient field.
//
// The lookup is a clearnet request to the ZNS indexer. It does not go through
// the mixnet, so it discloses to that indexer which name this IP is about to
// pay. That is an accepted trade-off, taken deliberately and matching zingo-pc.
//
// zingo-pc drives this same SDK from its Electron main process because its
// renderer cannot reach the network (CSP, CORS from file://, sandboxing).
// React Native has no such restriction, so the SDK is called directly here —
// and using the SDK rather than hand-rolling the JSON-RPC keeps the protocol
// details somebody else's to maintain.

const RESOLVE_TIMEOUT_MS = 5000;
const CACHE_TTL_MS = 5 * 60 * 1000;

/** A registry action on a name. */
export type ZnsAction =
  | 'CLAIM'
  | 'BUY'
  | 'SALE'
  | 'UPDATE'
  | 'LIST'
  | 'AUCTION'
  | 'DELIST'
  | 'RELEASE';

const ZNS_ACTIONS: readonly ZnsAction[] = [
  'CLAIM',
  'BUY',
  'SALE',
  'UPDATE',
  'LIST',
  'AUCTION',
  'DELIST',
  'RELEASE',
];

/** The known action the indexer reported, read in any letter case. */
const toZnsAction = (raw: unknown): ZnsAction | undefined =>
  typeof raw === 'string'
    ? ZNS_ACTIONS.find(action => action === raw.toUpperCase())
    : undefined;

/** Whether the action gave the name a new owner. */
export const isNewOwnerAction = (action: ZnsAction | undefined): boolean =>
  action === 'CLAIM' || action === 'BUY' || action === 'SALE';

export type ZnsResolution =
  | { ok: true; address: string; action?: ZnsAction }
  | { ok: false; reason: 'not-found' | 'network' | 'unsupported-chain' };

/** One entry of a name's history at its place in the chain. */
export type ZnsEvent = {
  action?: ZnsAction;
  address?: string;
  height: number;
  index: number;
};

/** The history of a name, or `unread` when the indexer gave none. */
export type ZnsHistory =
  { kind: 'history'; events: ZnsEvent[] } | { kind: 'unread' };

const HISTORY_PAGE = 100;
const HISTORY_PAGES = 10;

// The resolver runs off a debounced keystroke, so the client is kept per
// network rather than rebuilt on every lookup.
const clients: Map<string, ZNS> = new Map();

const clientFor = (chainName: ChainNameEnum): ZNS | null => {
  const network =
    chainName === ChainNameEnum.mainChainName
      ? 'mainnet'
      : chainName === ChainNameEnum.testChainName
        ? 'testnet'
        : // Regtest is a local dev chain with no ZNS indexer.
          null;
  if (!network) {
    return null;
  }
  const cached = clients.get(network);
  if (cached) {
    return cached;
  }
  const client = new ZNS({ network });
  clients.set(network, client);
  return client;
};

export { isSameZnsAlias, isZnsAlias } from './znsName';

/** Found names and names nobody holds, by chain and name, for five minutes. */
const cache: Map<string, { found: ZnsResolution; until: number }> = new Map();

/** Forgets every cached answer. */
export const clearZnsCache = (): void => cache.clear();

/**
 * Resolve "alice.zcash" (or "alice.zec") to the unified address it points at.
 *
 * Never throws. An unreachable indexer, a malformed answer or the 5s deadline
 * all come back as `network`. The SDK's fetch takes no abort signal, so the
 * deadline stops us waiting on the request rather than cancelling it.
 * `fresh` skips the cache: the lookup right before a payment must see a
 * change made a minute ago.
 */
export const resolveZnsName = async (
  alias: string,
  chainName: ChainNameEnum,
  { fresh = false }: { fresh?: boolean } = {},
): Promise<ZnsResolution> => {
  // A name the protocol would refuse cannot be registered, so it resolves to
  // nothing rather than being worth a round trip.
  const name = znsName(alias);
  if (name === null) {
    return { ok: false, reason: 'not-found' };
  }
  const client = clientFor(chainName);
  if (!client) {
    return { ok: false, reason: 'unsupported-chain' };
  }
  const key = `${chainName}:${name}`;
  const cached = cache.get(key);
  if (!fresh && cached && cached.until > Date.now()) {
    return cached.found;
  }
  const found = await ask(client, name);
  if (found.ok || found.reason === 'not-found') {
    cache.set(key, { found, until: Date.now() + CACHE_TTL_MS });
  }
  return found;
};

const ask = async (client: ZNS, name: string): Promise<ZnsResolution> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const registration = await Promise.race([
      client.resolveName(name),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error('ZNS resolve timed out')),
          RESOLVE_TIMEOUT_MS,
        );
      }),
    ]);
    if (!registration?.address) {
      return { ok: false, reason: 'not-found' };
    }
    const action = toZnsAction(registration.lastAction);
    return {
      ok: true,
      address: registration.address,
      ...(action ? { action } : {}),
    };
  } catch {
    return { ok: false, reason: 'network' };
  } finally {
    clearTimeout(timer);
  }
};

type RawEvent = {
  name?: unknown;
  action?: unknown;
  ua?: unknown;
  address?: unknown;
  height?: unknown;
  actionIndex?: unknown;
};

const toEvent = (raw: RawEvent): ZnsEvent[] => {
  const address =
    typeof raw.ua === 'string'
      ? raw.ua
      : typeof raw.address === 'string'
        ? raw.address
        : undefined;
  return typeof raw.height === 'number' && Number.isSafeInteger(raw.height)
    ? [
        {
          action: toZnsAction(raw.action),
          address,
          height: raw.height,
          index:
            typeof raw.actionIndex === 'number' &&
            Number.isSafeInteger(raw.actionIndex)
              ? raw.actionIndex
              : 0,
        },
      ]
    : [];
};

const readHistory = async (client: ZNS, name: string): Promise<ZnsHistory> => {
  const events: ZnsEvent[] = [];
  for (let page = 0; page < HISTORY_PAGES; page++) {
    const { events: batch, total } = await client.events({
      name,
      limit: HISTORY_PAGE,
      offset: page * HISTORY_PAGE,
    });
    const raws: RawEvent[] = batch;
    events.push(...raws.filter(raw => raw.name === name).flatMap(toEvent));
    if (
      batch.length < HISTORY_PAGE ||
      page * HISTORY_PAGE + batch.length >= total
    ) {
      return { kind: 'history', events };
    }
  }
  return { kind: 'unread' };
};

/**
 * Reads the history of a name from the indexer within the resolve deadline.
 */
export const znsHistory = async (
  alias: string,
  chainName: ChainNameEnum,
): Promise<ZnsHistory> => {
  const name = znsName(alias);
  const client = clientFor(chainName);
  if (name === null || !client) {
    return { kind: 'unread' };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      readHistory(client, name),
      new Promise<ZnsHistory>(done => {
        timer = setTimeout(() => done({ kind: 'unread' }), RESOLVE_TIMEOUT_MS);
      }),
    ]);
  } catch {
    return { kind: 'unread' };
  } finally {
    clearTimeout(timer);
  }
};

export default resolveZnsName;
