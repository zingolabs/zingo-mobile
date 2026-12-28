import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getBuildNumber,
  getBundleId,
  getInstallerPackageName,
  getVersion,
} from 'react-native-device-info';
import { get } from 'lodash';
import { NYM_MAX_BODY, nymGet } from '@app/walletBackend/utils/nymRequest';
import {
  AppBuild,
  Release,
  isNewer,
  newestRelease,
  sideloaded,
} from './release';

export const FEED_URL =
  'https://github.com/zingolabs/zingo-mobile/releases.atom';
const CHECK_EVERY_MS = 24 * 60 * 60 * 1000;
const FEED_TIMEOUT_MS = 60_000;

const NOTIFY_KEY = '@zingo/updates_notify_v1';
const DISMISSED_KEY = '@zingo/updates_dismissed_v1';
const LAST_CHECK_KEY = '@zingo/updates_last_check_v1';

/** What one check learned, with `fresh` when it read the feed rather than the copy of the day. */
export type Check = { release?: Release; fresh: boolean; checkedAt: number };

/** This build, with the build number split from its ABI prefix. */
export const appBuild = (): AppBuild => ({
  version: getVersion(),
  build: Number(getBuildNumber()) % 10000,
  beta: getBundleId().endsWith('.Beta'),
});

type State = {
  loaded: boolean;
  eligible: boolean;
  notify: boolean;
  dismissed: string;
  check?: Check;
};

const INITIAL: State = {
  loaded: false,
  eligible: false,
  notify: true,
  dismissed: '',
};
let shared: State = INITIAL;
let asked = false;
let loading: Promise<void> | undefined;
let inFlight: Promise<Check | undefined> | undefined;
const listeners = new Set<(state: State) => void>();

const publish = (next: Partial<State>) => {
  shared = { ...shared, ...next };
  listeners.forEach(listener => listener(shared));
};

const load = async () => {
  const installer =
    Platform.OS === 'android' ? await getInstallerPackageName() : '';
  const [notify, dismissed] = await Promise.all([
    AsyncStorage.getItem(NOTIFY_KEY),
    AsyncStorage.getItem(DISMISSED_KEY),
  ]);
  publish({
    loaded: true,
    eligible: Platform.OS === 'android' && sideloaded(installer),
    notify: notify !== 'false',
    dismissed: dismissed ?? '',
  });
};

const readLastCheck = async (): Promise<Check | undefined> => {
  try {
    const stored: unknown = JSON.parse(
      (await AsyncStorage.getItem(LAST_CHECK_KEY)) ?? '',
    );
    const at: unknown = get(stored, 'at');
    const release: unknown = get(stored, 'release');
    const url: unknown = get(release, 'url');
    const version: unknown = get(release, 'version');
    const build: unknown = get(release, 'build');
    if (typeof at !== 'number') {
      return undefined;
    }
    return typeof url === 'string' &&
      typeof version === 'string' &&
      typeof build === 'number'
      ? { release: { url, version, build }, fresh: false, checkedAt: at }
      : { fresh: false, checkedAt: at };
  } catch {
    return undefined;
  }
};

const readFeed = async (now: number): Promise<Check | undefined> => {
  const answer = await nymGet(FEED_URL, {
    timeoutMs: FEED_TIMEOUT_MS,
    maxBody: NYM_MAX_BODY,
  });
  if (answer.kind === 'failed' || answer.status !== 200) {
    return undefined;
  }
  const release = newestRelease(answer.body.toString('utf8'), appBuild().beta);
  await AsyncStorage.setItem(
    LAST_CHECK_KEY,
    JSON.stringify({ at: now, release }),
  );
  return { release, fresh: true, checkedAt: now };
};

/** The newest release, read over Nym at most once a day. Undefined when the feed gave no answer. */
export function checkForRelease(): Promise<Check | undefined> {
  asked = true;
  inFlight ??= (async () => {
    try {
      const now = Date.now();
      const cached = await readLastCheck();
      const check =
        cached && now - cached.checkedAt < CHECK_EVERY_MS
          ? cached
          : await readFeed(now);
      if (check) {
        publish({ check });
      }
      return check;
    } finally {
      inFlight = undefined;
    }
  })();
  return inFlight;
}

/** Whether this session already asked, from the timer or from About. */
export const askedThisSession = (): boolean => asked;

/** A check that read the feed now and found nothing newer than this build. */
export const confirmsLatest = (check: Check | undefined): boolean =>
  !!check?.fresh && !!check.release && !isNewer(check.release, appBuild());

/** For tests: forgets what this session learned. */
export const resetNewRelease = () => {
  shared = INITIAL;
  asked = false;
  loading = undefined;
  inFlight = undefined;
};

/** Reads the stored preferences once per session. */
const startLoading = () => {
  loading ??= load().catch(() => publish({ loaded: true }));
};

/** The release to tell the user about, what this session learned, and the notice's preference. */
export function useNewRelease() {
  const [state, setState] = useState<State>(shared);

  useEffect(() => {
    listeners.add(setState);
    setState(shared);
    startLoading();
    return () => {
      listeners.delete(setState);
    };
  }, []);

  const app = appBuild();
  const { release } = state.check ?? {};
  const active = state.loaded && state.eligible && state.notify;
  const shown =
    active &&
    release &&
    isNewer(release, app) &&
    release.url !== state.dismissed
      ? release
      : undefined;
  const known =
    active && release && state.check
      ? {
          release,
          newer: isNewer(release, app),
          checkedAt: state.check.checkedAt,
        }
      : undefined;

  return {
    loaded: state.loaded,
    eligible: state.eligible,
    notify: state.notify,
    shown,
    known,
    setNotify: async (notify: boolean) => {
      publish({ notify });
      await AsyncStorage.setItem(NOTIFY_KEY, String(notify));
    },
    dismiss: async () => {
      if (!release) {
        return;
      }
      publish({ dismissed: release.url });
      await AsyncStorage.setItem(DISMISSED_KEY, release.url);
    },
  };
}
