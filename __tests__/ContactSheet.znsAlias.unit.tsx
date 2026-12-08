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

import ContactSheet, { ContactEdit } from '@ui/widgets/ContactSheet';
import { AddressBookFileClass, ChainNameEnum } from '@app/AppState';
import { mockTranslate } from '../__mocks__/dataMocks/mockTranslate';

jest.mock('@app/RPCModule', () => ({
  __esModule: true,
  default: {
    parseAddressInfo: async (address: string) =>
      /^u/.test(address)
        ? JSON.stringify({
            status: 'success',
            chain_name: 'main',
            address_kind: 'unified',
          })
        : JSON.stringify({ status: 'Invalid address' }),
    checkMyAddressInfo: async () =>
      JSON.stringify({ is_wallet_address: false }),
  },
}));

const pepe = new AddressBookFileClass(
  'Pepe',
  'u1old',
  '#e35f36',
  false,
  ChainNameEnum.mainChainName,
  'ZEC',
  'pepe.zec',
);

const sheet = (
  edit: ContactEdit,
  book: AddressBookFileClass[],
  onSave = jest.fn(async () => {}),
) =>
  render(
    <ContextAppLoadedProvider
      value={{ ...defaultAppContextLoaded, translate: mockTranslate }}
    >
      <ContactSheet
        edit={edit}
        book={book}
        walletChain={ChainNameEnum.mainChainName}
        onSave={onSave}
      />
    </ContextAppLoadedProvider>,
  );

describe('ContactSheet ZNS name', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  test('Tests that the contact keeps the name its address came from when it is saved from a resolved name', async () => {
    const onSave = jest.fn(async () => {});
    const screen = sheet(
      {
        kind: 'new',
        preset: 'u1pepe',
        label: 'pepe.zec',
        znsAlias: 'pepe.zec',
      },
      [],
      onSave,
    );
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    fireEvent.press(screen.getByTestId('addressbook.save'));
    expect(onSave).toHaveBeenCalledWith(
      'pepe.zec',
      'u1pepe',
      'ZEC',
      'pepe.zec',
    );
  });

  test('Tests that the contact drops the name when the user changes the address', async () => {
    const onSave = jest.fn(async () => {});
    const screen = sheet({ kind: 'edit', contact: pepe }, [pepe], onSave);
    fireEvent.changeText(
      screen.getByTestId('addressbook.address-field'),
      'u1other',
    );
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    fireEvent.press(screen.getByTestId('addressbook.save'));
    expect(onSave).toHaveBeenCalledWith('Pepe', 'u1other', 'ZEC', undefined);
  });

  test('Tests that Save stays disabled when a contact already follows the same name under the other suffix', async () => {
    const onSave = jest.fn(async () => {});
    const screen = sheet(
      { kind: 'new', preset: 'u1new', label: 'Pepe 2', znsAlias: 'PEPE.zcash' },
      [pepe],
      onSave,
    );
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    fireEvent.press(screen.getByTestId('addressbook.save'));
    expect(onSave).not.toHaveBeenCalled();
  });
});
