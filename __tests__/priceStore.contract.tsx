jest.mock('@app/walletBackend', () => ({
  __esModule: true,
  getZecPrice: jest.fn(),
}));

import * as fs from 'fs';
import * as path from 'path';
import 'react-native';
import type { AppStateStatus } from 'react-native';
import React from 'react';
import { render } from '@testing-library/react-native';
import PriceFetcher, { PriceTrafficDriver } from '@ui/widgets/PriceFetcher';
import QuoteRefreshRing from '@ui/primitives/QuoteRefreshRing';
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

beforeEach(() => {
  price.mockReset();
  priceFetcherStore.resetForTests();
});

afterEach(() => {
  jest.useRealTimers();
});

test('a died transport mutes the ring and stops its fill', async () => {
  jest.useFakeTimers();
  price.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();
  const priceDate = Date.now();

  const view = render(
    surfaceUi(
      makeCtx({
        mixnetView: READY_VIEW,
        zecPrice: { zecPrice: 42, date: priceDate, currency: 'USD', usd: 42 },
      }),
      setZecPrice,
    ),
  );
  await jest.advanceTimersByTimeAsync(0);
  const live = view.UNSAFE_getByType(QuoteRefreshRing).props;
  expect(live.durationMs).toBeGreaterThanOrEqual(PRICE_REFRESH_MIN_MS);
  expect(live.durationMs).toBeLessThanOrEqual(PRICE_REFRESH_MAX_MS);

  view.rerender(
    surfaceUi(
      makeCtx({
        mixnetView: {
          kind: 'transport',
          statusKey: 'mixnet.status.died',
          socks5Addr: null,
          narration: null,
          sendBlocked: true,
          recovery: 'reenable',
          reconnecting: false,
        },
        zecPrice: { zecPrice: 42, date: priceDate, currency: 'USD', usd: 42 },
      }),
      setZecPrice,
    ),
  );
  await jest.advanceTimersByTimeAsync(0);
  const muted = view.UNSAFE_getByType(QuoteRefreshRing).props;
  expect(muted.durationMs).toBe(0);
  expect(muted.color).not.toBe(live.color);
});

test('an entry flight with no armed deadline never reads full', async () => {
  jest.useFakeTimers();
  price.mockImplementation(() => new Promise(() => {}));
  const setZecPrice = jest.fn();

  const view = render(
    surfaceUi(
      makeCtx({
        zecPrice: {
          zecPrice: 42,
          date: Date.now() - 60_000,
          currency: 'USD',
          usd: 42,
        },
      }),
      setZecPrice,
    ),
  );
  await jest.advanceTimersByTimeAsync(0);

  const ring = view.UNSAFE_getByType(QuoteRefreshRing);
  expect(ring.props.startProgress).toBeLessThan(1);
});

test('the driver writes deps when an input moves, not per render', async () => {
  jest.useFakeTimers();
  price.mockResolvedValue(mockZecQuote);
  const setDepsSpy = jest.spyOn(priceFetcherStore, 'setDeps');
  const setZecPrice = jest.fn();
  const ctx = makeCtx({ mixnetView: READY_VIEW });

  const view = render(driverOnlyUi(ctx, setZecPrice));
  await jest.advanceTimersByTimeAsync(0);
  const writes = setDepsSpy.mock.calls.length;
  expect(writes).toBeGreaterThan(0);

  view.rerender(driverOnlyUi({ ...ctx }, setZecPrice));
  await jest.advanceTimersByTimeAsync(0);
  expect(setDepsSpy.mock.calls.length).toBe(writes);
  setDepsSpy.mockRestore();
});

test('the snapshot carries exactly its five read fields', () => {
  expect(Object.keys(priceFetcherStore.snapshot()).sort()).toEqual([
    'failed',
    'loading',
    'nextFetchAt',
    'nextFetchDelayMs',
    'surfaceActive',
  ]);
});

test('the snapshot keeps its identity between emits', () => {
  const first = priceFetcherStore.snapshot();
  expect(priceFetcherStore.snapshot()).toBe(first);
});

test('no any-casts in the price suites and no null in the store', () => {
  const suites = [
    'priceStore.cadence.tsx',
    'priceDisplay.ring.tsx',
    'priceStore.lifecycle.tsx',
    'priceStore.trafficGuards.tsx',
    'priceStore.wedgeGuards.tsx',
    'priceStore.optIn.tsx',
    'priceStore.nativeCall.tsx',
    'priceStore.contract.tsx',
    'priceStore.recovery.tsx',
    'Send.priceCta.unit.tsx',
    'PriceFetcher.snapshot.tsx',
  ];
  const anyCast = new RegExp('as' + ' any');
  suites.forEach(suite => {
    const source = fs.readFileSync(path.join(__dirname, suite), 'utf8');
    expect(anyCast.test(source)).toBe(false);
  });
  const store = fs.readFileSync(
    path.join(__dirname, '../ui/widgets/priceFetcherStore.ts'),
    'utf8',
  );
  expect(new RegExp('\\bnul' + 'l\\b').test(store)).toBe(false);
});

test('the ring is display-only', () => {
  const ringSource = fs.readFileSync(
    path.join(__dirname, '../ui/primitives/QuoteRefreshRing.tsx'),
    'utf8',
  );
  expect(new RegExp('Pres' + 'sable').test(ringSource)).toBe(false);
  expect(new RegExp('on' + 'Press').test(ringSource)).toBe(false);

  const view = render(
    <QuoteRefreshRing
      size={22}
      color="#ffffff"
      fetchColor="#00ff00"
      trackColor="#333333"
      durationMs={60_000}
      resetKey={1}
      testID="h10.ring"
    />,
  );
  expect(
    view.getByTestId('h10.ring', { includeHiddenElements: true }).props
      .accessibilityElementsHidden,
  ).toBe(true);
});
