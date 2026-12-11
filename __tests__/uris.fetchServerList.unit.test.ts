jest.mock('@app/walletBackend/utils/mixnetFetch', () => ({
  mixnetFetch: jest.fn(),
}));

import { ChainNameEnum } from '@app/AppState';
import fetchServerList from '@app/uris/fetchServerList';
import { mixnetFetch } from '@app/walletBackend/utils/mixnetFetch';

const fetchMock = mixnetFetch as jest.MockedFunction<typeof mixnetFetch>;
const main = ChainNameEnum.mainChainName;

beforeEach(() => fetchMock.mockReset());

test('Tests that the registry is asked over the mixnet and ranked by uptime when the mixnet answers', async () => {
  fetchMock.mockResolvedValueOnce({
    kind: 'fetched',
    status: 200,
    body: JSON.stringify({
      servers: [
        {
          hostname: 'b.example',
          port: 443,
          online: true,
          uptime_30d: 90,
          ping: 20,
        },
        {
          hostname: 'a.example',
          port: 9067,
          online: true,
          uptime_30d: 99,
          ping: 80,
        },
        { hostname: 'x.onion', port: 443, online: true, uptime_30d: 100 },
        { hostname: 'down.example', port: 443, online: false, uptime_30d: 100 },
      ],
    }),
  });
  const list = await fetchServerList(main, 'mixnet');
  expect(fetchMock).toHaveBeenCalledWith(
    'https://hosh.zec.rocks/api/v0/zec.json?chain=main',
    30_000,
  );
  expect(list.map(s => s.uri)).toEqual([
    'https://a.example:9067',
    'https://b.example:443',
  ]);
});

test('Tests that the list is empty when the mixnet is not ready', async () => {
  fetchMock.mockResolvedValueOnce({
    kind: 'error',
    errorKey: 'mixnet.error-fetch',
    param: 'mixnet not ready',
  });
  await expect(fetchServerList(main, 'mixnet')).resolves.toEqual([]);
});

test('Tests that the list is empty when the registry answers an error status', async () => {
  fetchMock.mockResolvedValueOnce({ kind: 'fetched', status: 503, body: '' });
  await expect(fetchServerList(main, 'mixnet')).resolves.toEqual([]);
});

test('Tests that regtest asks nothing when the chain is local', async () => {
  await expect(
    fetchServerList(ChainNameEnum.regtestChainName, 'mixnet'),
  ).resolves.toEqual([]);
  expect(fetchMock).not.toHaveBeenCalled();
});

test('Tests that the registry is asked straight from the device when the route is direct', async () => {
  const direct = jest.fn().mockResolvedValue({
    ok: true,
    text: async () =>
      JSON.stringify({
        servers: [{ hostname: 'a.example', port: 443, online: true }],
      }),
  });
  global.fetch = direct;
  const list = await fetchServerList(main, 'direct');
  expect(fetchMock).not.toHaveBeenCalled();
  expect(direct.mock.calls[0][0]).toBe(
    'https://hosh.zec.rocks/api/v0/zec.json?chain=main',
  );
  expect(list.map(s => s.uri)).toEqual(['https://a.example:443']);
});

test('Tests that the list is empty when the direct request fails', async () => {
  global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
  await expect(fetchServerList(main, 'direct')).resolves.toEqual([]);
});
