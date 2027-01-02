/**
 * @format
 */

import 'react-native';
import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react-native';
import ValueTransferDetail from '@screens/ValueTransferDetail';
import {
  defaultAppContextLoaded,
  ContextAppLoadedProvider,
} from '@app/context';
import { mockTranslate } from '../__mocks__/dataMocks/mockTranslate';
import { mockInfo } from '../__mocks__/dataMocks/mockInfo';
import { mockTotalBalance } from '../__mocks__/dataMocks/mockTotalBalance';
import { mockValueTransfers } from '../__mocks__/dataMocks/mockValueTransfers';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppDrawerParamList } from '@app/types';
import { ChainNameEnum, Route } from '@app/AppState';
import mockNavigation from '../__mocks__/dataMocks/mockNavigation';

function makeDrawerProps(
  i: number,
): NativeStackScreenProps<AppDrawerParamList, 'ValueTransferDetail'> {
  return {
    navigation: mockNavigation,
    route: {
      key: 'Key-1',
      name: Route.ValueTransferDetail,
      params: {
        index: i,
        vt: mockValueTransfers[i],
        valueTransfersSliced: mockValueTransfers,
        totalLength: mockValueTransfers.length,
      },
    },
  };
}

describe('Component History ValueTransferDetail - test', () => {
  const state = { ...defaultAppContextLoaded };
  state.translate = mockTranslate;
  state.info = mockInfo;
  state.totalBalance = mockTotalBalance;
  state.valueTransfers = mockValueTransfers;

  const amountOf = () => screen.getByTestId('valuetransferdetail.amount');
  const open = (i: number, context = state) =>
    render(
      <ContextAppLoadedProvider value={context}>
        <ValueTransferDetail {...makeDrawerProps(i)} />
      </ContextAppLoadedProvider>,
    );

  test('Tests that a sent transfer shows its amount, fee and memo once when it went to two addresses', () => {
    open(0);
    expect(amountOf()).toHaveTextContent(/0\.1234/);
    screen.getByText(/0\.0001/);
    screen.getByText('hola & hello');
    expect(screen.queryByText('hola & hello\nhello & hola')).toBe(null);
  });

  test('Tests that a memo sent to oneself shows both memos when it carried two', () => {
    open(1);
    expect(amountOf()).toHaveTextContent(/0/);
    screen.getByText(/0\.0001/);
    screen.getByText('orchard memo\nsapling memo');
  });

  test('Tests that a send to oneself shows its fee when it paid one', () => {
    open(2);
    screen.getByText(/0\.0001/);
  });

  test('Tests that a received transfer shows its amount and memo once when it came in two pools', () => {
    open(3);
    expect(amountOf()).toHaveTextContent(/0\.7765/);
    screen.getByText('hola & hello');
    expect(screen.queryByText('hola & hello\nhello & hola')).toBe(null);
  });

  test('Tests that a shielding shows its amount and fee when it is open', () => {
    open(4);
    expect(amountOf()).toHaveTextContent(/0\.0009/);
    screen.getByText(/0\.0001/);
  });

  test('Tests that a rejection shows its amount and fee when it is open', () => {
    open(5);
    expect(amountOf()).toHaveTextContent(/0\.0009/);
    screen.getByText(/0\.0001/);
  });

  test('Tests that a send offers to save its address as a contact when the address book lacks it', () => {
    const launchAddTagModal = jest.fn();
    open(0, { ...state, addressBook: [], launchAddTagModal });
    fireEvent.press(screen.getByTestId('valuetransferdetail.save-contact'));
    expect(launchAddTagModal).toHaveBeenCalledWith(
      mockValueTransfers[0].address,
    );
  });

  test('Tests that a send shows no save action when its address is already a contact', () => {
    open(0, {
      ...state,
      addressBook: [
        {
          label: 'Ana',
          color: 'Ana',
          address: mockValueTransfers[0].address ?? '',
        },
      ] as never,
    });
    expect(screen.queryByTestId('valuetransferdetail.save-contact')).toBe(null);
  });

  test('Tests that a send to another wallet of the user is marked as that wallet and offers Send more instead of a contact when it is opened.', () => {
    const savings = {
      id: 'savings',
      hasFile: true,
      meta: {
        v: 1,
        id: 'savings',
        order: 1,
        createdAt: 0,
        name: 'Savings',
        savedAddress: mockValueTransfers[0].address ?? '',
      },
    };
    open(0, {
      ...state,
      addressBook: [],
      walletId: 'open',
      wallets: [savings],
      walletChainName: ChainNameEnum.mainChainName,
    });
    expect(screen.getByTestId('valuetransferdetail.wallet')).toBeTruthy();
    expect(screen.queryByTestId('valuetransferdetail.save-contact')).toBe(null);
    expect(screen.getByTestId('valuetransferdetail.send-more')).toBeTruthy();
  });

  test('Tests that the amount carries a sign only when money left or came into the wallet', () => {
    const signOf = (i: number) => {
      const view = open(i);
      const text = String(
        [screen.getByTestId('valuetransferdetail.amount').props.children]
          .flat(Infinity)
          .join(''),
      );
      view.unmount();
      return text.startsWith('+') ? '+' : text.startsWith('−') ? '−' : '';
    };
    expect(signOf(0)).toBe('−'); // sent
    expect(signOf(3)).toBe('+'); // received
    expect(signOf(1)).toBe(''); // memo to self
    expect(signOf(2)).toBe(''); // send to self
    expect(signOf(4)).toBe(''); // shield
    expect(signOf(5)).toBe(''); // rejection
  });
});

describe('ValueTransferDetail with an OP_RETURN', () => {
  test('Tests that the OP_RETURN text shows under its own label when the transaction carries one. A transparent Maya or THORChain payout signs itself there.', () => {
    const vt = {
      ...mockValueTransfers[3],
      memos: undefined,
      opReturnData: ['OUT:ABC123'],
    };
    const props = makeDrawerProps(3);
    render(
      <ContextAppLoadedProvider
        value={{
          ...defaultAppContextLoaded,
          translate: mockTranslate,
          info: mockInfo,
          totalBalance: mockTotalBalance,
          valueTransfers: mockValueTransfers,
        }}
      >
        <ValueTransferDetail
          {...props}
          route={{
            ...props.route,
            params: {
              index: 3,
              vt,
              valueTransfersSliced: mockValueTransfers,
              totalLength: mockValueTransfers.length,
            },
          }}
        />
      </ContextAppLoadedProvider>,
    );
    expect(
      screen.getByTestId('valuetransferdetail.op-return'),
    ).toHaveTextContent('OUT:ABC123');
    expect(screen.queryByTestId('valuetransferdetail.memo')).toBe(null);
  });
});
