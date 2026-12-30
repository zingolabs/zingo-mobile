/**
 * @format
 */

import 'react-native';
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import { AddressBookFileClass, ChainNameEnum } from '@app/AppState';
import RecipientField from '@screens/Send/components/RecipientField';
import Utils from '@app/utils/Utils';
import type { NameLookup } from '@screens/Send/components/RecipientField';

const irene = new AddressBookFileClass(
  'Irene',
  'u1irene0000000000000000000000000000000000',
  '#e35f36',
  false,
  ChainNameEnum.mainChainName,
  'ZEC',
);

afterEach(() => jest.restoreAllMocks());

const field = ({
  book = [irene],
  ...props
}: Partial<React.ComponentProps<typeof RecipientField>> & {
  book?: AddressBookFileClass[];
}) => {
  const handlers = {
    onPickContact: jest.fn(),
    onPickName: jest.fn(),
    onSaveContact: jest.fn(),
  };
  const view = render(
    <ContextAppLoadedProvider
      value={{
        ...defaultAppContextLoaded,
        translate: (key: string) => key,
        addressBook: book,
      }}
    >
      <RecipientField
        text=""
        onChangeText={jest.fn()}
        onClear={jest.fn()}
        valid={0}
        publicReceiver={false}
        legacyReceiver={false}
        focused={false}
        onFocus={jest.fn()}
        onBlur={jest.fn()}
        contact={undefined}
        pickedName=""
        otherWallet={{ kind: 'none' }}
        matches={[]}
        lookup={{ kind: 'none' }}
        onOpenBook={jest.fn()}
        onScan={jest.fn()}
        scanRef={React.createRef()}
        busy={false}
        own={false}
        {...handlers}
        {...props}
      />
    </ContextAppLoadedProvider>,
  );
  return { view, handlers };
};

describe('RecipientField', () => {
  test('Tests that typing a name lists the matching contacts and the name being looked up', () => {
    const lookup: NameLookup = { kind: 'loading', name: 'ire.zec' };
    const { view, handlers } = field({ text: 'ire', matches: [irene], lookup });
    expect(view.getByTestId('send.results')).toHaveTextContent(
      /send\.name-looking/,
    );
    fireEvent.press(view.getByTestId('send.result.contact.Irene'));
    expect(handlers.onPickContact).toHaveBeenCalledWith(irene);
  });

  test('Tests that a name nobody owns says so instead of an error', () => {
    const { view } = field({
      text: 'nobody',
      lookup: { kind: 'missing', name: 'nobody.zec' },
    });
    expect(view.getByTestId('send.results')).toHaveTextContent(
      /send\.name-nobody/,
    );
    expect(view.queryByTestId('send.addressplaceholder.error')).toBeNull();
  });

  test('Tests that a lookup the resolver did not answer says it failed instead of nobody', () => {
    const { view } = field({
      text: 'down',
      lookup: { kind: 'failed', name: 'down.zec' },
    });
    expect(view.getByTestId('send.results')).toHaveTextContent(
      /send.name-failed/,
    );
  });

  test('Tests that a found name not in the book is picked with its address', () => {
    const { view, handlers } = field({
      text: 'maria',
      lookup: { kind: 'found', name: 'maria.zec', address: 'u1maria' },
    });
    fireEvent.press(view.getByTestId('send.result.name'));
    expect(handlers.onPickName).toHaveBeenCalledWith('maria.zec', 'u1maria');
  });

  test('Tests that a looked-up name is picked under that name when an entry saved from another name holds its address.', () => {
    const pepe = new AddressBookFileClass(
      'Pepe',
      'u1ana',
      '#e35f36',
      false,
      ChainNameEnum.mainChainName,
      'ZEC',
      'pepe.zec',
    );
    const { view, handlers } = field({
      text: 'ana',
      lookup: { kind: 'found', name: 'ana.zec', address: 'u1ana' },
      book: [pepe],
    });
    fireEvent.press(view.getByTestId('send.result.name'));
    expect(handlers.onPickName).toHaveBeenCalledWith('ana.zec', 'u1ana');
    expect(handlers.onPickContact).not.toHaveBeenCalled();
  });

  test('Tests that a looked-up name keeps its own label when an entry saved from another name holds its address.', () => {
    const pepe = new AddressBookFileClass(
      'Pepe',
      'u1ana',
      '#e35f36',
      false,
      ChainNameEnum.mainChainName,
      'ZEC',
      'pepe.zec',
    );
    const { view } = field({
      text: 'ana',
      lookup: { kind: 'found', name: 'ana.zec', address: 'u1ana' },
      book: [pepe],
    });
    expect(view.getByTestId('send.result.name')).toHaveTextContent(
      /send\.name-not-contact/,
    );
  });

  test('Tests that a contact becomes a token with its name when the address is theirs', () => {
    const { view } = field({ text: irene.address, valid: 1, contact: irene });
    expect(view.getByTestId('send.token')).toHaveTextContent(/Irene/);
    expect(view.queryByTestId('send.addressplaceholder')).toBeNull();
  });

  test('Tests that a pasted transparent address warns that the payment is public', async () => {
    jest.spyOn(Utils, 'addressKind').mockResolvedValue('transparent');
    const { view } = field({
      text: 't1abcdefghijklmnopqrstuvwxyz1234567',
      valid: 1,
    });
    expect(await view.findByText('send.to-public')).toBeTruthy();
  });

  test('Tests that a tu1 address with an Orchard receiver gives no public warning when the wallet parses it as unified.', async () => {
    jest.spyOn(Utils, 'addressKind').mockResolvedValue('unified');
    const { view } = field({ text: 'tu1abcdefghijklmnopqrstuvwxyz', valid: 1 });
    expect(await view.findByText('addressbook.kind-unified')).toBeTruthy();
    expect(view.queryByText('send.to-public')).toBeNull();
  });

  test('Tests that a contact with a transparent address warns that the payment is public', async () => {
    jest.spyOn(Utils, 'addressKind').mockResolvedValue('transparent');
    const tContact = {
      ...irene,
      address: 't1abcdefghijklmnopqrstuvwxyz1234567',
    };
    const { view } = field({
      text: tContact.address,
      valid: 1,
      contact: tContact,
    });
    expect(view.getByTestId('send.token')).toHaveTextContent(/Irene/);
    expect(await view.findByText('send.to-public')).toBeTruthy();
    expect(view.queryByTestId('send.add-address')).toBeNull();
  });

  test('Tests that the save button offers a tag when the address belongs to the wallet', () => {
    const { view } = field({ text: 'u1walletaddress', valid: 1, own: true });
    expect(view.getByTestId('send.add-address')).toHaveTextContent(
      'send.save-tag',
    );
  });

  test('Tests that the save button offers a contact when the address belongs to someone else', () => {
    const { view } = field({ text: 'u1someoneelse', valid: 1 });
    expect(view.getByTestId('send.add-address')).toHaveTextContent(
      'swap.save-contact',
    );
  });

  test('Tests that text that is no address, contact or name says what is wrong', () => {
    const { view } = field({ text: '!!', valid: -1 });
    expect(view.getByTestId('send.addressplaceholder.error')).toHaveTextContent(
      'send.to-invalid',
    );
  });

  test('Tests that a Sapling address says Sapling takes no payment', () => {
    const { view } = field({ text: 'zs1abc', valid: -2 });
    expect(view.getByTestId('send.addressplaceholder.error')).toHaveTextContent(
      'send.to-sapling',
    );
  });

  test('Tests that an address kind the wallet cannot pay says it is unsupported', () => {
    const { view } = field({ text: 'tu1abc', valid: -3 });
    expect(view.getByTestId('send.addressplaceholder.error')).toHaveTextContent(
      'send.to-unsupported',
    );
  });

  test('Tests that a unified address says Ironwood takes the funds when it also has a Sapling receiver', () => {
    const { view } = field({ text: 'u1abc', valid: 1, legacyReceiver: true });
    expect(view.getByText('send.to-legacy-receiver')).toBeTruthy();
  });

  test('Tests that a contact says Ironwood takes the funds when its unified address also has a Sapling receiver', () => {
    const { view } = field({
      text: irene.address,
      valid: 1,
      contact: irene,
      legacyReceiver: true,
    });
    expect(view.getByTestId('send.token')).toHaveTextContent(/Irene/);
    expect(view.getByText('send.to-legacy-receiver')).toBeTruthy();
    expect(view.queryByTestId('send.add-address')).toBeNull();
  });

  test('Tests that a unified address warns that the payment is public when it lands in the transparent receiver', () => {
    const { view } = field({ text: 'u1abc', valid: 1, publicReceiver: true });
    expect(view.getByText('send.to-public')).toBeTruthy();
  });

  describe('other wallets', () => {
    const savings = {
      kind: 'wallet' as const,
      wallet: {
        id: 'savings',
        name: 'Savings',
        address: 'u1savings',
        viewOnly: false,
      },
    };

    test('Tests that the field marks the address as the wallet and offers no contact to save when it is another wallet of the user.', () => {
      const { view } = field({
        text: 'u1savings',
        valid: 1,
        otherWallet: savings,
      });
      expect(view.getByTestId('send.token.wallet')).toBeTruthy();
      expect(view.getByTestId('send.address.wallet')).toBeTruthy();
      expect(view.queryByTestId('send.add-address')).toBeNull();
    });

    test('Tests that the field shows the contact name beside the wallet tag when the wallet is also a contact.', () => {
      const { view } = field({
        text: 'u1savings',
        valid: 1,
        contact: irene,
        otherWallet: savings,
      });
      expect(view.getByTestId('send.token')).toHaveTextContent(/Irene/);
      expect(view.getByTestId('send.token.wallet')).toBeTruthy();
    });
  });
});
