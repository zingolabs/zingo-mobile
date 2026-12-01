jest.mock('@app/walletBackend', () => ({
  __esModule: true,
  getZecPrice: jest.fn(),
}));

import 'react-native';
import type { AppStateStatus } from 'react-native';
import React from 'react';
import { render } from '@testing-library/react-native';
import { PriceTrafficDriver } from '@ui/widgets/PriceFetcher';
import {
  PRICE_REFRESH_MAX_MS,
  PRICE_REFRESH_MIN_MS,
  priceFetcherStore,
} from '@ui/widgets/priceFetcherStore';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import { SelectServerEnum } from '@app/AppState';
import { getZecPrice } from '@app/walletBackend';
import { mockZecQuote } from '../__mocks__/dataMocks/mockZecPriceOutcome';
import { mockInfo } from '../__mocks__/dataMocks/mockInfo';
import { MixnetTransportView } from '@app/walletBackend/transforms/mixnetView';

const READY_VIEW: MixnetTransportView = {
  kind: 'transport',
  statusKey: 'mixnet.status.ready',
  socks5Addr: '127.0.0.1:1080',
  narration: null,
  sendBlocked: false,
  recovery: 'none',
  reconnecting: false,
};

const DIED_VIEW: MixnetTransportView = {
  kind: 'transport',
  statusKey: 'mixnet.status.died',
  socks5Addr: null,
  narration: null,
  sendBlocked: true,
  recovery: 'reenable',
  reconnecting: false,
};

const price = getZecPrice as jest.MockedFunction<typeof getZecPrice>;

type Ctx = typeof defaultAppContextLoaded;
const makeCtx = (over?: Partial<Ctx>): Ctx => ({
  ...defaultAppContextLoaded,
  translate: (k: string) => k,
  zecPrice: { zecPrice: 0, date: 0, currency: 'USD', usd: 0 },
  info: mockInfo,
  selectServer: SelectServerEnum.auto,
  mixnetView: READY_VIEW,
  ...over,
});

const driverUi = (ctx: Ctx, setZecPrice: (p: number, d: number) => void) => (
  <ContextAppLoadedProvider value={{ ...ctx, setZecPrice }}>
    <PriceTrafficDriver />
  </ContextAppLoadedProvider>
);

const appStateHandlers: Array<(next: AppStateStatus) => void> = [];

beforeAll(() => {
  const RN: typeof import('react-native') = require('react-native');
  jest
    .spyOn(RN.AppState, 'addEventListener')
    .mockImplementation((event, handler) => {
      if (event === 'change') {
        appStateHandlers.push(handler);
      }
      return { remove: jest.fn() };
    });
});

const fireAppState = (next: AppStateStatus) => {
  [...appStateHandlers].forEach(h => h(next));
};

beforeEach(() => {
  price.mockReset();
  priceFetcherStore.resetForTests();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('a boot fetches at once, price age notwithstanding', async () => {
  jest.useFakeTimers();
  price.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();

  render(
    driverUi(
      makeCtx({
        zecPrice: {
          zecPrice: 42,
          date: Date.now() - 10_000,
          currency: 'USD',
          usd: 42,
        },
      }),
      setZecPrice,
    ),
  );
  await jest.advanceTimersByTimeAsync(0);
  expect(price).toHaveBeenCalledTimes(1);
});

test('the transport turning ready mid-session fetches at once', async () => {
  jest.useFakeTimers();
  price.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();

  const view = render(
    driverUi(makeCtx({ mixnetView: DIED_VIEW }), setZecPrice),
  );
  await jest.advanceTimersByTimeAsync(10_000);
  expect(price).not.toHaveBeenCalled();

  view.rerender(driverUi(makeCtx({ mixnetView: READY_VIEW }), setZecPrice));
  await jest.advanceTimersByTimeAsync(0);
  expect(price).toHaveBeenCalledTimes(1);
});

test('every gate-open return from the background fetches', async () => {
  jest.useFakeTimers();
  price.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();

  render(driverUi(makeCtx(), setZecPrice));
  await jest.advanceTimersByTimeAsync(0);
  expect(price).toHaveBeenCalledTimes(1);

  await jest.advanceTimersByTimeAsync(30_000);
  fireAppState('background');
  fireAppState('active');
  priceFetcherStore.foregroundReturned();
  await jest.advanceTimersByTimeAsync(0);
  expect(price).toHaveBeenCalledTimes(2);
});

test('the next fetch follows the last inside the jitter window', async () => {
  jest.useFakeTimers();
  price.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();

  render(driverUi(makeCtx(), setZecPrice));
  await jest.advanceTimersByTimeAsync(0);
  expect(price).toHaveBeenCalledTimes(1);

  await jest.advanceTimersByTimeAsync(PRICE_REFRESH_MIN_MS - 1_000);
  expect(price).toHaveBeenCalledTimes(1);

  await jest.advanceTimersByTimeAsync(
    PRICE_REFRESH_MAX_MS - PRICE_REFRESH_MIN_MS + 2_000,
  );
  expect(price).toHaveBeenCalledTimes(2);
});

test('every tick draws its own delay from the jitter window', async () => {
  jest.useFakeTimers();
  price.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();

  render(driverUi(makeCtx(), setZecPrice));
  for (let tick = 0; tick < 5; tick++) {
    await jest.advanceTimersByTimeAsync(0);
    const { nextFetchAt, nextFetchDelayMs } = priceFetcherStore.snapshot();
    expect(nextFetchDelayMs).toBeGreaterThanOrEqual(PRICE_REFRESH_MIN_MS);
    expect(nextFetchDelayMs).toBeLessThanOrEqual(PRICE_REFRESH_MAX_MS);
    const before = price.mock.calls.length;
    await jest.advanceTimersByTimeAsync(nextFetchAt - Date.now() - 1_000);
    expect(price.mock.calls.length).toBe(before);
    await jest.advanceTimersByTimeAsync(2_000);
    expect(price.mock.calls.length).toBe(before + 1);
  }
});
