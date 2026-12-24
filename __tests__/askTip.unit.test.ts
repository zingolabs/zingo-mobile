jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import RPCModule from '@app/RPCModule';
import { askTip } from '@app/services/askTip';

const bridge = RPCModule as unknown as Record<string, jest.Mock>;

const ZEC_GLOBAL = 'https://zec.global:443';

test('Tests that a tip request goes over the Nym client as GetLightdInfo with a 90 s bound, reads the height from the JSON answer, and is unanswered when the call fails or gives no height.', async () => {
  bridge.nymGrpcCall.mockResolvedValueOnce(
    '{"chainName":"main","blockHeight":"3000000"}',
  );
  expect(await askTip(ZEC_GLOBAL)).toEqual({
    kind: 'answered',
    uri: ZEC_GLOBAL,
    height: 3_000_000,
  });
  expect(bridge.nymGrpcCall).toHaveBeenLastCalledWith(
    ZEC_GLOBAL,
    '/cash.z.wallet.sdk.rpc.CompactTxStreamer/GetLightdInfo',
    '{}',
    '90000',
  );

  bridge.nymGrpcCall.mockRejectedValueOnce(
    Object.assign(new Error('90000'), { code: 'Deadline' }),
  );
  expect(await askTip(ZEC_GLOBAL)).toEqual({
    kind: 'unanswered',
    uri: ZEC_GLOBAL,
  });

  bridge.nymGrpcCall.mockResolvedValueOnce('{"blockHeight":"0"}');
  expect(await askTip(ZEC_GLOBAL)).toEqual({
    kind: 'unanswered',
    uri: ZEC_GLOBAL,
  });
});
