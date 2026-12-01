jest.mock('@app/RPCModule', () => ({
  __esModule: true,
  default: { mixnetFetchInfo: jest.fn() },
}));

import RPCModule from '@app/RPCModule';
import {
  mixnetFetch,
  parseMixnetFetch,
} from '@app/walletBackend/utils/mixnetFetch';

const bridge = RPCModule as unknown as { mixnetFetchInfo: jest.Mock };

const typedRejection = (code: string, message: string) =>
  Promise.reject(Object.assign(new Error(message), { code }));

test('Tests that the status and the body come back when the native answer is well formed', () => {
  expect(
    parseMixnetFetch(
      '{"status": 404, "body": "missing", "via_socks5": false, "rtt_ms": 900}',
    ),
  ).toEqual({ kind: 'fetched', status: 404, body: 'missing' });
});

test.each([
  ['the answer is not JSON', 'not json'],
  ['the status is missing', '{"body": "x"}'],
  ['the body is not a string', '{"status": 200, "body": 3}'],
])(
  'Tests that the answer fails under the payload key when %s',
  (_case, raw) => {
    expect(parseMixnetFetch(raw)).toMatchObject({
      kind: 'error',
      errorKey: 'mixnet.error-fetch-payload',
    });
  },
);

test('Tests that the URL and the timeout reach the bridge when a fetch starts', async () => {
  bridge.mixnetFetchInfo.mockResolvedValueOnce('{"status": 200, "body": "ok"}');
  await expect(mixnetFetch('https://example.com/a', 15000)).resolves.toEqual({
    kind: 'fetched',
    status: 200,
    body: 'ok',
  });
  expect(bridge.mixnetFetchInfo).toHaveBeenCalledWith(
    'https://example.com/a',
    15000,
  );
});

test('Tests that the fetch fails under the URL key when zingolib refuses the URL', async () => {
  bridge.mixnetFetchInfo.mockReturnValueOnce(
    typedRejection('InvalidInput', 'url: not https'),
  );
  await expect(mixnetFetch('http://example.com', 15000)).resolves.toEqual({
    kind: 'error',
    errorKey: 'mixnet.error-fetch-url',
    param: 'url: not https',
  });
});

test('Tests that the fetch fails under the fetch key when the mixnet is not ready', async () => {
  bridge.mixnetFetchInfo.mockReturnValueOnce(
    typedRejection('Mixnet', 'mixnet not ready'),
  );
  await expect(mixnetFetch('https://example.com', 15000)).resolves.toEqual({
    kind: 'error',
    errorKey: 'mixnet.error-fetch',
    param: 'mixnet not ready',
  });
});
