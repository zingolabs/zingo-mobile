jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import {
  BOOTSTRAP_POLL_MILLIS,
  MixnetCoordinator,
  STEADY_POLL_MILLIS,
} from '@app/walletBackend/modules/MixnetCoordinator';
import { mixnetJournal } from '@app/walletBackend/modules/MixnetJournal';
import {
  MixnetStatusReport,
  transformNetworkStatus,
} from '@app/walletBackend/transforms/mixnetTransform';
import { MixnetTransportView } from '@app/walletBackend/transforms/mixnetView';
import { IndexerReport } from '@app/walletBackend/transforms/indexerLink';
import { networkStatusPayload } from '../__mocks__/dataMocks/mockMixnetStatus';

const READY = transformNetworkStatus(networkStatusPayload('ready'));
const STARTING = transformNetworkStatus(networkStatusPayload('starting'));
const RECONNECTING = transformNetworkStatus(
  networkStatusPayload('reconnecting', { attempt: 2, cause: 'gateway lost' }),
);

function harness(answers: MixnetStatusReport[]) {
  const published: MixnetTransportView[] = [];
  const readStatus = jest.fn(async () =>
    answers.length > 1 ? answers.shift()! : answers[0],
  );
  const reportChange = jest.fn(async () => {});
  const links: IndexerReport[] = [];
  const coordinator = new MixnetCoordinator(
    view => published.push(view),
    link => links.push(link),
    readStatus,
    reportChange,
  );
  return { coordinator, published, links, readStatus, reportChange };
}

beforeEach(() => {
  jest.useFakeTimers();
  mixnetJournal.clear();
});

afterEach(() => {
  jest.useRealTimers();
});

test('Tests that the coordinator publishes the polled status and the indexer link when the session connects', async () => {
  const { coordinator, published, links } = harness([READY]);
  await coordinator.ensureForConnectedSession();
  expect(published.map(view => view.statusKey)).toEqual([
    'mixnet.status.ready',
  ]);
  expect(links).toEqual([{ kind: 'linked', link: 'fast', label: 'Fast' }]);
  coordinator.stop();
});

test('Tests that the poll runs every two seconds when the client is starting', async () => {
  const { coordinator, readStatus } = harness([STARTING]);
  await coordinator.ensureForConnectedSession();
  await jest.advanceTimersByTimeAsync(BOOTSTRAP_POLL_MILLIS * 3);
  expect(readStatus).toHaveBeenCalledTimes(4);
  coordinator.stop();
});

test('Tests that the poll slows to the steady cadence when the client is ready', async () => {
  const { coordinator, readStatus } = harness([STARTING, READY]);
  await coordinator.ensureForConnectedSession();
  await jest.advanceTimersByTimeAsync(BOOTSTRAP_POLL_MILLIS);
  await jest.advanceTimersByTimeAsync(STEADY_POLL_MILLIS - 1);
  expect(readStatus).toHaveBeenCalledTimes(2);
  await jest.advanceTimersByTimeAsync(1);
  expect(readStatus).toHaveBeenCalledTimes(3);
  coordinator.stop();
});

test('Tests that a reconnecting client reads as reconnecting with its attempt when Nym lost its gateway', async () => {
  const { coordinator, published } = harness([RECONNECTING]);
  await coordinator.ensureForConnectedSession();
  expect(published[0]).toMatchObject({
    statusKey: 'mixnet.status.bootstrapping',
    narration: 'attempt 2: gateway lost',
    reconnecting: true,
  });
  expect(mixnetJournal.count('retry')).toBe(1);
  coordinator.stop();
});

test('Tests that the coordinator publishes off and stops polling when the session goes offline', async () => {
  const { coordinator, published, readStatus } = harness([STARTING]);
  await coordinator.ensureForConnectedSession();
  await coordinator.goOffline();
  await jest.advanceTimersByTimeAsync(STEADY_POLL_MILLIS * 2);
  expect(readStatus).toHaveBeenCalledTimes(1);
  expect(published[published.length - 1].statusKey).toBe('mixnet.status.off');
  coordinator.stop();
});

test('Tests that a re-enable reports a network change before it polls again', async () => {
  const { coordinator, readStatus, reportChange } = harness([READY]);
  await coordinator.reenable();
  expect(reportChange).toHaveBeenCalledTimes(1);
  expect(readStatus).toHaveBeenCalledTimes(1);
  expect(reportChange.mock.invocationCallOrder[0]).toBeLessThan(
    readStatus.mock.invocationCallOrder[0],
  );
  coordinator.stop();
});

test('Tests that a re-enable still polls when the wallet refuses the network change', async () => {
  const { coordinator, published, reportChange } = harness([READY]);
  reportChange.mockRejectedValueOnce(new Error('no wallet'));
  await coordinator.reenable();
  expect(published[0].statusKey).toBe('mixnet.status.ready');
  expect(mixnetJournal.count('refused')).toBe(1);
  coordinator.stop();
});

test('Tests that a poll answered after the session went offline is dropped when the answer comes late', async () => {
  let answer: (report: MixnetStatusReport) => void = () => {};
  const published: MixnetTransportView[] = [];
  const coordinator = new MixnetCoordinator(
    view => published.push(view),
    () => {},
    () =>
      new Promise<MixnetStatusReport>(resolve => {
        answer = resolve;
      }),
  );
  const polling = coordinator.ensureForConnectedSession();
  await coordinator.goOffline();
  answer(READY);
  await polling;
  expect(published.map(view => view.statusKey)).toEqual(['mixnet.status.off']);
  coordinator.stop();
});

test('Tests that a stopped coordinator publishes nothing when the backend calls it again', async () => {
  const { coordinator, published, readStatus } = harness([READY]);
  coordinator.stop();
  await coordinator.ensureForConnectedSession();
  await coordinator.goOffline();
  expect(readStatus).not.toHaveBeenCalled();
  expect(published).toHaveLength(0);
});
