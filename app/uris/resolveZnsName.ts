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

/** The registry action that last set where a name points. */
export type ZnsAction =
  'CLAIM' | 'BUY' | 'SALE' | 'UPDATE' | 'LIST' | 'AUCTION' | 'DELIST';

const ZNS_ACTIONS: readonly ZnsAction[] = [
  'CLAIM',
  'BUY',
  'SALE',
  'UPDATE',
  'LIST',
  'AUCTION',
  'DELIST',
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
  | { ok: true; address: string; action?: ZnsAction; height?: number }
  | { ok: false; reason: 'not-found' | 'network' | 'unsupported-chain' };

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
      ...(Number.isSafeInteger(registration.height) && registration.height > 0
        ? { height: registration.height }
        : {}),
    };
  } catch {
    return { ok: false, reason: 'network' };
  } finally {
    clearTimeout(timer);
  }
};

export default resolveZnsName;
