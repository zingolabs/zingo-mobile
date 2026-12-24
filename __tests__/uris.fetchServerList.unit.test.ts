jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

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
beforeEach(() => fetchMock.mockReset());

test('Tests that the registry list is ranked by uptime when the registry answers', async () => {
  fetchMock.mockResolvedValueOnce(
    answer(
      true,
      JSON.stringify({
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
          {
            hostname: 'down.example',
            port: 443,
            online: false,
            uptime_30d: 100,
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
    'https://a.example:9067',
    'https://b.example:443',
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
