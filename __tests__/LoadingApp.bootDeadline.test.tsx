/**
 * @format
 */

import 'react-native';

import { LoadingAppClass } from '@app/LoadingApp';
import {
  ChainNameEnum,
  LanguageEnum,
  LaunchingModeEnum,
  SelectServerEnum,
} from '@app/AppState';
import { remoteServer } from '@app/AppState/types/ServerType';
import RPCModule from '@app/RPCModule';

jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

jest.mock('@app/services/gateController', () => ({
  ...jest.requireActual('@app/services/gateController'),
  resolveTriggerGate: jest.fn(async () => ({ kind: 'passed' })),
}));

jest.mock('@app/navigation/navigate', () => ({
  ...jest.requireActual('@app/navigation/navigate'),
  currentRoute: jest.fn(() => require('@app/AppState').Route.Boot),
}));

const bridge = RPCModule as unknown as Record<string, jest.Mock>;

const bootApp = () => {
  const app = new LoadingAppClass({
    session: { kind: 'boot', startingApp: true, newWallet: false },
    openWallet: jest.fn(),
    openOnboarding: jest.fn(),
    openBoot: jest.fn(),
    translate: (key: string) => key,
    language: LanguageEnum.en,
    server: remoteServer(
      'https://mainnet.example:443',
      ChainNameEnum.mainChainName,
    ),
    privacy: false,
    backgroundSyncInfo: { batches: 0, message: '', date: 0, dateEnd: 0 },
    firstLaunchingMessage: LaunchingModeEnum.opening,
    biometrics: false,
    selectServer: SelectServerEnum.auto,
  } as never);
  jest.spyOn(app, 'selectServerOnBoot').mockResolvedValue(undefined);
  const showWalletError = jest
    .spyOn(app, 'showWalletError')
    .mockImplementation(() => {});
  return { app, showWalletError };
};

describe('The boot screen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    bridge.walletExists.mockResolvedValue('true');
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('Tests that the open error shows when the wallet has not opened after a minute. The open itself never answers.', async () => {
    jest.useFakeTimers();
    const { app, showWalletError } = bootApp();
    jest
      .spyOn(app, 'openWalletFile')
      .mockReturnValue(new Promise<void>(() => {}));

    app.componentDidMount();
    await jest.advanceTimersByTimeAsync(59 * 1000);
    expect(showWalletError).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1000);

    expect(showWalletError).toHaveBeenCalledWith('loadingapp.boot-overdue');
  });

  test('Tests that the open error shows when a boot step throws before the open', async () => {
    const { app, showWalletError } = bootApp();
    jest
      .spyOn(app, 'selectServerOnBoot')
      .mockRejectedValue(new Error('settings unreadable'));

    await app.componentDidMount();

    expect(showWalletError).toHaveBeenCalledWith('settings unreadable');
  });

  test('Tests that a rejected open lands on the open error when it is retried', async () => {
    const { app } = bootApp();
    jest
      .spyOn(app, 'openWalletFile')
      .mockRejectedValue(new Error('bridge gone'));
    const failed = jest
      .spyOn(app, 'walletLoadFailed')
      .mockResolvedValue(undefined);

    await app.retryOpenWallet();

    expect(failed).toHaveBeenCalledWith('bridge gone');
  });
});
