jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import { AddressBookFileClass, ChainNameEnum } from '@app/AppState';
import {
  addressName,
  bookWithTags,
  claimOwnEntries,
} from '@app/services/addressTags';

const MAIN = ChainNameEnum.mainChainName;

const entry = (
  label: string,
  address: string,
  own: boolean,
): AddressBookFileClass => ({
  label,
  address,
  color: '#111111',
  own,
  chain: MAIN,
  swapChain: 'ZEC',
});

test('Tests that an own entry of the open wallet leaves the shared book and becomes its tag when the wallet opens', async () => {
  const book = [
    entry('USDT → ZEC · Nov 27', 'u1mine', true),
    entry('Alice', 'u1alice', false),
  ];

  const claimed = await claimOwnEntries(
    book,
    {},
    async address => address === 'u1mine',
  );

  expect(claimed.book.map(e => e.label)).toEqual(['Alice']);
  expect(claimed.tags).toEqual({
    u1mine: { label: 'USDT → ZEC · Nov 27', color: '#111111' },
  });
});

test('Tests that the own entry of another wallet stays in the shared book when this wallet opens. It waits for its own wallet.', async () => {
  const book = [entry('ETH → ZEC · Nov 7', 'u1other', true)];
  const tags = {};

  const claimed = await claimOwnEntries(book, tags, async () => false);

  expect(claimed.book).toBe(book);
  expect(claimed.tags).toBe(tags);
});

test('Tests that a tag the wallet already holds wins when an older own entry names the same address', async () => {
  const claimed = await claimOwnEntries(
    [entry('Old name', 'u1mine', true)],
    { u1mine: { label: 'New name', color: '#222222' } },
    async () => true,
  );

  expect(claimed.tags.u1mine.label).toBe('New name');
});

test('Tests that a contact holding an address of the wallet comes before its tag when the screens look the address up', () => {
  const book = bookWithTags(
    [entry('Savings', 'u1mine', false)],
    { u1mine: { label: 'Swap', color: '#222222' } },
    MAIN,
  );

  expect(book.find(e => e.address === 'u1mine')?.label).toBe('Savings');
  expect(book.find(e => e.own && e.address === 'u1mine')?.label).toBe('Swap');
});

test('Tests that an address is named by its tag and its contact joined by a slash when it has both', () => {
  const book = [
    entry('Mom', 'u1mine', false),
    entry('Savings', 'u1mine', true),
  ];

  expect(addressName(book, 'u1mine')).toBe('Savings / Mom');
  expect(addressName(book.slice(0, 1), 'u1mine')).toBe('Mom');
  expect(addressName(book, 'u1other')).toBe('');
});
