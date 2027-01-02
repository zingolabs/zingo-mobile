jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);
jest.mock('@app/walletBackend/utils/walletStore', () => ({
  walletsOnDevice: jest.fn(),
  loadWallet: jest.fn(),
  updateWalletMeta: jest.fn(async () => ({ ok: true, value: {} })),
}));
jest.mock('@app/swap/SwapStore', () => ({
  SwapStore: { madeAddressesFor: jest.fn(async () => ['u1swap']) },
}));
jest.mock('@app/services/SettingsFileImpl', () => ({
  __esModule: true,
  default: {
    serverOf: jest.fn(async () => ({ server: { chainName: 'main' } })),
  },
}));

import RPCModule from '@app/RPCModule';
import {
  WalletEntry,
  loadWallet,
  updateWalletMeta,
  walletsOnDevice,
} from '@app/walletBackend/utils/walletStore';
import { readSavedAddresses } from '@app/services/readSavedAddresses';

const bridge = RPCModule as unknown as Record<string, jest.Mock>;
const load = loadWallet as jest.Mock;
const patch = updateWalletMeta as jest.Mock;

const wallet = (id: string, savedAddress?: string): WalletEntry => ({
  id,
  hasFile: true,
  meta: {
    v: 1,
    id,
    order: 0,
    createdAt: 0,
    name: id,
    ...(savedAddress ? { savedAddress } : {}),
  },
});

const onDevice = (wallets: WalletEntry[], active: string) =>
  (walletsOnDevice as jest.Mock).mockResolvedValue({
    ok: true,
    value: { active: { kind: 'wallet', id: active }, wallets },
  });

const addresses = JSON.stringify([
  { address_index: 0, encoded_address: 'u1old', has_orchard: true },
  { address_index: 1, encoded_address: 'u1swap', has_orchard: true },
]);

beforeEach(() => {
  jest.clearAllMocks();
  bridge.getUnifiedAddressesInfo.mockResolvedValue(addresses);
});

test('Tests that a wallet with no saved address opens offline for it and the active one opens again when the read ends', async () => {
  onDevice([wallet('active', 'u1mine'), wallet('other')], 'active');
  load.mockResolvedValue({ ok: true, value: '' });

  await readSavedAddresses();

  expect(load.mock.calls.map(c => [c[0], c[1]])).toEqual([
    ['other', ''],
    ['active', ''],
  ]);
  expect(patch).toHaveBeenCalledWith('other', { savedAddress: 'u1old' });
});

test('Tests that a wallet that will not open saves nothing and the active one still opens again when its open fails', async () => {
  onDevice([wallet('active'), wallet('broken')], 'active');
  load
    .mockResolvedValueOnce({
      ok: false,
      error: { code: 'Unknown', message: '' },
    })
    .mockResolvedValueOnce({ ok: true, value: '' });

  await readSavedAddresses();

  expect(patch).not.toHaveBeenCalled();
  expect(load).toHaveBeenLastCalledWith(
    'active',
    '',
    'main',
    expect.anything(),
    expect.anything(),
  );
});

test('Tests that no wallet opens when every other wallet already saved its address', async () => {
  onDevice([wallet('active'), wallet('other', 'u1other')], 'active');

  await readSavedAddresses();

  expect(load).not.toHaveBeenCalled();
});
