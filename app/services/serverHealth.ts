/**
 * The open wallet's server health, folded from direct latest-block answers
 * sync launches and sync sessions. It only states a level, and the user decides what to do.
 */
export type ServerHealthLevel = 'ok' | 'slow' | 'down' | 'unusable';

/** An answer slower than this counts as slow. */
export const SLOW_ANSWER_MS = 2_000;
/** Slow answers in a row that make the server slow. */
export const SLOW_RUN = 3;
/** Failed answers in a row that make the server down. */
export const DOWN_RUN = 4;
/** Failed sync launches in a row, while the server answers, that make it unusable. */
export const UNUSABLE_RUN = 4;
/** Failed sync sessions in a row, while the server answers, that make it unusable. */
export const SESSION_RUN = 2;
/** Failed sync sessions in a row that stop the relaunch, once they span SESSION_STOP_MS. */
export const SESSION_STOP_RUN = 6;
export const SESSION_STOP_MS = 2 * 60_000;
/** Fast answers in a row that make it fine again. */
export const OK_RUN = 3;

export type ServerHealthState = {
  readonly level: ServerHealthLevel;
  readonly failures: number;
  readonly slow: number;
  readonly fast: number;
  readonly syncFailures: number;
  /** Sync sessions that failed in a row with no block scanned between them. */
  readonly sessionFailures: number;
  /** When the first session of that run failed, 0 when none did. */
  readonly sessionFailedAt: number;
  /** The blocks the wallet has scanned, and how many it had at the last failure. */
  readonly scanned: number;
  readonly scannedAtFailure: number;
  /** The sessions kept failing and no new one is launched. */
  readonly syncStopped: boolean;
  /** The last error the server or the sync gave, '' when none. */
  readonly lastError: string;
  /** The last answer's round trip, null when it failed or none came. */
  readonly lastLatencyMs: number | null;
  /** The highest block an answer of this server gave, 0 when none did. */
  readonly height: number;
};

export const INITIAL_SERVER_HEALTH: ServerHealthState = {
  level: 'ok',
  failures: 0,
  slow: 0,
  fast: 0,
  syncFailures: 0,
  sessionFailures: 0,
  sessionFailedAt: 0,
  scanned: 0,
  scannedAtFailure: 0,
  syncStopped: false,
  lastError: '',
  lastLatencyMs: null,
  height: 0,
};

export type ProbeAnswer =
  | { kind: 'answered'; latencyMs: number; height: number }
  | { kind: 'failed'; error: string };

/** A sync launch the server failed is `failed`, and one the wallet failed is `faulted`. */
export type SyncLaunch =
  | { kind: 'launched' }
  | { kind: 'failed'; error: string }
  | { kind: 'faulted'; error: string };

/** A sync session as the wallet reports it: failed, blocks scanned, ended well, or started over by a rescan. */
export type SyncSession =
  | { kind: 'failed'; error: string; at: number }
  | { kind: 'scanned'; blocks: number }
  | { kind: 'completed' }
  | { kind: 'restarted' };

const answers = (state: ServerHealthState): boolean =>
  state.failures === 0 && state.lastLatencyMs !== null;

/** The wallet fails to sync from a server that answers. */
const syncFails = (state: ServerHealthState): boolean =>
  state.syncFailures >= UNUSABLE_RUN ||
  state.sessionFailures >= SESSION_RUN ||
  state.syncStopped;

/** A level changes only on a full run, and between runs the last one holds. */
const leveled = (state: ServerHealthState): ServerHealthState => {
  const level: ServerHealthLevel =
    state.failures >= DOWN_RUN
      ? 'down'
      : answers(state) && syncFails(state)
        ? 'unusable'
        : state.slow >= SLOW_RUN
          ? 'slow'
          : state.fast >= OK_RUN && !syncFails(state)
            ? 'ok'
            : state.level;
  return { ...state, level };
};

/** Levels a state whose sync trouble may have ended. */
const relieved = (state: ServerHealthState): ServerHealthState =>
  leveled({
    ...state,
    level: state.level === 'unusable' && !syncFails(state) ? 'ok' : state.level,
  });

export function recordAnswer(
  state: ServerHealthState,
  answer: ProbeAnswer,
): ServerHealthState {
  if (answer.kind === 'failed') {
    return leveled({
      ...state,
      failures: state.failures + 1,
      slow: 0,
      fast: 0,
      lastError: answer.error,
      lastLatencyMs: null,
    });
  }
  const slow = answer.latencyMs > SLOW_ANSWER_MS;
  return leveled({
    ...state,
    failures: 0,
    slow: slow ? state.slow + 1 : 0,
    fast: slow ? 0 : state.fast + 1,
    lastLatencyMs: answer.latencyMs,
    height: Math.max(state.height, answer.height),
  });
}

export function recordSyncLaunch(
  state: ServerHealthState,
  launch: SyncLaunch,
): ServerHealthState {
  if (launch.kind === 'launched') {
    return relieved({ ...state, syncFailures: 0 });
  }
  if (launch.kind === 'faulted') {
    return { ...state, lastError: launch.error };
  }
  return leveled({
    ...state,
    syncFailures: state.syncFailures + 1,
    lastError: launch.error,
  });
}

export function recordSyncSession(
  state: ServerHealthState,
  session: SyncSession,
): ServerHealthState {
  const ended = { ...state, sessionFailures: 0, sessionFailedAt: 0 };
  switch (session.kind) {
    case 'failed': {
      const sessionFailures = state.sessionFailures + 1;
      const sessionFailedAt =
        state.sessionFailures === 0 ? session.at : state.sessionFailedAt;
      return leveled({
        ...state,
        sessionFailures,
        sessionFailedAt,
        scannedAtFailure: state.scanned,
        lastError: session.error,
        syncStopped:
          state.syncStopped ||
          (answers(state) &&
            sessionFailures >= SESSION_STOP_RUN &&
            session.at - sessionFailedAt >= SESSION_STOP_MS),
      });
    }
    case 'scanned':
      return state.sessionFailures > 0 &&
        session.blocks > state.scannedAtFailure
        ? relieved({ ...ended, scanned: session.blocks })
        : { ...state, scanned: session.blocks };
    case 'completed':
      return relieved(ended);
    case 'restarted':
      return relieved({ ...ended, syncStopped: false });
  }
}

/** Nothing is wrong and nothing is pending: the monitor can stop asking. */
export const isSettled = (state: ServerHealthState): boolean =>
  state.level === 'ok' &&
  state.failures === 0 &&
  state.slow === 0 &&
  state.syncFailures === 0 &&
  state.sessionFailures === 0 &&
  !state.syncStopped;

/** A server further behind the tip than this is not up to date. */
export const MAX_BEHIND_BLOCKS = 5;

/** Whether `height` is within reach of the tip `tip`, always true while the tip is unknown. */
export const upToDate = (height: number, tip: number): boolean =>
  tip === 0 || height >= tip - MAX_BEHIND_BLOCKS;

/** How many blocks `height` trails the tip `tip` by, 0 while it is up to date or nothing is known. */
export const blocksBehind = (height: number, tip: number): number =>
  height > 0 && !upToDate(height, tip) ? tip - height : 0;
