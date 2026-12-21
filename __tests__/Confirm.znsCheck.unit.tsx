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

const mockAuthorize = jest.fn(async () => true);
jest.mock('@app/hooks/useAuthorize', () => ({
  useAuthorize: () => mockAuthorize,
}));

import 'react-native';
import React from 'react';

import { fireEvent, render } from '@testing-library/react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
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
import { AppDrawerParamList } from '@app/types';
import type { ZnsCheck } from '@app/uris/recheckZnsContact';
import { SendPermitInputs } from '@app/walletBackend/transforms/sendPermit';
import { mockInfo } from '../__mocks__/dataMocks/mockInfo';
import mockNavigation from '../__mocks__/dataMocks/mockNavigation';
import { mockOnline } from '../__mocks__/dataMocks/mockOnline';
import mockSendPageState from '../__mocks__/dataMocks/mockSendPageState';
import { mockTotalBalance } from '../__mocks__/dataMocks/mockTotalBalance';
import { mockZecPrice } from '../__mocks__/dataMocks/mockZecPrice';

const translate = (key: string): TranslateType =>
  key === 'send.sending-to' ? 'to {who}' : key;

const online = mockOnline;

function makeProps(
  znsCheck?: ZnsCheck,
  page: SendPageStateClass = mockSendPageState,
): NativeStackScreenProps<AppDrawerParamList, 'Confirm'> {
  return {
    navigation: mockNavigation,
    route: {
      key: 'Key-1',
      name: Route.Confirm,
      params: {
        calculatedFee: 0.00001,
        proposalPools: { source: ['ironwood'], destination: ['ironwood'] },
        sendAllAmount: false,
        sendPageState: page,
        znsCheck,
      },
    },
  };
}

const confirmUi = (
  inputs: SendPermitInputs,
  znsCheck?: ZnsCheck,
  addressBook: AddressBookFileClass[] = [],
  page: SendPageStateClass = mockSendPageState,
) => {
  const state = { ...defaultAppContextLoaded };
  state.translate = translate;
  state.info = mockInfo;
  state.totalBalance = mockTotalBalance;
  state.zecPrice = mockZecPrice;
  state.biometrics = false;
  state.server = inputs.server;
  state.netInfo = inputs.netInfo;
  state.mixnetView = inputs.mixnetView;
  state.addressBook = addressBook;
  return (
    <ContextAppLoadedProvider value={state}>
      <Confirm {...makeProps(znsCheck, page)} />
    </ContextAppLoadedProvider>
  );
};

describe('Confirm ZNS name', () => {
  test('Tests that the review warns and the button names the new address when the name moved', () => {
    const { getByTestId, getByText } = render(
      confirmUi(online, {
        kind: 'changed',
        alias: 'pepe.zec',
        previous: 'u1old',
        address: 'u1new',
      }),
    );
    expect(getByTestId('send.confirm.zns-changed')).toBeTruthy();
    expect(getByText('send.confirm-nym-new')).toBeTruthy();
  });

  test('Tests that the review says the name went unchecked when the resolver did not answer', () => {
    const { getByTestId, queryByTestId } = render(
      confirmUi(online, { kind: 'unchecked', alias: 'pepe.zec' }),
    );
    expect(getByTestId('send.confirm.zns-unchecked')).toBeTruthy();
    expect(queryByTestId('send.confirm.zns-changed')).toBeNull();
  });

  const savedPepe = new AddressBookFileClass(
    'Pepe',
    mockSendPageState.toaddr.to,
    '#e35f36',
    false,
    ChainNameEnum.mainChainName,
    'ZEC',
    'pepe.zec',
  );

  const reachedBy = (znsAlias: string) => {
    const page = new SendPageStateClass(new ToAddrClass(0));
    page.toaddr.to = mockSendPageState.toaddr.to;
    page.toaddr.amount = '0.1';
    page.toaddr.znsAlias = znsAlias;
    return page;
  };

  test('Tests that the review names the typed name when an entry saved from another name holds the address.', () => {
    const { getAllByText, queryByText } = render(
      confirmUi(online, undefined, [savedPepe], reachedBy('ana.zec')),
    );
    expect(getAllByText('to ana.zec').length).toBeGreaterThan(0);
    expect(queryByText('to Pepe')).toBeNull();
  });

  test('Tests that the review says the name went unchecked when a pasted address is held by an entry saved from a name.', () => {
    const { getByTestId } = render(
      confirmUi(online, undefined, [savedPepe], reachedBy('')),
    );
    expect(getByTestId('send.confirm.zns-address-only')).toBeTruthy();
  });

  test('Tests that the review speaks of the typed address when a typed name moved. No entry is saved from it.', () => {
    const { getByText, queryByText } = render(
      confirmUi(online, {
        kind: 'changed',
        alias: 'ana.zec',
        previous: 'u1ana',
        address: 'u1ana2',
        typed: true,
      }),
    );
    expect(getByText('send.zns-changed-typed')).toBeTruthy();
    expect(queryByText('send.zns-changed')).toBeNull();
  });

  test('Tests that the send stays off until the user checks the new address when the name moved. The review gives the block of the change.', () => {
    const { getByTestId, getByText } = render(
      confirmUi(online, {
        kind: 'changed',
        alias: 'pepe.zec',
        previous: 'u1old',
        address: 'u1new',
        height: 3100000,
      }),
    );
    expect(getByText(/send\.zns-changed-at/)).toBeTruthy();
    expect(getByTestId('send.confirm.button')).toBeDisabled();
    fireEvent.press(getByTestId('send.confirm.zns-accept'));
    expect(getByTestId('send.confirm.button')).toBeEnabled();
  });

  test('Tests that an entry of another network never names the recipient when it was saved from the name reached by.', () => {
    const testnetPepe = new AddressBookFileClass(
      'TestnetPepe',
      'utest1pepe',
      '#e35f36',
      false,
      ChainNameEnum.testChainName,
      'ZEC',
      'pepe.zec',
    );
    const { getAllByText, queryByText } = render(
      confirmUi(online, undefined, [testnetPepe], reachedBy('pepe.zec')),
    );
    expect(getAllByText('to pepe.zec').length).toBeGreaterThan(0);
    expect(queryByText('to TestnetPepe')).toBeNull();
  });
});
