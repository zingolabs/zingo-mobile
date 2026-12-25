import { get } from 'lodash';
import { ZNS } from 'zcashname-sdk';

const answer = (result: unknown) =>
  JSON.stringify({
    status: 200,
    body: Buffer.from(
      JSON.stringify({ jsonrpc: '2.0', id: 1, result }),
    ).toString('base64'),
  });

/**
 * Answers the app's ZNS JSON-RPC over Nym from the mocked SDK's prototype, so
 * a test steers the indexer by spying on `resolveName` and `events`. A method
 * that rejects becomes a request no exit carried.
 */
export function answerZnsFromMock(nymHttpPost: jest.Mock): void {
  nymHttpPost.mockImplementation(async (_url: string, body: string) => {
    const request: unknown = JSON.parse(body);
    const params: unknown = get(request, 'params');
    try {
      return get(request, 'method') === 'events'
        ? answer(await ZNS.prototype.events(params as never))
        : answer(await ZNS.prototype.resolveName(String(get(params, 'query'))));
    } catch (error: unknown) {
      throw Object.assign(new Error(String(error)), { code: 'Unreached' });
    }
  });
}
