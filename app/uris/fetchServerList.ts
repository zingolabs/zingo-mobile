import AsyncStorage from '@react-native-async-storage/async-storage';
import { get } from 'lodash';
import { ServerUrisType, ChainNameEnum } from '@app/AppState';
import { NYM_MAX_BODY, nymGet } from '@app/walletBackend/utils/nymRequest';

// Live lightwalletd registry published by the community server monitor
// (zec.rocks "hosh"). It returns, per chain, a list of servers with health
// metrics (online, height, uptime, ping, version). We use it as the source of
// truth for the "auto" and "list" server-selection modes, falling back to the
// static `serverUris` list whenever the registry gives nothing.
const HOSH_URL = 'https://hosh.zec.rocks/api/v0/zec.json';
const FETCH_TIMEOUT_MS = 45_000;
/** How long a list fetched over Nym serves without asking again, as zingo-pc #553 keeps it. */
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
/** The 30-day uptime floor, a fraction, which drops the flaky outliers as zingo-pc #553 does. */
const MIN_UPTIME = 0.95;

type HoshAnswer = { kind: 'answered'; body: string } | { kind: 'unanswered' };

/** Asks the registry over Nym, which gives no answer before a wallet opens its Nym client. */
const ask = async (url: string): Promise<HoshAnswer> => {
  const answer = await nymGet(url, {
    timeoutMs: FETCH_TIMEOUT_MS,
    maxBody: NYM_MAX_BODY,
  });
  return answer.kind === 'answered' &&
    answer.status >= 200 &&
    answer.status <= 299
    ? { kind: 'answered', body: answer.body.toString('utf8') }
    : { kind: 'unanswered' };
};

type HoshServer = {
  hostname?: string;
  port?: number;
  online?: boolean;
  ping?: number;
  uptime_30d?: number;
};

type HoshChain = 'main' | 'test';

type CachedList = { at: number; servers: HoshServer[] };

const cacheKey = (chain: HoshChain) => `@zingo/hosh_servers_${chain}_v1`;

/** The list last fetched for `chain`, or none when nothing valid is stored. */
const readCache = async (chain: HoshChain): Promise<CachedList | undefined> => {
  try {
    const stored: unknown = JSON.parse(
      (await AsyncStorage.getItem(cacheKey(chain))) ?? '',
    );
    const at: unknown = get(stored, 'at');
    const servers: unknown = get(stored, 'servers');
    return typeof at === 'number' && Array.isArray(servers)
      ? { at, servers }
      : undefined;
  } catch {
    return undefined;
  }
};

/** The registry's servers for `chain`, or none when it gives no list. */
const request = async (chain: HoshChain): Promise<HoshServer[] | undefined> => {
  const answer = await ask(`${HOSH_URL}?chain=${chain}`);
  if (answer.kind === 'unanswered') {
    return undefined;
  }
  try {
    const servers: unknown = get(JSON.parse(answer.body), 'servers');
    if (!Array.isArray(servers)) {
      return undefined;
    }
    await AsyncStorage.setItem(
      cacheKey(chain),
      JSON.stringify({ at: Date.now(), servers }),
    );
    return servers;
  } catch {
    return undefined;
  }
};

/** One request per chain at a time, so callers that ask together share one trip over Nym. */
const inFlight: Map<HoshChain, Promise<HoshServer[]>> = new Map();

/** A fresh cached list, else the registry's, else a stale cached list, else none. */
const loadServers = (chain: HoshChain): Promise<HoshServer[]> => {
  const pending = inFlight.get(chain);
  if (pending) {
    return pending;
  }
  const started = (async () => {
    const cached = await readCache(chain);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return cached.servers;
    }
    return (await request(chain)) ?? cached?.servers ?? [];
  })().finally(() => inFlight.delete(chain));
  inFlight.set(chain, started);
  return started;
};

/**
 * Fetch the live server list for a chain, already filtered and ranked.
 *
 * - Tor (`.onion`) hosts are dropped — this wallet does not route over Tor.
 * - Only `online` servers are kept.
 * - Servers below a 95% 30-day uptime are dropped, and a missing uptime counts for none.
 * - Ranked best-first by ping, ties broken by uptime.
 *
 * A list fetched in the last 6 hours serves from storage. Past that the
 * registry is asked again, and a stale list serves when it gives none.
 * Regtest (local) and no list at all resolve to `[]` so the caller can
 * fall back to the static list. Never throws.
 */
const fetchServerList = async (
  chainName: ChainNameEnum,
): Promise<ServerUrisType[]> => {
  // Regtest is a local dev chain — no public registry.
  if (chainName === ChainNameEnum.regtestChainName) {
    return [];
  }
  const chain: HoshChain =
    chainName === ChainNameEnum.testChainName ? 'test' : 'main';

  const servers = await loadServers(chain);
  const clearnetOnline = servers.filter(s => {
    const host = String(s?.hostname ?? '');
    if (host.length === 0 || host.endsWith('.onion') || s?.online !== true) {
      return false;
    }
    return typeof s.uptime_30d !== 'number' || s.uptime_30d >= MIN_UPTIME;
  });

  // Best first by ping, which is what the picker shows, tie-broken by uptime.
  clearnetOnline.sort((a, b) => {
    const pa = typeof a.ping === 'number' ? a.ping : Number.POSITIVE_INFINITY;
    const pb = typeof b.ping === 'number' ? b.ping : Number.POSITIVE_INFINITY;
    if (pa !== pb) {
      return pa - pb;
    }
    const ua = typeof a.uptime_30d === 'number' ? a.uptime_30d : 0;
    const ub = typeof b.uptime_30d === 'number' ? b.uptime_30d : 0;
    return ub - ua;
  });

  return clearnetOnline.map(s => {
    const host = String(s.hostname);
    const port = Number(s.port) || 443;
    return {
      uri: `https://${host}:${port}`,
      chainName,
      region: '',
      default: false,
      latency: typeof s.ping === 'number' ? Math.round(s.ping) : null,
      obsolete: false,
    } as ServerUrisType;
  });
};

export default fetchServerList;
