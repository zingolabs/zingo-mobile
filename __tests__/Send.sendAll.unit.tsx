jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import 'react-native';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import Send from '@screens/Send';
import {
  defaultAppContextLoaded,
  ContextAppLoadedProvider,
} from '@app/context';
import { Route, SendPageStateClass, ToAddrClass } from '@app/AppState';
import Utils from '@app/utils';
import RPCModule from '@app/RPCModule';
import { mockAddresses } from '../__mocks__/dataMocks/mockAddresses';
import { mockTranslate } from '../__mocks__/dataMocks/mockTranslate';
import { mockInfo } from '../__mocks__/dataMocks/mockInfo';
import { mockOnline } from '../__mocks__/dataMocks/mockOnline';
import { mockTotalBalance } from '../__mocks__/dataMocks/mockTotalBalance';
import mockNavigation from '../__mocks__/dataMocks/mockNavigation';

const bridge = RPCModule as unknown as Record<string, jest.Mock>;
const ZATOSHIS = 10 ** 8;
const ADDRESS = 'UA-recipient-address-000000';

const mount = async () => {
  const sendPageState = new SendPageStateClass(new ToAddrClass(0));
  sendPageState.toaddr.to = ADDRESS;
  render(
    <ContextAppLoadedProvider
      value={{
        ...defaultAppContextLoaded,
        ...mockOnline,
        addresses: mockAddresses,
        translate: mockTranslate,
        info: mockInfo,
        totalBalance: mockTotalBalance,
        sendPageState,
      }}
    >
      <Send
        navigation={mockNavigation}
        route={{ key: 'Key-1', name: Route.Send, params: undefined }}
      />
    </ContextAppLoadedProvider>,
  );
  fireEvent(screen.getByTestId('send.container'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } },
  });
  await act(async () => {});
};

beforeEach(() => {
  jest
    .spyOn(Utils, 'isValidAddress')
    .mockResolvedValue({ isValid: true, shieldedOnlyUA: '', reach: 'payable' });
  bridge.getSpendableBalanceWithAddressInfo.mockResolvedValue(
    JSON.stringify({ spendable_balance: 0.2 * ZATOSHIS }),
  );
  bridge.previewSendAllProcess.mockResolvedValue(
    JSON.stringify({ fee: 10000, amount: 0.2 * ZATOSHIS }),
  );
  bridge.previewSendProcess.mockResolvedValue(JSON.stringify({ fee: 10000 }));
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

test('Tests that the send is a send-all when MAX is pressed', async () => {
  await mount();
  await act(async () => {
    fireEvent.press(screen.getByTestId('send.max'));
  });
  expect(bridge.previewSendAllProcess).toHaveBeenCalledWith(ADDRESS, '');
  expect(bridge.previewSendProcess).not.toHaveBeenCalled();
});

test('Tests that the send is an ordinary one when the maximum is typed', async () => {
  await mount();
  await act(async () => {
    fireEvent.changeText(screen.getByTestId('send.amount'), '0.2');
  });
  await act(async () => {});
  expect(bridge.previewSendProcess).toHaveBeenCalled();
  expect(bridge.previewSendAllProcess).not.toHaveBeenCalled();
});

test('Tests that the send is an ordinary one when the amount MAX set is typed over', async () => {
  await mount();
  await act(async () => {
    fireEvent.press(screen.getByTestId('send.max'));
  });
  bridge.previewSendAllProcess.mockClear();
  await act(async () => {
    fireEvent.changeText(screen.getByTestId('send.amount'), '0.');
  });
  await act(async () => {
    fireEvent.changeText(screen.getByTestId('send.amount'), '0.2');
  });
  await act(async () => {});
  expect(bridge.previewSendProcess).toHaveBeenCalled();
  expect(bridge.previewSendAllProcess).not.toHaveBeenCalled();
});
