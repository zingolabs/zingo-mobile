/**
 * @format
 */
import 'react-native';
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import { ChainNameEnum } from '@app/AppState';
import WalletsSheet from '@screens/Wallets/WalletsSheet';

jest.mock('@app/services/savedBalance', () => ({
  readSavedBalances: jest.fn(async () => ({})),
}));
jest.mock('@app/services/recoveryWalletInfo', () => ({
  recoveryEntriesOnDevice: jest.fn(async () => []),
  recoveryEntryFor: jest.fn(async () => ({ kind: 'none' })),
}));

const wallet = (name: string, order: number) => ({
  id: name,
  hasFile: true,
  meta: {
    v: 1,
    id: name,
    order,
    createdAt: 0,
    name,
    chain: ChainNameEnum.mainChainName,
  },
});

const NAMES = ['Main', 'Savings', 'Shop', 'Trips', 'Cold', 'Gifts', 'Taxes'];

const sheet = (count: number) =>
  render(
    <ContextAppLoadedProvider
      value={{
        ...defaultAppContextLoaded,
        translate: (key: string) => key,
        walletId: 'Main',
        wallets: NAMES.slice(0, count).map((name, i) => wallet(name, i + 1)),
      }}
    >
      <WalletsSheet />
    </ContextAppLoadedProvider>,
  );

describe('WalletsSheet filter', () => {
  test('Tests that the list has no filter when it holds six wallets.', async () => {
    const view = sheet(6);
    await act(async () => {});
    expect(view.queryByTestId('wallets.filter')).toBeNull();
  });

  test('Tests that the list keeps the wallets whose name holds the text, whatever its case, when the user filters seven wallets.', async () => {
    const view = sheet(7);
    await act(async () => {});
    fireEvent.changeText(view.getByTestId('wallets.filter'), ' sa');
    expect(view.getByTestId('wallets.row.Savings')).toBeTruthy();
    expect(view.queryByTestId('wallets.row.Main')).toBeNull();
    expect(view.queryByTestId('wallets.no-match')).toBeNull();
  });

  test('Tests that the list says no wallet matches and still offers Order list when the text matches none.', async () => {
    const view = sheet(7);
    await act(async () => {});
    fireEvent.changeText(view.getByTestId('wallets.filter'), 'zzz');
    expect(view.getByTestId('wallets.no-match')).toBeTruthy();
    expect(view.getByTestId('wallets.reorder')).toBeTruthy();
  });

  test('Tests that ordering lists every wallet and hides the filter when the user orders a filtered list.', async () => {
    const view = sheet(7);
    await act(async () => {});
    fireEvent.changeText(view.getByTestId('wallets.filter'), 'sa');
    fireEvent.press(view.getByTestId('wallets.reorder'));
    expect(view.queryByTestId('wallets.filter')).toBeNull();
    expect(view.getByTestId('wallets.order.Main.up')).toBeTruthy();
  });
});
