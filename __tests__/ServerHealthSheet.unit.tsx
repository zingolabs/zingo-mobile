import 'react-native';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import { ChainNameEnum, Route, TranslateType } from '@app/AppState';
import { navigateWallet } from '@app/navigation/navigate';
import { INITIAL_SERVER_HEALTH_VIEW } from '@app/services/serverHealthMonitor';
import ServerHealthSheet from '@ui/widgets/ServerHealthSheet';

jest.mock('@app/navigation/navigate', () => ({ navigateWallet: jest.fn() }));
jest.mock('@app/services/serverPicking', () => ({
  defaultServer: jest.fn(),
  healthyCandidate: jest.fn(),
  measureServers: jest.fn().mockResolvedValue([]),
}));

const en = require('../app/translations/en.json');
const translate = (key: string): TranslateType =>
  key.split('.').reduce((o, k) => o?.[k], en) ?? key;

const mount = (syncStopped: boolean) =>
  render(
    <ContextAppLoadedProvider
      value={{
        ...defaultAppContextLoaded,
        translate,
        walletChainName: ChainNameEnum.mainChainName,
        serverHealth: {
          ...INITIAL_SERVER_HEALTH_VIEW,
          level: 'unusable',
          uri: 'https://zec.global:443',
          lastError: 'wallet height is ahead of the chain',
          syncStopped,
        },
      }}
    >
      <ServerHealthSheet />
    </ContextAppLoadedProvider>,
  );

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

test('Tests that the sheet offers a rescan when the sync stopped', () => {
  mount(true);
  expect(screen.getByText(/Sync failed several times/)).toBeTruthy();
  fireEvent.press(screen.getByTestId('server-health.rescan'));
  jest.runAllTimers();
  expect(navigateWallet).toHaveBeenCalledWith({ screen: Route.SyncReport });
});

test('Tests that the sheet offers no rescan when the sync goes on', () => {
  mount(false);
  expect(screen.queryByTestId('server-health.rescan')).toBeNull();
  expect(screen.getByText(/does not move past its block/)).toBeTruthy();
});
