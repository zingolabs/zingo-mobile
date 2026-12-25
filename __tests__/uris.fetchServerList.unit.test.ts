jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ChainNameEnum } from '@app/AppState';
import RPCModule from '@app/RPCModule';
import fetchServerList from '@app/uris/fetchServerList';

const { nymHttpGet: fetchMock } = RPCModule as unknown as Record<
  string,
  jest.Mock
>;
const main = ChainNameEnum.mainChainName;

const answer = (ok: boolean, body: string) =>
  JSON.stringify({
    status: ok ? 200 : 503,
    body: Buffer.from(body).toString('base64'),
  });
const stored: Map<string, string> = new Map();
const getItem = AsyncStorage.getItem as jest.Mock;
const setItem = AsyncStorage.setItem as jest.Mock;
const HOUR = 60 * 60 * 1000;

beforeEach(() => {
  fetchMock.mockReset();
  stored.clear();
  getItem.mockImplementation(async (key: string) => stored.get(key));
  setItem.mockImplementation(async (key: string, value: string) => {
    stored.set(key, value);
  });
});

afterEach(() => jest.restoreAllMocks());

const listOf = (hostname: string) =>
  answer(
    true,
    JSON.stringify({
      servers: [{ hostname, port: 443, online: true, uptime_30d: 0.99 }],
    }),
  );

const cache = (hostname: string, ageMs: number) =>
  stored.set(
    '@zingo/hosh_servers_main_v1',
    JSON.stringify({
      at: Date.now() - ageMs,
      servers: [{ hostname, port: 443, online: true, uptime_30d: 0.99 }],
    }),
  );

test('Tests that a cached list serves without a request when it is younger than 6 hours', async () => {
  cache('cached.example', 5 * HOUR);
  const list = await fetchServerList(main);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(list.map(s => s.uri)).toEqual(['https://cached.example:443']);
});

test('Tests that the registry is asked again and cached when the stored list is older than 6 hours', async () => {
  cache('old.example', 7 * HOUR);
  fetchMock.mockResolvedValueOnce(listOf('new.example'));
  const list = await fetchServerList(main);
  expect(list.map(s => s.uri)).toEqual(['https://new.example:443']);
  expect(stored.get('@zingo/hosh_servers_main_v1')).toContain('new.example');
});

test('Tests that a stale list serves when the registry gives no answer', async () => {
  cache('old.example', 7 * HOUR);
  fetchMock.mockRejectedValueOnce(
    Object.assign(new Error('Offline'), { code: 'Offline' }),
  );
  const list = await fetchServerList(main);
  expect(list.map(s => s.uri)).toEqual(['https://old.example:443']);
});

test('Tests that callers share one request when they ask at the same time', async () => {
  fetchMock.mockResolvedValueOnce(listOf('shared.example'));
  const [a, b] = await Promise.all([
    fetchServerList(main),
    fetchServerList(main),
  ]);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(a).toEqual(b);
});

test('Tests that the registry list is ranked by ping without the flaky servers when the registry answers', async () => {
  fetchMock.mockResolvedValueOnce(
    answer(
      true,
      JSON.stringify({
        servers: [
          {
            hostname: 'slow.example',
            port: 443,
            online: true,
            uptime_30d: 0.999,
            ping: 80,
          },
          {
            hostname: 'fast.example',
            port: 9067,
            online: true,
            uptime_30d: 0.96,
            ping: 20,
          },
          {
            hostname: 'flaky.example',
            port: 443,
            online: true,
            uptime_30d: 0.62,
            ping: 5,
          },
          { hostname: 'unrated.example', port: 443, online: true, ping: 50 },
          { hostname: 'x.onion', port: 443, online: true, uptime_30d: 1 },
          {
            hostname: 'down.example',
            port: 443,
            online: false,
            uptime_30d: 1,
          },
        ],
      }),
    ),
  );
  const list = await fetchServerList(main);
  expect(fetchMock.mock.calls[0][0]).toBe(
    'https://hosh.zec.rocks/api/v0/zec.json?chain=main',
  );
  expect(list.map(s => s.uri)).toEqual([
    'https://fast.example:9067',
    'https://unrated.example:443',
    'https://slow.example:443',
  ]);
});

test('Tests that the list is empty when the registry answers an error status', async () => {
  fetchMock.mockResolvedValueOnce(answer(false, ''));
  await expect(fetchServerList(main)).resolves.toEqual([]);
});

test('Tests that the list is empty when the request fails', async () => {
  fetchMock.mockRejectedValueOnce(
    Object.assign(new Error('Offline'), { code: 'Offline' }),
  );
  await expect(fetchServerList(main)).resolves.toEqual([]);
});

test('Tests that regtest asks nothing when the chain is local', async () => {
  await expect(
    fetchServerList(ChainNameEnum.regtestChainName),
  ).resolves.toEqual([]);
  expect(fetchMock).not.toHaveBeenCalled();
});
