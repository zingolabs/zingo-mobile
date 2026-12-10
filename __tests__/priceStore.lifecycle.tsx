jest.mock('@app/walletBackend', () => ({
  __esModule: true,
  getZecPrice: jest.fn(),
}));

import 'react-native';
import type { AppStateStatus } from 'react-native';
import React from 'react';
import { render, renderHook, waitFor } from '@testing-library/react-native';
import PriceFetcher, { PriceTrafficDriver } from '@ui/widgets/PriceFetcher';
import {
  PRICE_REFRESH_MAX_MS,
  priceFetcherStore,
  usePriceFetcherStore,
} from '@ui/widgets/priceFetcherStore';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import { SelectServerEnum } from '@app/AppState';
import { mockInfo } from '../__mocks__/dataMocks/mockInfo';
import { getZecPrice, ZecPriceOutcome } from '@app/walletBackend';
import {
  mockZecQuote,
  mockZecRefusal,
} from '../__mocks__/dataMocks/mockZecPriceOutcome';
import { MixnetTransportView } from '@app/walletBackend/transforms/mixnetView';

const price = getZecPrice as jest.MockedFunction<typeof getZecPrice>;

const READY_VIEW: MixnetTransportView = {
  kind: 'transport',
  statusKey: 'mixnet.status.ready',
  socks5Addr: '127.0.0.1:1080',
  narration: null,
  sendBlocked: false,
  recovery: 'none',
  reconnecting: false,
};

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

const fetcherUi = (ctx: Ctx, setZecPrice: (p: number, d: number) => void) => (
  <ContextAppLoadedProvider value={{ ...ctx, setZecPrice }}>
    <PriceTrafficDriver />
    <PriceFetcher />
  </ContextAppLoadedProvider>
);

const foregroundReturned = () => priceFetcherStore.foregroundReturned();

const seedDeps = (setZecPrice: (p: number, d: number) => void) => {
  priceFetcherStore.setDeps({
    setZecPrice,
    currency: 'USD',
    mixnetStatusKey: 'mixnet.status.unknown',
    priceFetchable: true,
  });
};

const appStateHandlers: Array<(next: AppStateStatus) => void> = [];
const removeSpies: jest.Mock[] = [];

beforeAll(() => {
  const RN: typeof import('react-native') = require('react-native');
  jest
    .spyOn(RN.AppState, 'addEventListener')
    .mockImplementation((event, handler) => {
      if (event === 'change') {
        appStateHandlers.push(handler);
      }
      const remove = jest.fn();
      removeSpies.push(remove);
      return { remove };
    });
});

const fireAppState = (next: AppStateStatus) => {
  [...appStateHandlers].forEach(h => h(next));
};

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

beforeEach(() => {
  price.mockReset();
  priceFetcherStore.resetForTests();
});

afterEach(() => {
  jest.useRealTimers();
});

test('a cold start with no price fetches once the surface mounts', async () => {
  price.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();

  render(fetcherUi(makeCtx(), setZecPrice));

  await waitFor(
    () => expect(setZecPrice).toHaveBeenCalledWith(42, expect.any(Number), 42),
    {
      timeout: 1500,
    },
  );
});

test('observing the store snapshot never starts price traffic', async () => {
  jest.useFakeTimers();
  price.mockResolvedValue(mockZecQuote);
  seedDeps(jest.fn());

  renderHook(() => usePriceFetcherStore());
  await jest.advanceTimersByTimeAsync(61_000);

  expect(price).not.toHaveBeenCalled();
});

test('an ios interruption neither refetches nor disturbs the surface', async () => {
  price.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();
  seedDeps(setZecPrice);

  render(fetcherUi(makeCtx(), setZecPrice));
  await waitFor(() => expect(price).toHaveBeenCalledTimes(1));

  fireAppState('inactive');
  fireAppState('active');
  await flush();
  expect(price).toHaveBeenCalledTimes(1);
});

test('the AppState subscription dies with the last mounted fetcher', async () => {
  price.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();
  seedDeps(setZecPrice);

  const view = render(fetcherUi(makeCtx(), setZecPrice));
  await waitFor(() => expect(price).toHaveBeenCalled());

  view.unmount();
  expect(removeSpies[removeSpies.length - 1]).toHaveBeenCalled();
});

test('a throwing fetch neither pins loading nor kills the timer', async () => {
  jest.useFakeTimers();
  price
    .mockRejectedValueOnce(new Error('ffi never settled'))
    .mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();
  seedDeps(setZecPrice);

  render(fetcherUi(makeCtx(), setZecPrice));
  await jest.advanceTimersByTimeAsync(0);

  await jest.advanceTimersByTimeAsync(PRICE_REFRESH_MAX_MS + 1_000);
  expect(setZecPrice).toHaveBeenCalledWith(42, expect.any(Number), 42);
});

test('a remounted surface with no price fetches instead of waiting a tick', async () => {
  jest.useFakeTimers();
  price.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();
  seedDeps(setZecPrice);

  const view = render(fetcherUi(makeCtx(), setZecPrice));
  await jest.advanceTimersByTimeAsync(0);
  expect(price).toHaveBeenCalledTimes(1);
  view.unmount();

  await jest.advanceTimersByTimeAsync(6_000);
  seedDeps(setZecPrice);
  render(fetcherUi(makeCtx(), setZecPrice));
  await jest.advanceTimersByTimeAsync(0);
  expect(price).toHaveBeenCalledTimes(2);
});

test('a hung fetch releases the surface and recovers once it settles', async () => {
  jest.useFakeTimers();
  let settleLate: (v: ZecPriceOutcome) => void = () => {};
  price
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          settleLate = resolve;
        }),
    )
    .mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();
  seedDeps(setZecPrice);

  render(fetcherUi(makeCtx(), setZecPrice));
  await jest.advanceTimersByTimeAsync(61_000);
  expect(priceFetcherStore.snapshot().loading).toBe(false);

  settleLate(mockZecRefusal('late'));
  await jest.advanceTimersByTimeAsync(0);
  await jest.advanceTimersByTimeAsync(PRICE_REFRESH_MAX_MS + 1_000);
  expect(setZecPrice).toHaveBeenCalledWith(42, expect.any(Number), 42);
});

test('a return landing inside a flight still produces the return fetch', async () => {
  let land: (v: ZecPriceOutcome) => void = () => {};
  price
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          land = resolve;
        }),
    )
    .mockResolvedValue(mockZecRefusal('refused'));
  const setZecPrice = jest.fn();
  seedDeps(setZecPrice);

  render(fetcherUi(makeCtx(), setZecPrice));
  await waitFor(() => expect(price).toHaveBeenCalledTimes(1));

  fireAppState('background');
  fireAppState('active');
  foregroundReturned();
  land(mockZecRefusal('refused'));
  await flush();
  await flush();

  expect(price.mock.calls.length).toBeGreaterThanOrEqual(3);
});

test('a detach mid-flight stops the retry and the write', async () => {
  let land: (v: ZecPriceOutcome) => void = () => {};
  price
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          land = resolve;
        }),
    )
    .mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();
  seedDeps(setZecPrice);

  const view = render(fetcherUi(makeCtx(), setZecPrice));
  await waitFor(() => expect(price).toHaveBeenCalledTimes(1));

  view.unmount();
  land(mockZecQuote);
  await flush();

  expect(price).toHaveBeenCalledTimes(1);
  expect(setZecPrice).not.toHaveBeenCalled();
});

test('rapid app hops inside the cooldown do not multiply fetches', async () => {
  price.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();
  seedDeps(setZecPrice);

  render(fetcherUi(makeCtx(), setZecPrice));
  await waitFor(() => expect(price).toHaveBeenCalledTimes(1));

  fireAppState('background');
  fireAppState('active');
  foregroundReturned();
  fireAppState('background');
  fireAppState('active');
  foregroundReturned();
  await flush();

  expect(price).toHaveBeenCalledTimes(1);
});

test('Tests that the price stays unasked when the wallet opens with the app still marked in the background, until the opened wallet releases it', async () => {
  const RN: typeof import('react-native') = require('react-native');
  const before = RN.AppState.currentState;
  RN.AppState.currentState = 'background';
  price.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();
  seedDeps(setZecPrice);

  render(fetcherUi(makeCtx(), setZecPrice));
  RN.AppState.currentState = 'active';
  fireAppState('active');
  await flush();
  expect(price).not.toHaveBeenCalled();

  foregroundReturned();
  await waitFor(() => expect(price).toHaveBeenCalledTimes(1));
  RN.AppState.currentState = before;
});
