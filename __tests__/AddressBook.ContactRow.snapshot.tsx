/**
 * @format
 */

import 'react-native';
import React from 'react';
import { render } from '@testing-library/react-native';
import Utils from '@app/utils/Utils';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';

import ContactRow from '@screens/AddressBook/components/ContactRow';
import { AddressBookFileClass, ChainNameEnum } from '@app/AppState';
import { mockTranslate } from '../__mocks__/dataMocks/mockTranslate';

const alice = new AddressBookFileClass(
  'Alice',
  'u1alice',
  '#e35f36',
  false,
  ChainNameEnum.mainChainName,
  'ZEC',
);
const pedro = new AddressBookFileClass(
  'Pedro',
  't1pedro',
  '#8FB4E6',
  false,
  ChainNameEnum.mainChainName,
  'ZEC',
);

const noop = () => {};

const row = (
  contact: AddressBookFileClass,
  open: boolean,
  sendable: boolean,
  translate = mockTranslate,
) => {
  const state = { ...defaultAppContextLoaded, translate };
  return render(
    <ContextAppLoadedProvider value={state}>
      <ContactRow
        contact={contact}
        first
        open={open}
        sendable={sendable}
        swappable={false}
        editable
        flash={false}
        leaving={false}
        onToggle={noop}
        onSwipe={noop}
        onSend={noop}
        onSwap={noop}
        onCopy={noop}
        onEdit={noop}
        onDelete={noop}
        onLeft={noop}
      />
    </ContextAppLoadedProvider>,
  );
};

describe('ContactRow', () => {
  test('Tests that an open row offers Send, Copy, Edit and Delete when the wallet can spend.', () => {
    const screen = row(alice, true, true);
    expect(screen.getByTestId('addressbook.row.u1alice.send')).toBeTruthy();
    expect(screen.getByTestId('addressbook.row.u1alice.copy')).toBeTruthy();
    expect(screen.getByTestId('addressbook.row.u1alice.edit')).toBeTruthy();
    expect(screen.getByTestId('addressbook.row.u1alice.delete')).toBeTruthy();
    expect(screen.toJSON()).toMatchSnapshot();
  });

  test('Tests that an open row has no Send when the wallet is view-only.', () => {
    const screen = row(alice, true, false);
    expect(screen.queryByTestId('addressbook.row.u1alice.send')).toBeNull();
    expect(screen.getByTestId('addressbook.row.u1alice.copy')).toBeTruthy();
  });

  test('Tests that the Public tag shows when the contact holds a transparent address.', () => {
    expect(
      row(pedro, false, true).getByTestId('addressbook.row.t1pedro.public'),
    ).toBeTruthy();
    expect(
      row(alice, false, true).queryByTestId('addressbook.row.u1alice.public'),
    ).toBeNull();
  });

  test('Tests that a unified contact carries the legacy tag when its only receiver is Sapling.', async () => {
    jest.spyOn(Utils, 'isValidAddress').mockResolvedValueOnce({
      isValid: true,
      shieldedOnlyUA: '',
      reach: 'saplingPoolClosed',
    });
    const screen = row(alice, false, true, (key: string) => key);
    expect(await screen.findByText('RECEIVE.LEGACY')).toBeTruthy();
  });

  test('Tests that a unified contact carries the public tag when it pays its transparent receiver.', async () => {
    jest.spyOn(Utils, 'isValidAddress').mockResolvedValueOnce({
      isValid: true,
      shieldedOnlyUA: '',
      reach: 'transparentOnly',
    });
    const screen = row(alice, false, true, (key: string) => key);
    expect(await screen.findByText('ADDRESSBOOK.PUBLIC')).toBeTruthy();
  });

  test('Tests that a legacy contact offers only Copy and Delete, and an info icon, when its address is Sapling.', () => {
    const sapling = new AddressBookFileClass(
      'Sara',
      'zs1sara',
      '#8FB4E6',
      false,
      ChainNameEnum.mainChainName,
      'ZEC',
    );
    const screen = row(sapling, true, true);
    expect(screen.queryByTestId('addressbook.row.zs1sara.send')).toBeNull();
    expect(screen.queryByTestId('addressbook.row.zs1sara.edit')).toBeNull();
    expect(screen.getByTestId('addressbook.row.zs1sara.copy')).toBeTruthy();
    expect(screen.getByTestId('addressbook.row.zs1sara.delete')).toBeTruthy();
    expect(
      screen.getByTestId('addressbook.row.zs1sara.legacy-info'),
    ).toBeTruthy();
  });
});
