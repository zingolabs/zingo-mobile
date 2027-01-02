import {
  AddressKindEnum,
  ChainNameEnum,
  UnifiedAddressClass,
} from '@app/AppState';
import {
  otherWalletOf,
  otherWalletsOf,
  pickSavedAddress,
} from '@app/services/savedAddress';
import { WalletEntry } from '@app/walletBackend/utils/walletStore';

const ua = (
  index: number,
  address: string,
  pools: { orchard?: boolean; sapling?: boolean; transparent?: boolean } = {
    orchard: true,
  },
) =>
  new UnifiedAddressClass(
    index,
    address,
    AddressKindEnum.u,
    !!pools.orchard,
    !!pools.sapling,
    !!pools.transparent,
  );

const wallet = (
  id: string,
  meta: Partial<WalletEntry['meta']> = {},
): WalletEntry => ({
  id,
  hasFile: true,
  meta: { v: 1, id, order: 0, createdAt: 0, name: `name-${id}`, ...meta },
});

test('Tests that the newest unified address is saved when no swap made it', () => {
  expect(
    pickSavedAddress([ua(0, 'u1a'), ua(2, 'u1c'), ua(1, 'u1b')], new Set()),
  ).toEqual({ kind: 'address', address: 'u1c' });
});

test('Tests that an address a swap made is passed over when a newer one exists', () => {
  expect(
    pickSavedAddress([ua(0, 'u1a'), ua(1, 'u1swap')], new Set(['u1swap'])),
  ).toEqual({ kind: 'address', address: 'u1a' });
});

test('Tests that a transparent-only address is never saved when it is the newest', () => {
  expect(
    pickSavedAddress(
      [ua(0, 'u1a'), ua(1, 'u1t', { transparent: true })],
      new Set(),
    ),
  ).toEqual({ kind: 'address', address: 'u1a' });
});

test('Tests that nothing is saved when every address was made by a swap', () => {
  expect(pickSavedAddress([ua(0, 'u1swap')], new Set(['u1swap']))).toEqual({
    kind: 'none',
  });
});

test('Tests that the other wallets keep the user order and leave out the open one, other networks and wallets with no address', () => {
  const wallets = [
    wallet('b', { savedAddress: 'u1b', kind: 'ufvk' }),
    wallet('open', { savedAddress: 'u1open' }),
    wallet('test', {
      savedAddress: 'utest',
      chain: ChainNameEnum.testChainName,
    }),
    wallet('none'),
    wallet('a', { savedAddress: 'u1a' }),
  ];
  expect(otherWalletsOf(wallets, 'open', ChainNameEnum.mainChainName)).toEqual([
    { id: 'b', name: 'name-b', address: 'u1b', viewOnly: true },
    { id: 'a', name: 'name-a', address: 'u1a', viewOnly: false },
  ]);
});

test('Tests that an address is recognised as another wallet only when that wallet saved it', () => {
  const wallets = [wallet('open'), wallet('a', { savedAddress: 'u1a' })];
  expect(
    otherWalletOf(wallets, 'open', ChainNameEnum.mainChainName, 'u1a'),
  ).toMatchObject({ kind: 'wallet', wallet: { name: 'name-a' } });
  expect(
    otherWalletOf(wallets, 'open', ChainNameEnum.mainChainName, 'u1x'),
  ).toEqual({ kind: 'none' });
});
