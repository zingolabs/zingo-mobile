import { ServerUrisType, ChainNameEnum } from '@app/AppState';
import { mixnetFetch } from '@app/walletBackend/utils/mixnetFetch';

// Live lightwalletd registry published by the community server monitor
// (zec.rocks "hosh"). It returns, per chain, a list of servers with health
// metrics (online, height, uptime, ping, version). We use it as the source of
// truth for the "auto" and "list" server-selection modes, falling back to the
// static `serverUris` list whenever the registry gives nothing.
const HOSH_URL = 'https://hosh.zec.rocks/api/v0/zec.json';
/** Each mixnet fetch spends about ten seconds building its client. */
const FETCH_TIMEOUT_MS = 30_000;
const DIRECT_TIMEOUT_MS = 10_000;

/** How the registry is reached: over the mixnet, or straight from the device. */
export type HoshRoute = 'mixnet' | 'direct';

type HoshAnswer = { kind: 'answered'; body: string } | { kind: 'unanswered' };

const askMixnet = async (url: string): Promise<HoshAnswer> => {
  const answer = await mixnetFetch(url, FETCH_TIMEOUT_MS);
  return answer.kind === 'fetched' &&
    answer.status >= 200 &&
    answer.status <= 299
    ? { kind: 'answered', body: answer.body }
    : { kind: 'unanswered' };
};

const askDirect = async (url: string): Promise<HoshAnswer> => {
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), DIRECT_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    return response.ok
      ? { kind: 'answered', body: await response.text() }
      : { kind: 'unanswered' };
  } catch {
    return { kind: 'unanswered' };
  } finally {
    clearTimeout(deadline);
  }
};

type HoshServer = {
  hostname?: string;
  port?: number;
  online?: boolean;
  ping?: number;
  uptime_30d?: number;
};

/**
 * Fetch the live server list for a chain, already filtered and ranked.
 *
 * - Tor (`.onion`) hosts are dropped — this wallet does not route over Tor.
 * - Only `online` servers are kept.
 * - Ranked best-first: highest 30-day uptime, ties broken by lowest ping.
 *
 * The request goes by `route`. Regtest (local), a request without an answer,
 * a non-2xx response and a parse error all resolve to `[]` so the caller can
 * fall back to the static list. Never throws.
 */
const fetchServerList = async (
  chainName: ChainNameEnum,
  route: HoshRoute,
): Promise<ServerUrisType[]> => {
  // Regtest is a local dev chain — no public registry.
  if (chainName === ChainNameEnum.regtestChainName) {
    return [];
  }
  const chain = chainName === ChainNameEnum.testChainName ? 'test' : 'main';

  const url = `${HOSH_URL}?chain=${chain}`;
  const answer =
    route === 'mixnet' ? await askMixnet(url) : await askDirect(url);
  if (answer.kind === 'unanswered') {
    return [];
  }
  try {
    const json = JSON.parse(answer.body);
    const servers: HoshServer[] = Array.isArray(json?.servers)
      ? json.servers
      : [];

    const clearnetOnline = servers.filter(s => {
      const host = String(s?.hostname ?? '');
      // Drop Tor (.onion) and offline servers.
      return host.length > 0 && !host.endsWith('.onion') && s?.online === true;
    });

    // Best first: highest uptime, tie-broken by lowest ping.
    clearnetOnline.sort((a, b) => {
      const ua = typeof a.uptime_30d === 'number' ? a.uptime_30d : 0;
      const ub = typeof b.uptime_30d === 'number' ? b.uptime_30d : 0;
      if (ub !== ua) {
        return ub - ua;
      }
      const pa = typeof a.ping === 'number' ? a.ping : Number.POSITIVE_INFINITY;
      const pb = typeof b.ping === 'number' ? b.ping : Number.POSITIVE_INFINITY;
      return pa - pb;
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
  } catch {
    return [];
  }
};

export default fetchServerList;
