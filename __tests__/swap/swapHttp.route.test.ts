jest.mock('@app/RPCModule', () =>
  require('../../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import RPCModule from '@app/RPCModule';
import { swapHttpRequest } from '@app/swap/swapHttp';

const bridge = RPCModule as unknown as Record<string, jest.Mock>;
const fetchMock = jest.fn();
global.fetch = fetchMock;

const nymAnswer = (status: number, body: string) =>
  JSON.stringify({ status, body: Buffer.from(body).toString('base64') });

afterEach(() => {
  fetchMock.mockReset();
  bridge.nymHttpGet.mockReset();
  bridge.nymHttpPost.mockReset();
});

test('Tests that a Midgard request goes over Nym when its host needs no headers', async () => {
  bridge.nymHttpGet.mockResolvedValueOnce(nymAnswer(200, '{"actions":[]}'));
  const response = await swapHttpRequest({
    method: 'GET',
    url: 'https://midgard.mayachain.info/v2/actions?txid=AB',
    headers: { Accept: 'application/json' },
    timeoutMs: 30_000,
  });
  expect(bridge.nymHttpGet).toHaveBeenCalledWith(
    'https://midgard.mayachain.info/v2/actions?txid=AB',
    '30000',
    String(4 * 1024 * 1024),
  );
  expect(fetchMock).not.toHaveBeenCalled();
  expect(response).toEqual({ ok: true, status: 200, text: '{"actions":[]}' });
});

test('Tests that a POST over Nym carries its content type when the host is not SwapKit', async () => {
  bridge.nymHttpPost.mockResolvedValueOnce(nymAnswer(404, 'none'));
  const response = await swapHttpRequest({
    method: 'POST',
    url: 'https://gateway.liquify.com/chain/thorchain_midgard/x',
    headers: { 'Content-Type': 'application/json' },
    body: '{"a":1}',
    timeoutMs: 1000,
  });
  expect(bridge.nymHttpPost.mock.calls[0].slice(0, 3)).toEqual([
    'https://gateway.liquify.com/chain/thorchain_midgard/x',
    '{"a":1}',
    'application/json',
  ]);
  expect(response.ok).toBe(false);
  expect(response.status).toBe(404);
});

test('Tests that a request over Nym fails as a network error when no exit answers', async () => {
  bridge.nymHttpGet.mockRejectedValueOnce(
    Object.assign(new Error('no exit'), { code: 'Unreached' }),
  );
  await expect(
    swapHttpRequest({
      method: 'GET',
      url: 'https://mayanode.mayachain.info/mayachain/inbound_addresses',
      timeoutMs: 1000,
    }),
  ).rejects.toThrow('Unreached: no exit');
});

test('Tests that a SwapKit request goes straight from the device when it needs its key header', async () => {
  fetchMock.mockResolvedValueOnce({
    ok: true,
    status: 200,
    text: async () => '{}',
    headers: { get: () => '7' },
  });
  const response = await swapHttpRequest({
    method: 'POST',
    url: 'https://api.swapkit.dev/v3/quote',
    headers: { 'x-api-key': 'k', 'Content-Type': 'application/json' },
    body: '{}',
    timeoutMs: 1000,
  });
  expect(bridge.nymHttpPost).not.toHaveBeenCalled();
  expect(fetchMock.mock.calls[0][0]).toBe('https://api.swapkit.dev/v3/quote');
  expect(response.retryAfter).toBe('7');
});
