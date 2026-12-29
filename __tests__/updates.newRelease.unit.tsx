jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import {
  getBuildNumber,
  getInstallerPackageName,
  getVersion,
} from 'react-native-device-info';
import RPCModule from '@app/RPCModule';
import {
  FEED_URL,
  checkForRelease,
  confirmsLatest,
  resetNewRelease,
  useNewRelease,
} from '@app/updates/newRelease';

const { nymHttpGet } = RPCModule as unknown as Record<string, jest.Mock>;
const stored: Map<string, string> = new Map();
const DAY = 24 * 60 * 60 * 1000;
const platform = () => require('react-native').Platform;
let priorOS = '';
const NEXT =
  'https://github.com/zingolabs/zingo-mobile/releases/tag/zingo-3.1.2-327';

const feed = (tag: string) =>
  JSON.stringify({
    status: 200,
    body: Buffer.from(
      `<link href="https://github.com/zingolabs/zingo-mobile/releases/tag/${tag}"/>`,
    ).toString('base64'),
  });

beforeEach(() => {
  resetNewRelease();
  stored.clear();
  nymHttpGet.mockReset();
  priorOS = platform().OS;
  platform().OS = 'android';
  (getVersion as jest.Mock).mockReturnValue('3.1.1');
  (getBuildNumber as jest.Mock).mockReturnValue('30326');
  (getInstallerPackageName as jest.Mock).mockResolvedValue(
    'com.google.android.packageinstaller',
  );
  (AsyncStorage.getItem as jest.Mock).mockImplementation(async (key: string) =>
    stored.get(key),
  );
  (AsyncStorage.setItem as jest.Mock).mockImplementation(
    async (key: string, value: string) => {
      stored.set(key, value);
    },
  );
});

afterEach(() => {
  platform().OS = priorOS;
  jest.restoreAllMocks();
});

test('Tests that the feed is read over Nym once a day when a check is asked twice', async () => {
  nymHttpGet.mockResolvedValue(feed('zingo-3.1.2-327'));

  const first = await checkForRelease();
  const second = await checkForRelease();

  expect(nymHttpGet).toHaveBeenCalledTimes(1);
  expect(nymHttpGet.mock.calls[0][0]).toBe(FEED_URL);
  expect(first).toMatchObject({ fresh: true, release: { url: NEXT } });
  expect(second).toMatchObject({ fresh: false, release: { url: NEXT } });
});

test('Tests that a failed request stores nothing when the feed does not answer. The next session asks again.', async () => {
  nymHttpGet.mockResolvedValue(
    JSON.stringify({ status: 503, body: Buffer.from('').toString('base64') }),
  );

  expect(await checkForRelease()).toBeUndefined();
  expect(stored.size).toBe(0);
});

test('Tests that the feed is read again when the copy of the day is older than a day', async () => {
  stored.set(
    '@zingo/updates_last_check_v1',
    JSON.stringify({ at: Date.now() - DAY - 1, release: undefined }),
  );
  nymHttpGet.mockResolvedValue(feed('zingo-3.1.2-327'));

  expect(await checkForRelease()).toMatchObject({ fresh: true });
});

test('Tests that up to date is confirmed only when the feed was read now and has nothing newer', async () => {
  nymHttpGet.mockResolvedValue(feed('zingo-3.1.1-326'));
  const check = await checkForRelease();
  expect(confirmsLatest(check)).toBe(true);
  expect(confirmsLatest(check && { ...check, fresh: false })).toBe(false);
});

test('Tests that the notice shows a newer release and hides it when dismissed. Only that release stays hidden.', async () => {
  nymHttpGet.mockResolvedValue(feed('zingo-3.1.2-327'));
  const { result } = renderHook(() => useNewRelease());
  await waitFor(() => expect(result.current.loaded).toBe(true));

  await act(async () => {
    await checkForRelease();
  });
  expect(result.current.shown?.url).toBe(NEXT);

  await act(async () => {
    await result.current.dismiss();
  });
  expect(result.current.shown).toBeUndefined();
  expect(stored.get('@zingo/updates_dismissed_v1')).toBe(NEXT);
});

test('Tests that nothing shows when Play installed the app', async () => {
  (getInstallerPackageName as jest.Mock).mockResolvedValue(
    'com.android.vending',
  );
  nymHttpGet.mockResolvedValue(feed('zingo-3.1.2-327'));
  const { result } = renderHook(() => useNewRelease());
  await waitFor(() => expect(result.current.loaded).toBe(true));

  await act(async () => {
    await checkForRelease();
  });

  expect(result.current.eligible).toBe(false);
  expect(result.current.shown).toBeUndefined();
});

test('Tests that nothing shows when the notice is turned off', async () => {
  stored.set('@zingo/updates_notify_v1', 'false');
  nymHttpGet.mockResolvedValue(feed('zingo-3.1.2-327'));
  const { result } = renderHook(() => useNewRelease());
  await waitFor(() => expect(result.current.loaded).toBe(true));

  await act(async () => {
    await checkForRelease();
  });

  expect(result.current.notify).toBe(false);
  expect(result.current.shown).toBeUndefined();
});
