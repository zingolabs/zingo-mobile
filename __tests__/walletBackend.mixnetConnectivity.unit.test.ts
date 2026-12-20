import { ServerType } from '@app/AppState';
import {
  mockOfflineServer as OFFLINE,
  mockServer as ONLINE,
} from '../__mocks__/dataMocks/mockServer';
import { mockWalletBackendConfig } from '../__mocks__/dataMocks/mockWalletBackendConfig';
import { networkStatusPayload } from '../__mocks__/dataMocks/mockMixnetStatus';
import { MixnetTransportView } from '@app/walletBackend/transforms/mixnetView';
import WalletBackend from '@app/walletBackend/WalletBackend';

jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

jest.mock('@app/walletBackend/modules/SyncCoordinator', () => ({
  SyncCoordinator: class {
    async configure(): Promise<void> {}
    async clearTimers(): Promise<void> {}
  },
}));

import RPCModule from '@app/RPCModule';

const mockedBridge = RPCModule as unknown as Record<string, jest.Mock>;

function harness(server: ServerType, mixnetSupported: boolean = true) {
  const published: MixnetTransportView[] = [];
  const config = mockWalletBackendConfig({
    onMixnetViewChanged: (view: MixnetTransportView) => published.push(view),
    mixnetSupported,
    server,
  });
  return { backend: new WalletBackend(config), published };
}

function lastKey(published: MixnetTransportView[]): string {
  return published[published.length - 1].statusKey;
}

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockedBridge.networkStatusInfo.mockResolvedValue(
    networkStatusPayload('ready'),
  );
  mockedBridge.osReportedChange.mockResolvedValue(undefined);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('the mixnet follows the session connectivity', () => {
  it('Tests that an Offline session reads off when it launches Offline', async () => {
    const { backend, published } = harness(OFFLINE);
    await backend.configure();
    await flushPromises();
    expect(mockedBridge.networkStatusInfo).not.toHaveBeenCalled();
    expect(lastKey(published)).toBe('mixnet.status.off');
    backend.stopMixnetPolling();
  });

  it('Tests that one poll starts when a connected session configures twice', async () => {
    const { backend, published } = harness(ONLINE);
    await backend.configure();
    await flushPromises();
    await backend.configure();
    await flushPromises();
    expect(mockedBridge.networkStatusInfo).toHaveBeenCalledTimes(1);
    expect(lastKey(published)).toBe('mixnet.status.ready');
    backend.stopMixnetPolling();
  });

  it('Tests that the status reads off when the session goes Offline', async () => {
    const { backend, published } = harness(ONLINE);
    await backend.configure();
    await flushPromises();
    backend.setServer(OFFLINE);
    await backend.configure();
    await flushPromises();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(mockedBridge.networkStatusInfo).toHaveBeenCalledTimes(1);
    expect(lastKey(published)).toBe('mixnet.status.off');
    backend.stopMixnetPolling();
  });

  it('Tests that the poll starts when the session goes back Online', async () => {
    const { backend, published } = harness(OFFLINE);
    await backend.configure();
    backend.setServer(ONLINE);
    await backend.configure();
    await flushPromises();
    expect(lastKey(published)).toBe('mixnet.status.ready');
    backend.stopMixnetPolling();
  });

  it('Tests that a re-enable rests at off when the session is Offline', async () => {
    const { backend, published } = harness(OFFLINE);
    await backend.configure();
    await backend.reenableMixnet();
    await flushPromises();
    expect(mockedBridge.osReportedChange).not.toHaveBeenCalled();
    expect(lastKey(published)).toBe('mixnet.status.off');
    backend.stopMixnetPolling();
  });

  it('Tests that a reopened wallet is polled again when the session is Online', async () => {
    const { backend } = harness(ONLINE);
    await backend.configure();
    await flushPromises();
    backend.walletReopened();
    await flushPromises();
    expect(mockedBridge.networkStatusInfo).toHaveBeenCalledTimes(2);
    backend.stopMixnetPolling();
  });

  it('Tests that a reopened wallet stays unpolled when the session is Offline', async () => {
    const { backend } = harness(OFFLINE);
    await backend.configure();
    backend.walletReopened();
    await flushPromises();
    expect(mockedBridge.networkStatusInfo).not.toHaveBeenCalled();
    backend.stopMixnetPolling();
  });

  it('Tests that nothing is published when the platform has no mixnet', async () => {
    const { backend, published } = harness(OFFLINE, false);
    await backend.configure();
    await flushPromises();
    expect(published).toHaveLength(0);
    backend.stopMixnetPolling();
  });
});

describe('the device network', () => {
  it('Tests that the status reads off when the device network goes', async () => {
    const { backend, published } = harness(ONLINE);
    await backend.configure();
    await flushPromises();
    await backend.networkChanged(false);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(mockedBridge.networkStatusInfo).toHaveBeenCalledTimes(1);
    expect(lastKey(published)).toBe('mixnet.status.off');
    backend.stopMixnetPolling();
  });

  it('Tests that a configure or a re-enable keeps off when the device has no network', async () => {
    const { backend, published } = harness(ONLINE);
    await backend.networkChanged(false);
    await backend.configure();
    await backend.reenableMixnet();
    await flushPromises();
    expect(mockedBridge.networkStatusInfo).not.toHaveBeenCalled();
    expect(lastKey(published)).toBe('mixnet.status.off');
    backend.stopMixnetPolling();
  });

  it('Tests that the wallet hears of the change and is polled when the network comes back', async () => {
    const { backend, published } = harness(ONLINE);
    await backend.networkChanged(false);
    await backend.configure();
    await backend.networkChanged(true);
    await flushPromises();
    expect(mockedBridge.osReportedChange).toHaveBeenCalledTimes(1);
    expect(lastKey(published)).toBe('mixnet.status.ready');
    backend.stopMixnetPolling();
  });

  it('Tests that an Offline session stays off when the network comes back', async () => {
    const { backend, published } = harness(OFFLINE);
    await backend.configure();
    await backend.networkChanged(false);
    await backend.networkChanged(true);
    await flushPromises();
    expect(mockedBridge.osReportedChange).not.toHaveBeenCalled();
    expect(lastKey(published)).toBe('mixnet.status.off');
    backend.stopMixnetPolling();
  });
});
