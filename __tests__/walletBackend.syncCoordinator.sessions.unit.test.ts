jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import RPCModule from '@app/RPCModule';
import { SyncCoordinator } from '@app/walletBackend/modules/SyncCoordinator';
import type { DataService } from '@app/walletBackend/modules/DataService';
import { mockServer } from '../__mocks__/dataMocks/mockServer';
import { mockWalletBackendConfig } from '../__mocks__/dataMocks/mockWalletBackendConfig';

const bridge = RPCModule as unknown as Record<string, jest.Mock>;

const coordinatorWith = (syncStopped: boolean) => {
  const onSyncSession = jest.fn();
  const coordinator = new SyncCoordinator(
    mockWalletBackendConfig({
      server: mockServer,
      onSyncSession,
      syncStopped: () => syncStopped,
    }),
    {} as DataService,
  );
  return { coordinator, onSyncSession };
};

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

test('Tests that a failed session is reported when the poll rejects as Sync', async () => {
  const { coordinator, onSyncSession } = coordinatorWith(false);
  bridge.pollSyncInfo.mockRejectedValueOnce(
    Object.assign(new Error('server lacks the tree state'), { code: 'Sync' }),
  );
  await coordinator.fetchSyncPoll();
  expect(onSyncSession).toHaveBeenCalledWith(
    expect.objectContaining({
      kind: 'failed',
      error: 'Error: server lacks the tree state',
    }),
  );
});

test('Tests that no session is reported when the poll rejects for another cause', async () => {
  const { coordinator, onSyncSession } = coordinatorWith(false);
  bridge.pollSyncInfo.mockRejectedValueOnce(
    Object.assign(new Error('no client'), {
      code: 'LightclientNotInitialized',
    }),
  );
  await coordinator.fetchSyncPoll();
  expect(onSyncSession).not.toHaveBeenCalled();
});

test('Tests that a sync is launched when no session runs', async () => {
  const { coordinator } = coordinatorWith(false);
  bridge.pollSyncInfo.mockResolvedValueOnce('Sync task has not been launched.');
  bridge.runSyncProcess.mockResolvedValueOnce('launched');
  await coordinator.fetchSyncPoll();
  await jest.runAllTimersAsync();
  expect(bridge.runSyncProcess).toHaveBeenCalledTimes(1);
});

test('Tests that no sync is launched when the sync stopped', async () => {
  const { coordinator } = coordinatorWith(true);
  bridge.pollSyncInfo.mockResolvedValueOnce('Sync task has not been launched.');
  await coordinator.fetchSyncPoll();
  await jest.runAllTimersAsync();
  expect(bridge.runSyncProcess).not.toHaveBeenCalled();
});
