import {
  blocksBehind,
  DOWN_RUN,
  INITIAL_SERVER_HEALTH,
  ProbeAnswer,
  ServerHealthState,
  SESSION_RUN,
  SESSION_STOP_MS,
  SESSION_STOP_RUN,
  SLOW_RUN,
  SyncSession,
  UNUSABLE_RUN,
  recordAnswer,
  recordSyncLaunch,
  recordSyncSession,
  upToDate,
} from '@app/services/serverHealth';

const fast: ProbeAnswer = { kind: 'answered', latencyMs: 150, height: 100 };
const slow: ProbeAnswer = { kind: 'answered', latencyMs: 2400, height: 100 };
const failed: ProbeAnswer = { kind: 'failed', error: 'timeout' };

const after = (
  answers: ProbeAnswer[],
  from: ServerHealthState = INITIAL_SERVER_HEALTH,
) => answers.reduce(recordAnswer, from);

test('Tests that the server stays fine when a few answers fail in a row', () => {
  expect(after(Array(DOWN_RUN - 1).fill(failed)).level).toBe('ok');
});

test('Tests that the server is down when four answers fail in a row', () => {
  const state = after(Array(DOWN_RUN).fill(failed));
  expect(state.level).toBe('down');
  expect(state.lastError).toBe('timeout');
});

test('Tests that one answer between failures starts the count again', () => {
  expect(after([failed, failed, failed, fast, failed]).level).toBe('ok');
});

test('Tests that the server is slow when three answers take over two seconds', () => {
  expect(after(Array(SLOW_RUN - 1).fill(slow)).level).toBe('ok');
  expect(after(Array(SLOW_RUN).fill(slow)).level).toBe('slow');
});

test('Tests that a down server stays down until three fast answers come', () => {
  const down = after(Array(DOWN_RUN).fill(failed));
  expect(after([fast, fast], down).level).toBe('down');
  expect(after([fast, fast, fast], down).level).toBe('ok');
});

test('Tests that the server is unusable when it answers and four sync launches fail', () => {
  const answering = after([fast]);
  const launches = Array(UNUSABLE_RUN).fill({ kind: 'failed', error: 'sync' });
  const state = launches.reduce(recordSyncLaunch, answering);
  expect(state.level).toBe('unusable');
  expect(recordSyncLaunch(state, { kind: 'launched' }).level).toBe('ok');
});

test('Tests that failed sync launches do not make it unusable when the server does not answer', () => {
  const launches = Array(UNUSABLE_RUN).fill({ kind: 'failed', error: 'sync' });
  const state = launches.reduce(recordSyncLaunch, INITIAL_SERVER_HEALTH);
  expect(state.level).toBe('ok');
  expect(after(Array(DOWN_RUN).fill(failed), state).level).toBe('down');
});

test('Tests that the server keeps its level when it answers and four sync launches fault', () => {
  const answering = after([fast]);
  const launches = Array(UNUSABLE_RUN).fill({
    kind: 'faulted',
    error: 'panic',
  });
  const state = launches.reduce(recordSyncLaunch, answering);
  expect(state.level).toBe('ok');
  expect(state.syncFailures).toBe(0);
});

test('Tests that a faulted sync launch keeps the count of failed launches', () => {
  const failing = recordSyncLaunch(after([fast]), {
    kind: 'failed',
    error: 'sync',
  });
  const state = recordSyncLaunch(failing, { kind: 'faulted', error: 'panic' });
  expect(state.syncFailures).toBe(1);
});

test('Tests that a height counts as up to date within five blocks of the tip, and always when the tip is unknown', () => {
  expect(upToDate(995, 1000)).toBe(true);
  expect(upToDate(994, 1000)).toBe(false);
  expect(upToDate(1, 0)).toBe(true);
});

test('Tests that a server more than five blocks behind the tip counts its gap, and an unknown height counts none', () => {
  expect(blocksBehind(990, 1000)).toBe(10);
  expect(blocksBehind(995, 1000)).toBe(0);
  expect(blocksBehind(0, 1000)).toBe(0);
});

const failedAt = (at: number): SyncSession => ({
  kind: 'failed',
  error: 'wallet height is ahead of the chain',
  at,
});

const sessions = (
  events: SyncSession[],
  from: ServerHealthState = after([fast]),
) => events.reduce(recordSyncSession, from);

/** Six failed sessions, the last one SESSION_STOP_MS after the first. */
const stopping = Array.from({ length: SESSION_STOP_RUN }, (_, i) =>
  failedAt((i * SESSION_STOP_MS) / (SESSION_STOP_RUN - 1)),
);

test('Tests that the server is unusable when two sync sessions fail in a row while it answers', () => {
  expect(sessions([failedAt(0)]).level).toBe('ok');
  const state = sessions(Array(SESSION_RUN).fill(failedAt(0)));
  expect(state.level).toBe('unusable');
  expect(state.lastError).toBe('wallet height is ahead of the chain');
});

test('Tests that the next launch keeps the server unusable when the sessions fail', () => {
  const state = recordSyncLaunch(
    sessions(Array(SESSION_RUN).fill(failedAt(0))),
    { kind: 'launched' },
  );
  expect(state.level).toBe('unusable');
});

test('Tests that the count of failed sessions starts again when the wallet scans a block', () => {
  const state = sessions([
    { kind: 'scanned', blocks: 10 },
    failedAt(0),
    failedAt(1),
    { kind: 'scanned', blocks: 11 },
  ]);
  expect(state.sessionFailures).toBe(0);
  expect(state.level).toBe('ok');
});

test('Tests that the count of failed sessions holds when the scanned blocks are the same', () => {
  const state = sessions([
    { kind: 'scanned', blocks: 10 },
    failedAt(0),
    failedAt(1),
    { kind: 'scanned', blocks: 10 },
  ]);
  expect(state.level).toBe('unusable');
});

test('Tests that the sync stops when six sessions fail in a row over two minutes', () => {
  expect(sessions(stopping.slice(0, -1)).syncStopped).toBe(false);
  expect(sessions(stopping).syncStopped).toBe(true);
});

test('Tests that the sync goes on when six sessions fail within two minutes', () => {
  expect(sessions(Array(SESSION_STOP_RUN).fill(failedAt(0))).syncStopped).toBe(
    false,
  );
});

test('Tests that the sync goes on when the sessions fail on a server that gives no answer', () => {
  expect(sessions(stopping, after([failed])).syncStopped).toBe(false);
});

test('Tests that a stopped sync holds when a session ends well, and a rescan starts it again', () => {
  const stopped = sessions(stopping);
  const ended = recordSyncSession(stopped, { kind: 'completed' });
  expect(ended.syncStopped).toBe(true);
  expect(ended.level).toBe('unusable');
  const restarted = recordSyncSession(stopped, { kind: 'restarted' });
  expect(restarted.syncStopped).toBe(false);
  expect(restarted.level).toBe('ok');
});
