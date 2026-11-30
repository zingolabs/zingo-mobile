jest.mock('@ui/widgets/priceFetcherStore', () => ({
  __esModule: true,
  PRICE_REFRESH_MAX_MS: 75_000,
  PRICE_STALE_MS: 75_000 + 30_000,
  priceFetcherStore: {
    setDeps: jest.fn(),
    attach: jest.fn(() => () => {}),
    subscribe: jest.fn(() => () => {}),
    snapshot: jest.fn(() => ({
      loading: false,
      nextFetchAt: 0,
      nextFetchDelayMs: 0,
      surfaceActive: false,
    })),
    foregroundReturned: jest.fn(),
    fetch: jest.fn(),
  },
  usePriceFetcherStore: jest.fn(() => ({
    loading: false,
    nextFetchAt: 0,
    nextFetchDelayMs: 0,
    surfaceActive: false,
  })),
  usePriceHealth: jest.fn(() => 'live'),
}));

import 'react-native';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Send from '@screens/Send';
import Confirm from '@screens/Confirm';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import { Route, ZecPriceType } from '@app/AppState';
import {
  usePriceFetcherStore,
  usePriceHealth,
} from '@ui/widgets/priceFetcherStore';
import { mockValueTransfers } from '../__mocks__/dataMocks/mockValueTransfers';
import { mockAddresses } from '../__mocks__/dataMocks/mockAddresses';
import { mockTranslate } from '../__mocks__/dataMocks/mockTranslate';
import { mockInfo } from '../__mocks__/dataMocks/mockInfo';
import { mockTotalBalance } from '../__mocks__/dataMocks/mockTotalBalance';
import { mockServer } from '../__mocks__/dataMocks/mockServer';
import mockSendPageState from '../__mocks__/dataMocks/mockSendPageState';
import { HomeTabScreenProps } from '@app/types';
import mockNavigation from '../__mocks__/dataMocks/mockNavigation';

/** Send mounts its sheet once its container is measured; jest never lays out. */
const layoutSend = () => {
  const container = screen.queryByTestId('send.container');
  if (container) {
    fireEvent(container, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } },
    });
  }
};

const storeHook = usePriceFetcherStore as jest.MockedFunction<
  typeof usePriceFetcherStore
>;
const healthHook = usePriceHealth as jest.MockedFunction<typeof usePriceHealth>;

function makeDrawerProps(): HomeTabScreenProps<'Send'> {
  return {
    navigation: mockNavigation,
    route: {
      key: 'Key-1',
      name: Route.Send,
      params: undefined,
    },
  };
}

const sendUi = (zecPrice: ZecPriceType) => {
  const state = { ...defaultAppContextLoaded };
  state.valueTransfers = mockValueTransfers;
  state.addresses = mockAddresses;
  state.translate = mockTranslate;
  state.info = mockInfo;
  state.server = mockServer;
  state.totalBalance = mockTotalBalance;
  state.sendPageState = mockSendPageState;
  state.zecPrice = zecPrice;
  return (
    <ContextAppLoadedProvider value={state}>
      <Send {...makeDrawerProps()} />
    </ContextAppLoadedProvider>
  );
};

beforeEach(() => {
  storeHook.mockReturnValue({
    loading: false,
    nextFetchAt: 0,
    nextFetchDelayMs: 0,
    surfaceActive: false,
    failed: false,
  });
  healthHook.mockImplementation(priceDate =>
    priceDate === 0
      ? 'absent'
      : priceDate !== undefined && Date.now() - priceDate > 10 * 60_000 + 30_000
        ? 'stale'
        : 'live',
  );
});

test('F8: the in-form USD amount dims when the price is stale', () => {
  const view = render(
    sendUi({
      zecPrice: 33.33,
      date: Date.now() - 11 * 60_000,
      currency: 'USD',
      usd: 33.33,
    }),
  );
  layoutSend();

  const { StyleSheet } = require('react-native');
  const line = view.getByTestId('send.zec-derived');
  expect(line).toHaveTextContent(/≈ \$/);
  expect(StyleSheet.flatten(line.props.style).color).toBe('#888888');
});

test('P8: an absent price hides the in-form USD amounts and the ring', () => {
  const view = render(
    sendUi({ zecPrice: 0, date: 0, currency: 'USD', usd: 0 }),
  );
  layoutSend();

  expect(view.getByTestId('send.zec-derived')).not.toHaveTextContent(/\$/);
  expect(view.queryByTestId('pricefetcher.ring')).toBeNull();
});

test('N7: the send-confirmation conversion dims on a stale price too', () => {
  const state = { ...defaultAppContextLoaded };
  state.translate = mockTranslate;
  state.info = mockInfo;
  state.totalBalance = mockTotalBalance;
  state.server = mockServer;
  state.sendPageState = mockSendPageState;
  state.zecPrice = {
    zecPrice: 33.33,
    date: Date.now() - 40 * 60_000,
    currency: 'USD',
    usd: 33.33,
  };
  state.biometrics = false;
  const confirmProps: React.ComponentProps<typeof Confirm> = {
    navigation: mockNavigation,
    route: {
      key: 'Key-1',
      name: Route.Confirm,
      params: {
        calculatedFee: 0.00001,
        proposalPools: { source: ['ironwood'], destination: ['ironwood'] },
        sendAllAmount: false,
        sendPageState: mockSendPageState,
      },
    },
  };
  const view = render(
    <ContextAppLoadedProvider value={state}>
      <Confirm {...confirmProps} />
    </ContextAppLoadedProvider>,
  );
  layoutSend();

  const { StyleSheet } = require('react-native');
  const fiat = view.getByTestId('send.confirm.fiat');
  expect(fiat).toHaveTextContent(/^\$\d/);
  expect(StyleSheet.flatten(fiat.props.style).color).toBe('#888888');
});

test('H3: the USD-entry derived ZEC amount dims on a stale price', () => {
  const view = render(
    sendUi({
      zecPrice: 33.33,
      date: Date.now() - 11 * 60_000,
      currency: 'USD',
      usd: 33.33,
    }),
  );
  layoutSend();

  fireEvent.press(view.getByTestId('send.swap-entry'));
  const { StyleSheet } = require('react-native');
  const derived = view.getByTestId('send.zec-derived');
  expect(derived).toHaveTextContent(/≈ .* ZEC/);
  expect(StyleSheet.flatten(derived.props.style).color).toBe('#888888');
});

test('the amount being typed shows in both currencies with privacy on', () => {
  const ui = sendUi({
    zecPrice: 33.33,
    date: Date.now(),
    currency: 'USD',
    usd: 33.33,
  });
  const view = render(
    <ContextAppLoadedProvider value={{ ...ui.props.value, privacy: true }}>
      {ui.props.children}
    </ContextAppLoadedProvider>,
  );
  layoutSend();

  // A masked amount would read "•••••"; the typed one shows its digits.
  expect(view.getByTestId('send.zec-derived')).toHaveTextContent(/≈ \$\d/);
});

test('Tests that Available reads in the chosen currency when the amount is typed in it', () => {
  const view = render(
    sendUi({ zecPrice: 30, date: Date.now(), currency: 'EUR', usd: 33.33 }),
  );
  layoutSend();

  expect(view.getByTestId('send.max')).toHaveTextContent(/ZEC/);
  fireEvent.press(view.getByTestId('send.swap-entry'));
  expect(view.getByTestId('send.max')).toHaveTextContent(/€\d/);
  expect(view.getByTestId('send.max')).not.toHaveTextContent(/ZEC/);
});
