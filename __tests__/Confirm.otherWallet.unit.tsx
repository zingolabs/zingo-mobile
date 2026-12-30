// The shared mock of the bottom sheet drops the footer. The confirm button
// is in the footer, and this mock renders it below the sheet's children.
jest.mock('@gorhom/bottom-sheet', () => {
  const actual = jest.requireActual('../__mocks__/@gorhom/bottom-sheet');
  const { Fragment, createElement } = require('react');
  return {
    ...actual,
    __esModule: true,
    default: ({
      children,
      footerComponent,
    }: {
      children: unknown;
      footerComponent: (props: object) => unknown;
    }) => createElement(Fragment, {}, children, footerComponent({})),
  };
});

jest.mock('@app/hooks/useAuthorize', () => ({
  useAuthorize: () => jest.fn(async () => true),
}));

import 'react-native';
import React from 'react';

import { render } from '@testing-library/react-native';
import Confirm from '@screens/Confirm';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import {
  AddressBookFileClass,
  ChainNameEnum,
  Route,
  SendPageStateClass,
  ToAddrClass,
} from '@app/AppState';
import type { TranslateType } from '@app/AppState';
import { mockInfo } from '../__mocks__/dataMocks/mockInfo';
import mockNavigation from '../__mocks__/dataMocks/mockNavigation';
import { mockOnline } from '../__mocks__/dataMocks/mockOnline';
import mockSendPageState from '../__mocks__/dataMocks/mockSendPageState';
import { mockTotalBalance } from '../__mocks__/dataMocks/mockTotalBalance';
import { mockZecPrice } from '../__mocks__/dataMocks/mockZecPrice';

const translate = (key: string): TranslateType =>
  key === 'send.sending-to' ? 'to {who}' : key;

const address = mockSendPageState.toaddr.to;

const wallet = (id: string, name: string, savedAddress?: string) => ({
  id,
  hasFile: true,
  meta: {
    v: 1,
    id,
    order: 1,
    createdAt: 0,
    name,
    chain: ChainNameEnum.mainChainName,
    savedAddress,
  },
});

const reachedBy = (znsAlias: string) => {
  const page = new SendPageStateClass(new ToAddrClass(0));
  page.toaddr.to = address;
  page.toaddr.amount = '0.1';
  page.toaddr.znsAlias = znsAlias;
  return page;
};

const confirmUi = (
  addressBook: AddressBookFileClass[] = [],
  page: SendPageStateClass = reachedBy(''),
) => {
  const state = { ...defaultAppContextLoaded };
  state.translate = translate;
  state.info = mockInfo;
  state.totalBalance = mockTotalBalance;
  state.zecPrice = mockZecPrice;
  state.biometrics = false;
  state.server = mockOnline.server;
  state.netInfo = mockOnline.netInfo;
  state.mixnetView = mockOnline.mixnetView;
  state.addressBook = addressBook;
  state.walletId = 'open';
  state.walletChainName = ChainNameEnum.mainChainName;
  state.wallets = [wallet('open', 'Open'), wallet('s', 'Savings', address)];
  return (
    <ContextAppLoadedProvider value={state}>
      <Confirm
        navigation={mockNavigation}
        route={{
          key: 'Key-1',
          name: Route.Confirm,
          params: {
            calculatedFee: 0.00001,
            proposalPools: { source: ['ironwood'], destination: ['ironwood'] },
            sendAllAmount: false,
            sendPageState: page,
          },
        }}
      />
    </ContextAppLoadedProvider>
  );
};

describe('Confirm other wallet', () => {
  test('Tests that the review names the wallet and tags it as another wallet when the address is the one another wallet of the user saved.', () => {
    const view = render(confirmUi());
    expect(view.getAllByText('to Savings').length).toBeGreaterThan(0);
    expect(view.getByTestId('send.confirm.wallet')).toHaveTextContent(
      'send.own-wallet',
    );
  });

  test('Tests that the review keeps the contact name and tags the wallet beside it when the wallet is also a contact.', () => {
    const irene = new AddressBookFileClass(
      'Irene',
      address,
      '#e35f36',
      false,
      ChainNameEnum.mainChainName,
      'ZEC',
    );
    const view = render(confirmUi([irene]));
    expect(view.getAllByText('to Irene').length).toBeGreaterThan(0);
    expect(view.getByTestId('send.confirm.wallet')).toHaveTextContent(
      'send.wallet-tag',
    );
  });

  test('Tests that the review shows no wallet tag when the address was reached through a name.', () => {
    const view = render(confirmUi([], reachedBy('ana.zec')));
    expect(view.queryByTestId('send.confirm.wallet')).toBeNull();
  });
});
