import 'react-native';
import React from 'react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import {
  AppContextLoaded,
  AddressKindEnum,
  ChainNameEnum,
  remoteServer,
} from '@app/AppState';
import RPCModule from '@app/RPCModule';
import { RPCAddressScopeEnum } from '@app/walletBackend/enums/RPCAddressScopeEnum';
import NewAddress from '@screens/Receive/components/NewAddress';
import { mockInfo } from '../__mocks__/dataMocks/mockInfo';
import { mockTotalBalance } from '../__mocks__/dataMocks/mockTotalBalance';

jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

const UNIFIED =
  'u1gsqvqxx6lmmqg05uvx57gjdg5j3a54nxw09z4vq4z0yp7dfdcjrqk5wq64quwzrufmujd5e8xu5jn7cyewjaptxc8lsqwa2lk559u4cd';
const TRANSPARENT = 't1dUDJ62ANtmebE8drFg7g2MWYwXHQ6Xu3F';

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
});

function walletContext(saveAddressTag: jest.Mock): AppContextLoaded {
  return {
    ...defaultAppContextLoaded,
    translate: (key: string) => key,
    walletChainName: ChainNameEnum.mainChainName,
    server: remoteServer(
      'https://native-fixture.invalid',
      ChainNameEnum.mainChainName,
    ),
    info: mockInfo,
    totalBalance: mockTotalBalance,
    saveAddressTag,
  };
}

async function create(kind: AddressKindEnum, tag: string) {
  if (kind === AddressKindEnum.u) {
    jest.mocked(RPCModule.createNewUnifiedAddressProcess).mockResolvedValue(
      JSON.stringify({
        account: 0,
        address_index: 1,
        has_orchard: true,
        has_sapling: false,
        has_transparent: false,
        encoded_address: UNIFIED,
      }),
    );
  } else {
    jest.mocked(RPCModule.createNewTransparentAddressProcess).mockResolvedValue(
      JSON.stringify({
        account: 0,
        address_index: 1,
        scope: RPCAddressScopeEnum.external,
        encoded_address: TRANSPARENT,
      }),
    );
  }
  const saveAddressTag = jest.fn().mockResolvedValue(undefined);
  const closeSheet = jest.fn();
  render(
    <ContextAppLoadedProvider value={walletContext(saveAddressTag)}>
      <NewAddress closeSheet={closeSheet} />
    </ContextAppLoadedProvider>,
  );
  if (kind === AddressKindEnum.t) {
    fireEvent.press(screen.getByTestId('receive.new-kind.transparent'));
  }
  fireEvent.changeText(screen.getByTestId('receive.new-tag'), tag);
  fireEvent.press(screen.getByTestId('receive.new-create'));
  await waitFor(() => expect(closeSheet).toHaveBeenCalled());
  return saveAddressTag;
}

test.each([
  [AddressKindEnum.u, UNIFIED],
  [AddressKindEnum.t, TRANSPARENT],
])(
  'Tests that the new %s address is tagged in the open wallet when the user types a tag',
  async (kind, address) => {
    const saveAddressTag = await create(kind, '  New tag ');
    expect(saveAddressTag).toHaveBeenCalledWith(
      address,
      'New tag',
      expect.any(String),
    );
  },
);

test('Tests that no tag is saved when the user leaves the tag empty', async () => {
  const saveAddressTag = await create(AddressKindEnum.u, '');
  expect(saveAddressTag).not.toHaveBeenCalled();
});
