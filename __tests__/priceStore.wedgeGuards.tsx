jest.mock('@app/walletBackend', () => ({
  __esModule: true,
  getZecPrice: jest.fn(),
}));

import 'react-native';
import type { AppStateStatus } from 'react-native';
import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import PriceFetcher, { PriceTrafficDriver } from '@ui/widgets/PriceFetcher';
import {
  PRICE_REFRESH_MAX_MS,
  priceFetcherStore,
} from '@ui/widgets/priceFetcherStore';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import { ChainNameEnum, SelectServerEnum, offlineServer } from '@app/AppState';
import { getZecPrice, ZecPriceOutcome } from '@app/walletBackend';
import {
  mockZecQuote,
  mockZecRefusal,
} from '../__mocks__/dataMocks/mockZecPriceOutcome';
import { MixnetTransportView } from '@app/walletBackend/transforms/mixnetView';
import { mockInfo } from '../__mocks__/dataMocks/mockInfo';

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
const DIED_VIEW: MixnetTransportView = {
  kind: 'transport',
  statusKey: 'mixnet.status.died',
  socks5Addr: null,
  narration: null,
  sendBlocked: true,
  recovery: 'reenable',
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

const surfaceUi = (ctx: Ctx, setZecPrice: (p: number, d: number) => void) => (
  <ContextAppLoadedProvider value={{ ...ctx, setZecPrice }}>
    <PriceTrafficDriver />
    <PriceFetcher />
  </ContextAppLoadedProvider>
);

const driverOnlyUi = (
  ctx: Ctx,
  setZecPrice: (p: number, d: number) => void,
) => (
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

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

beforeEach(() => {
  price.mockReset();
  priceFetcherStore.resetForTests();
});

afterEach(() => {
  jest.useRealTimers();
});

test('a tick fired into a refusing window never wedges the cadence', async () => {
  jest.useFakeTimers();
  price.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();
  const freshDate = Date.now();

  const ctx = makeCtx({
    mixnetView: READY_VIEW,
    zecPrice: { zecPrice: 42, date: freshDate, currency: 'USD', usd: 42 },
  });
  const view = render(surfaceUi(ctx, setZecPrice));
  await jest.advanceTimersByTimeAsync(0);
  expect(price).toHaveBeenCalledTimes(1);

  view.rerender(
    surfaceUi(
      makeCtx({
        mixnetView: DIED_VIEW,
        zecPrice: { zecPrice: 42, date: freshDate, currency: 'USD', usd: 42 },
      }),
      setZecPrice,
    ),
  );
  await jest.advanceTimersByTimeAsync(PRICE_REFRESH_MAX_MS + 1_000);
  expect(price).toHaveBeenCalledTimes(1);

  view.rerender(
    surfaceUi(
      makeCtx({
        mixnetView: READY_VIEW,
        zecPrice: { zecPrice: 42, date: freshDate, currency: 'USD', usd: 42 },
      }),
      setZecPrice,
    ),
  );
  await jest.advanceTimersByTimeAsync(0);
  expect(price.mock.calls.length).toBeGreaterThan(1);
});

test('a wedged native call retires after its TTL and a fresh one runs', async () => {
  jest.useFakeTimers();
  price
    .mockImplementationOnce(() => new Promise(() => {}))
    .mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();

  render(surfaceUi(makeCtx(), setZecPrice));
  await jest.advanceTimersByTimeAsync(4 * (30_000 + PRICE_REFRESH_MAX_MS));

  expect(price.mock.calls.length).toBeGreaterThan(1);
  expect(setZecPrice).toHaveBeenCalledWith(42, expect.any(Number), 42);
});

test('the bare active event arms no cadence behind the gate', async () => {
  jest.useFakeTimers();
  price.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();

  render(surfaceUi(makeCtx(), setZecPrice));
  await jest.advanceTimersByTimeAsync(0);
  expect(price).toHaveBeenCalledTimes(1);

  fireAppState('background');
  fireAppState('active');
  await jest.advanceTimersByTimeAsync(61_000);
  expect(price).toHaveBeenCalledTimes(1);

  priceFetcherStore.foregroundReturned();
  await jest.advanceTimersByTimeAsync(0);
  expect(price).toHaveBeenCalledTimes(2);
});

test('no market, no traffic: offline and non-mainnet fetch nothing', async () => {
  jest.useFakeTimers();
  price.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();

  const offline = render(
    driverOnlyUi(
      makeCtx({ server: offlineServer(ChainNameEnum.noneChainName) }),
      setZecPrice,
    ),
  );
  await jest.advanceTimersByTimeAsync(61_000);
  expect(price).not.toHaveBeenCalled();
  offline.unmount();

  render(
    driverOnlyUi(
      makeCtx({
        info: { ...mockInfo, chainName: ChainNameEnum.testChainName },
      }),
      setZecPrice,
    ),
  );
  await jest.advanceTimersByTimeAsync(61_000);
  expect(price).not.toHaveBeenCalled();
});

test('repeated returns during a failure window are rate-bound', async () => {
  price.mockResolvedValue(mockZecRefusal('refused'));
  const setZecPrice = jest.fn();

  render(surfaceUi(makeCtx(), setZecPrice));
  await waitFor(() => expect(price).toHaveBeenCalledTimes(2));

  fireAppState('background');
  fireAppState('active');
  priceFetcherStore.foregroundReturned();
  await waitFor(() => expect(price).toHaveBeenCalledTimes(4));

  fireAppState('background');
  fireAppState('active');
  priceFetcherStore.foregroundReturned();
  await flush();
  await flush();
  expect(price).toHaveBeenCalledTimes(4);
});

test('a mid-flight transport loss leaves no wedge for the recovery', async () => {
  jest.useFakeTimers();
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

  const view = render(surfaceUi(makeCtx(), setZecPrice));
  await jest.advanceTimersByTimeAsync(0);
  expect(price).toHaveBeenCalledTimes(1);

  view.rerender(surfaceUi(makeCtx({ mixnetView: DIED_VIEW }), setZecPrice));
  land(mockZecRefusal('refused'));
  await jest.advanceTimersByTimeAsync(60_000);

  view.rerender(surfaceUi(makeCtx({ mixnetView: READY_VIEW }), setZecPrice));
  await jest.advanceTimersByTimeAsync(61_000);
  expect(setZecPrice).toHaveBeenCalledWith(42, expect.any(Number), 42);
});
