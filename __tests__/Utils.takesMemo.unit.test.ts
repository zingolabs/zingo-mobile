jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import RPCModule from '@app/RPCModule';
import Utils from '@app/utils/Utils';
import { ChainNameEnum } from '@app/AppState';
import { RPCAddressKindEnum } from '@app/walletBackend/enums/RPCAddressKindEnum';
import { RPCParseAddressStatusEnum } from '@app/walletBackend/enums/RPCParseAddressStatusEnum';
import { RPCReceiversEnum } from '@app/walletBackend/enums/RPCReceiversEnum';

const parsed = (receivers: RPCReceiversEnum[]) =>
  jest.mocked(RPCModule.parseAddressInfo).mockResolvedValue(
    JSON.stringify({
      status: RPCParseAddressStatusEnum.successAddressParse,
      chain_name: ChainNameEnum.mainChainName,
      address_kind: RPCAddressKindEnum.unifiedAddressKind,
      receivers_available: receivers,
    }),
  );

test('Tests that a memo is accepted when the unified address has an Orchard receiver.', async () => {
  parsed([RPCReceiversEnum.orchardRPCReceiver]);
  expect(await Utils.takesMemo('u1abc', ChainNameEnum.mainChainName)).toBe(
    true,
  );
});

test('Tests that a memo is refused when the unified address has only a transparent receiver.', async () => {
  parsed([RPCReceiversEnum.transparentRPCReceiver]);
  expect(await Utils.takesMemo('tu1abc', ChainNameEnum.mainChainName)).toBe(
    false,
  );
});
