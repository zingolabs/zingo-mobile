jest.mock('@app/walletBackend/utils/mixnetFetch', () => ({
  mixnetFetch: jest.fn(),
}));

import { mixnetFetch } from '@app/walletBackend/utils/mixnetFetch';
import { swapMixnetGet } from '@app/swap/swapHttp';

const fetchMock = mixnetFetch as jest.MockedFunction<typeof mixnetFetch>;

test('Tests that a 2xx answer reads as ok when the mixnet carries the request', async () => {
  fetchMock.mockResolvedValueOnce({ kind: 'fetched', status: 200, body: '[]' });
  await expect(
    swapMixnetGet({
      url: 'https://midgard.mayachain.info/v2/actions',
      timeoutMs: 30_000,
    }),
  ).resolves.toEqual({ ok: true, status: 200, text: '[]' });
  expect(fetchMock).toHaveBeenCalledWith(
    'https://midgard.mayachain.info/v2/actions',
    30_000,
  );
});

test('Tests that a 404 answer reads as not ok with its status when the indexer knows nothing', async () => {
  fetchMock.mockResolvedValueOnce({ kind: 'fetched', status: 404, body: '' });
  await expect(
    swapMixnetGet({
      url: 'https://midgard.mayachain.info/v2/actions',
      timeoutMs: 30_000,
    }),
  ).resolves.toEqual({ ok: false, status: 404, text: '' });
});

test('Tests that the request throws when the mixnet is not ready', async () => {
  fetchMock.mockResolvedValueOnce({
    kind: 'error',
    errorKey: 'mixnet.error-fetch',
    param: 'mixnet not ready',
  });
  await expect(
    swapMixnetGet({
      url: 'https://midgard.mayachain.info/v2/actions',
      timeoutMs: 30_000,
    }),
  ).rejects.toThrow('mixnet.error-fetch: mixnet not ready');
});
