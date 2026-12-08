jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

const mockIsWalletAddress = jest.fn();
jest.mock('@app/walletBackend', () => ({
  ...jest.requireActual('@app/walletBackend'),
  isWalletAddress: (address: string) => mockIsWalletAddress(address),
}));

import { AddressBookFileClass, ChainNameEnum } from '@app/AppState';
import AddressBookFileImpl from '@app/services/AddressBookFileImpl';

const entry = (
  label: string,
  address: string,
  own: boolean,
): AddressBookFileClass => ({
  label,
  address,
  color: '#111111',
  own,
  chain: ChainNameEnum.mainChainName,
  swapChain: 'ZEC',
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('Tests that a tag of another wallet stays own when a new wallet opens. The book is shared by every wallet.', async () => {
  jest
    .spyOn(AddressBookFileImpl, 'readAddressBook')
    .mockResolvedValue([
      entry('USDT → ZEC', 'u1other', true),
      entry('Alice', 'u1alice', false),
    ]);
  const write = jest
    .spyOn(AddressBookFileImpl, 'writeAddressBook')
    .mockImplementation(async book => book);
  mockIsWalletAddress.mockResolvedValue(false);

  const book = await AddressBookFileImpl.markWalletAddresses();

  expect(book.map(c => [c.label, c.own])).toEqual([
    ['USDT → ZEC', true],
    ['Alice', false],
  ]);
  expect(write).not.toHaveBeenCalled();
});

test('Tests that an entry becomes own when it holds an address of the new wallet', async () => {
  jest
    .spyOn(AddressBookFileImpl, 'readAddressBook')
    .mockResolvedValue([
      entry('Mine', 'u1mine', false),
      entry('Alice', 'u1alice', false),
    ]);
  jest
    .spyOn(AddressBookFileImpl, 'writeAddressBook')
    .mockImplementation(async book => book);
  mockIsWalletAddress.mockImplementation(
    async (address: string) => address === 'u1mine',
  );

  const book = await AddressBookFileImpl.markWalletAddresses();

  expect(book.map(c => [c.label, c.own])).toEqual([
    ['Mine', true],
    ['Alice', false],
  ]);
});
