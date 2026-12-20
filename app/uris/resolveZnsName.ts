import { ZNS } from 'zcashname-sdk';
import { ChainNameEnum } from '@app/AppState';
import { znsName } from './znsName';
import { gateRecord, type ZnsNetwork } from './znsRecordGate';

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

export type ZnsResolution =
  | {
      ok: true;
      address: string;
      /** The record's operator signature verified; absent when it carried none. */
      signature?: 'verified';
    }
  | {
      ok: false;
      /** `bad-signature`: the record carried a signature that did not verify, so its address is refused. */
      reason: 'not-found' | 'network' | 'unsupported-chain' | 'bad-signature';
    };

// The resolver runs off a debounced keystroke, so the client is kept per
// network rather than rebuilt on every lookup.
const clients: Map<string, ZNS> = new Map();

const networkOf = (chainName: ChainNameEnum): ZnsNetwork | null =>
  chainName === ChainNameEnum.mainChainName
    ? 'mainnet'
    : chainName === ChainNameEnum.testChainName
      ? 'testnet'
      : // Regtest is a local dev chain with no ZNS indexer.
        null;

const clientFor = (network: ZnsNetwork): ZNS => {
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
  const network = networkOf(chainName);
  if (!network) {
    return { ok: false, reason: 'unsupported-chain' };
  }
  const key = `${chainName}:${name}`;
  const cached = cache.get(key);
  if (!fresh && cached && cached.until > Date.now()) {
    return cached.found;
  }
  const found = await ask(clientFor(network), name, network);
  // A refused record is not cached: the next lookup asks again.
  if (found.ok || found.reason === 'not-found') {
    cache.set(key, { found, until: Date.now() + CACHE_TTL_MS });
  }
  return found;
};

const ask = async (
  client: ZNS,
  name: string,
  network: ZnsNetwork,
): Promise<ZnsResolution> => {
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
    const gate = gateRecord(registration, network);
    if (gate.kind === 'refused') {
      return { ok: false, reason: 'bad-signature' };
    }
    return {
      ok: true,
      address: registration.address,
      ...(gate.kind === 'verified' ? { signature: 'verified' } : {}),
    };
  } catch {
    return { ok: false, reason: 'network' };
  } finally {
    clearTimeout(timer);
  }
};

export default resolveZnsName;
