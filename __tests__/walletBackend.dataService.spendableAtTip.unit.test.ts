jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import RPCModule from '@app/RPCModule';
import { DataService } from '@app/walletBackend/modules/DataService';
import { mockOfflineServer } from '../__mocks__/dataMocks/mockServer';
import { mockWalletBackendConfig } from '../__mocks__/dataMocks/mockWalletBackendConfig';

const bridge = RPCModule as unknown as Record<string, jest.Mock>;

const spendable = (zats: number) =>
  bridge.getSpendableBalanceTotalInfo.mockResolvedValue(
    JSON.stringify({ spendable_balance: zats }),
  );

const serviceAt = (walletHeight: number, serverHeight: number) => {
  const onBalanceChanged = jest.fn();
  const service = new DataService(
    mockWalletBackendConfig({ onBalanceChanged, server: mockOfflineServer }),
  );
  service.lastWalletBlockHeight = walletHeight;
  service.lastServerBlockHeight = serverHeight;
  return { service, onBalanceChanged };
};

const lastSpendable = (onBalanceChanged: jest.Mock): number =>
  onBalanceChanged.mock.calls[onBalanceChanged.mock.calls.length - 1][0]
    .totalSpendableBalance;

beforeEach(() => {
  jest.clearAllMocks();
  bridge.getBalanceInfo.mockResolvedValue(JSON.stringify({}));
});

test('Tests that the spendable balance read at the tip stays while the wallet scans a newer block. zingolib counts the notes as possibly spent until that scan ends.', async () => {
  const { service, onBalanceChanged } = serviceAt(1000, 1000);
  spendable(50_000_000);
  await service.fetchTotalBalance();

  service.lastServerBlockHeight = 1001;
  spendable(0);
  await service.fetchTotalBalance();

  expect(lastSpendable(onBalanceChanged)).toBe(0.5);
});

test('Tests that the spendable balance follows zingolib again when the wallet reaches the tip', async () => {
  const { service, onBalanceChanged } = serviceAt(1000, 1000);
  spendable(50_000_000);
  await service.fetchTotalBalance();

  service.lastWalletBlockHeight = 1001;
  service.lastServerBlockHeight = 1001;
  spendable(0);
  await service.fetchTotalBalance();

  expect(lastSpendable(onBalanceChanged)).toBe(0);
});

test('Tests that a wallet with no tip reading yet shows what zingolib reads, even while it scans', async () => {
  const { service, onBalanceChanged } = serviceAt(900, 1000);
  spendable(30_000_000);
  await service.fetchTotalBalance();

  expect(lastSpendable(onBalanceChanged)).toBe(0.3);
});

test('Tests that the spendable balance read at the tip stays while zingolib still has a block to scan, even when the app has not seen the new tip', async () => {
  const { service, onBalanceChanged } = serviceAt(1000, 1000);
  spendable(50_000_000);
  await service.fetchTotalBalance();

  bridge.statusSyncInfo.mockResolvedValue(
    JSON.stringify({
      scan_ranges: [
        { priority: 'Scanned', start_block: 1, end_block: 1000 },
        { priority: 'ChainTip', start_block: 1001, end_block: 1001 },
      ],
    }),
  );
  spendable(0);
  await service.fetchTotalBalance();

  expect(lastSpendable(onBalanceChanged)).toBe(0.5);
});

test('Tests that a spendable balance zingolib gives during a first sync holds through a 0 read while blocks are still left to scan. pepper-sync scans the tip first, so tip notes are spendable before the historic scan ends.', async () => {
  const { service, onBalanceChanged } = serviceAt(900, 1000);
  bridge.statusSyncInfo.mockResolvedValue(
    JSON.stringify({
      scan_ranges: [{ priority: 'Historic', start_block: 1, end_block: 899 }],
    }),
  );
  spendable(20_000_000);
  await service.fetchTotalBalance();
  spendable(0);
  await service.fetchTotalBalance();

  expect(lastSpendable(onBalanceChanged)).toBe(0.2);
});
