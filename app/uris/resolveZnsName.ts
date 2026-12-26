import { get, isPlainObject } from 'lodash';
import { NETWORKS } from 'zcashname-sdk';
import { ChainNameEnum } from '@app/AppState';
import { NYM_MAX_BODY, nymPost } from '@app/walletBackend/utils/nymRequest';
import { znsName } from './znsName';

// Zcash Name Service (ZNS) resolution for the Send recipient field.
//
// The lookup goes to the ZNS indexer over Nym, so the indexer never learns
// which IP is about to pay a name. The JSON-RPC calls are the SDK's own
// (`resolve`, `events`) at the SDK's endpoints, sent through zingolib because
// the SDK's fetch cannot be routed.

/** A request over Nym takes tens of seconds on a slow link. */
const RESOLVE_TIMEOUT_MS = 45_000;
const HISTORY_TIMEOUT_MS = 90_000;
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

/** The indexer of a chain, none for regtest, a local dev chain with no ZNS indexer. */
const endpointFor = (chainName: ChainNameEnum): string | undefined =>
  chainName === ChainNameEnum.mainChainName
    ? NETWORKS.mainnet.url
    : chainName === ChainNameEnum.testChainName
      ? NETWORKS.testnet.url
      : undefined;

/** Renames snake_case keys to camelCase at every depth, as the SDK reads its answers. */
const camelKeys = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(camelKeys)
    : isPlainObject(value)
      ? Object.fromEntries(
          Object.entries(Object(value)).map(([key, inner]) => [
            key.replace(/_([a-z])/g, (_match, letter: string) =>
              letter.toUpperCase(),
            ),
            camelKeys(inner),
          ]),
        )
      : value;

/** One JSON-RPC call to the indexer over Nym, throwing on any failure. */
const rpc = async (
  endpoint: string,
  method: string,
  params: Record<string, unknown>,
): Promise<unknown> => {
  const answer = await nymPost(
    endpoint,
    JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    'application/json',
    { timeoutMs: RESOLVE_TIMEOUT_MS, maxBody: NYM_MAX_BODY },
  );
  if (answer.kind === 'failed') {
    throw new Error(`${answer.error.code}: ${answer.error.message}`);
  }
  if (answer.status < 200 || answer.status > 299) {
    throw new Error(`ZNS HTTP ${answer.status}`);
  }
  const json: unknown = JSON.parse(answer.body.toString('utf8'));
  const error: unknown = get(json, 'error');
  if (error) {
    throw new Error(`ZNS RPC error ${JSON.stringify(error)}`);
  }
  return camelKeys(get(json, 'result'));
};

export { isSameZnsAlias, isZnsAlias } from './znsName';

/** Found names and names nobody holds, by chain and name, for five minutes. */
const cache: Map<string, { found: ZnsResolution; until: number }> = new Map();

/** Forgets every cached answer. */
export const clearZnsCache = (): void => cache.clear();

/**
 * Resolve "alice.zcash" (or "alice.zec") to the unified address it points at.
 *
 * Never throws. An unreachable indexer, a malformed answer or the deadline of
 * the request over Nym all come back as `network`. `fresh` skips the cache:
 * the lookup right before a payment must see a change made a minute ago.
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
  const endpoint = endpointFor(chainName);
  if (!endpoint) {
    return { ok: false, reason: 'unsupported-chain' };
  }
  const key = `${chainName}:${name}`;
  const cached = cache.get(key);
  if (!fresh && cached && cached.until > Date.now()) {
    return cached.found;
  }
  const found = await ask(endpoint, name);
  if (found.ok || found.reason === 'not-found') {
    cache.set(key, { found, until: Date.now() + CACHE_TTL_MS });
  }
  return found;
};

const ask = async (endpoint: string, name: string): Promise<ZnsResolution> => {
  try {
    const registration = await rpc(endpoint, 'resolve', { query: name });
    const address: unknown = get(registration, 'address');
    if (typeof address !== 'string' || address.length === 0) {
      return { ok: false, reason: 'not-found' };
    }
    const action = toZnsAction(get(registration, 'lastAction'));
    return {
      ok: true,
      address,
      ...(action ? { action } : {}),
    };
  } catch {
    return { ok: false, reason: 'network' };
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

const readHistory = async (
  endpoint: string,
  name: string,
): Promise<ZnsHistory> => {
  const events: ZnsEvent[] = [];
  for (let page = 0; page < HISTORY_PAGES; page++) {
    const answer = await rpc(endpoint, 'events', {
      name,
      limit: HISTORY_PAGE,
      offset: page * HISTORY_PAGE,
    });
    const batch: unknown = get(answer, 'events');
    const total: unknown = get(answer, 'total');
    if (!Array.isArray(batch) || typeof total !== 'number') {
      return { kind: 'unread' };
    }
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
 * Reads the history of a name from the indexer within the history deadline.
 */
export const znsHistory = async (
  alias: string,
  chainName: ChainNameEnum,
): Promise<ZnsHistory> => {
  const name = znsName(alias);
  const endpoint = endpointFor(chainName);
  if (name === null || !endpoint) {
    return { kind: 'unread' };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      readHistory(endpoint, name),
      new Promise<ZnsHistory>(done => {
        timer = setTimeout(() => done({ kind: 'unread' }), HISTORY_TIMEOUT_MS);
      }),
    ]);
  } catch {
    return { kind: 'unread' };
  } finally {
    clearTimeout(timer);
  }
};

export default resolveZnsName;
