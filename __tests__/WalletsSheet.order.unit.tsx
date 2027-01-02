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
import { updateWalletMeta } from '@app/walletBackend';
import WalletsSheet from '@screens/Wallets/WalletsSheet';

jest.mock('@app/walletBackend', () => ({
  ...jest.requireActual('@app/walletBackend'),
  updateWalletMeta: jest.fn(async () => ({ ok: true, value: {} })),
}));
jest.mock('@app/services/savedBalance', () => ({
  readSavedBalances: jest.fn(async () => ({})),
}));
jest.mock('@app/services/recoveryWalletInfo', () => ({
  recoveryEntriesOnDevice: jest.fn(async () => []),
  recoveryEntryFor: jest.fn(async () => ({ kind: 'none' })),
}));

const wallet = (id: string, order: number) => ({
  id,
  hasFile: true,
  meta: {
    v: 1,
    id,
    order,
    createdAt: 0,
    name: id,
    chain: ChainNameEnum.mainChainName,
  },
});

const sheet = (refreshWallets = jest.fn(async () => {})) =>
  render(
    <ContextAppLoadedProvider
      value={{
        ...defaultAppContextLoaded,
        translate: (key: string) => key,
        walletId: 'a',
        wallets: [wallet('a', 1), wallet('b', 2), wallet('c', 3)],
        refreshWallets,
      }}
    >
      <WalletsSheet />
    </ContextAppLoadedProvider>,
  );

describe('WalletsSheet ordering', () => {
  beforeEach(() => jest.mocked(updateWalletMeta).mockClear());

  test('Tests that Order list shows the arrows and the hint, and Done brings the wallets back, when the user orders the list.', async () => {
    const view = sheet();
    await act(async () => {});
    fireEvent.press(view.getByTestId('wallets.reorder'));
    expect(view.getByTestId('wallets.reorder-hint')).toBeTruthy();
    expect(view.getByTestId('wallets.order.a.up')).toBeDisabled();
    expect(view.queryByTestId('wallets.add')).toBeNull();
    fireEvent.press(view.getByTestId('wallets.reorder-done'));
    expect(view.getByTestId('wallets.row.a')).toBeTruthy();
  });

  test('Tests that an arrow writes the two wallets that trade places and lists the wallets again when it is pressed.', async () => {
    const refreshWallets = jest.fn(async () => {});
    const view = sheet(refreshWallets);
    await act(async () => {});
    fireEvent.press(view.getByTestId('wallets.reorder'));
    await act(async () => {
      fireEvent.press(view.getByTestId('wallets.order.c.up'));
    });
    expect(jest.mocked(updateWalletMeta).mock.calls).toEqual([
      ['c', { order: 2 }],
      ['b', { order: 3 }],
    ]);
    expect(refreshWallets).toHaveBeenCalled();
  });
});
