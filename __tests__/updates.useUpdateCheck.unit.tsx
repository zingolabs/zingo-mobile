jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import {
  getBuildNumber,
  getInstallerPackageName,
  getVersion,
} from 'react-native-device-info';
import RPCModule from '@app/RPCModule';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import { MixnetView } from '@app/walletBackend/transforms/mixnetView';
import { resetNewRelease, useNewRelease } from '@app/updates/newRelease';
import { useUpdateCheck } from '@screens/History/useUpdateCheck';

const { nymHttpGet } = RPCModule as unknown as Record<string, jest.Mock>;
const platform = () => require('react-native').Platform;
let priorOS = '';

const feed = (tag: string) =>
  JSON.stringify({
    status: 200,
    body: Buffer.from(
      `<link href="https://github.com/zingolabs/zingo-mobile/releases/tag/${tag}"/>`,
    ).toString('base64'),
  });

const ready: MixnetView = {
  kind: 'transport',
  statusKey: 'mixnet.status.ready',
  narration: '',
  sendBlocked: false,
  recovery: 'none',
  reconnecting: false,
};

const render = (mixnetView: MixnetView, addLastSnackbar: jest.Mock) =>
  renderHook(
    () => {
      useUpdateCheck(() => 30_000);
      return useNewRelease();
    },
    {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <ContextAppLoadedProvider
          value={{
            ...defaultAppContextLoaded,
            mixnetView,
            addLastSnackbar,
            translate: (key: string) => key,
          }}
        >
          {children}
        </ContextAppLoadedProvider>
      ),
    },
  );

beforeEach(() => {
  jest.useFakeTimers();
  resetNewRelease();
  nymHttpGet.mockReset();
  priorOS = platform().OS;
  platform().OS = 'android';
  (getVersion as jest.Mock).mockReturnValue('3.1.1');
  (getBuildNumber as jest.Mock).mockReturnValue('326');
  (getInstallerPackageName as jest.Mock).mockResolvedValue('unknown');
  (AsyncStorage.getItem as jest.Mock).mockResolvedValue(undefined);
  (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined);
});

afterEach(() => {
  platform().OS = priorOS;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('Tests that the check waits for its delay after Nym is ready and says the app is up to date when nothing newer exists', async () => {
  nymHttpGet.mockResolvedValue(feed('zingo-3.1.1-326'));
  const snackbar = jest.fn();
  const { result } = render(ready, snackbar);
  await waitFor(() => expect(result.current.loaded).toBe(true));

  await act(async () => {
    jest.advanceTimersByTime(29_999);
  });
  expect(nymHttpGet).not.toHaveBeenCalled();

  await act(async () => {
    jest.advanceTimersByTime(1);
  });
  await waitFor(() =>
    expect(snackbar).toHaveBeenCalledWith('updates.up-to-date', 'long'),
  );
  expect(nymHttpGet).toHaveBeenCalledTimes(1);
});

test('Tests that nothing is asked when Nym is not ready. The question never goes over clearnet.', async () => {
  const snackbar = jest.fn();
  const { result } = render(
    { ...ready, statusKey: 'mixnet.status.bootstrapping' },
    snackbar,
  );
  await waitFor(() => expect(result.current.loaded).toBe(true));

  await act(async () => {
    jest.advanceTimersByTime(200_000);
  });

  expect(nymHttpGet).not.toHaveBeenCalled();
});
