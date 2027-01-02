jest.mock('@app/RPCModule', () => ({ __esModule: true, default: {} }));

let mockRecord: unknown;
let mockService: unknown;

jest.mock('@screens/Swap/useSwapRecord', () => ({
  useSwapRecord: () => mockRecord,
}));
jest.mock('@app/context', () => ({
  ...jest.requireActual('@app/context'),
  useSwapRecords: () => [],
  useSwapService: () => mockService,
}));

import 'react-native';
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import { ChainNameEnum } from '@app/AppState';
import { offlineServer, remoteServer } from '@app/AppState/types/ServerType';
import { BroadcastStatusEnum } from '@app/swap/enums/BroadcastStatusEnum';
import { SwapDirectionEnum } from '@app/swap/enums/SwapDirectionEnum';
import { SwapKitProviderEnum } from '@app/swap/enums/SwapKitProviderEnum';
import { SwapStatusEnum } from '@app/swap/enums/SwapStatusEnum';
import type { SwapRecordType } from '@app/swap/types/SwapRecordType';
import SwapDeposit from '@screens/SwapDeposit/SwapDeposit';
import SwapDetail from '@screens/SwapDetail/SwapDetail';

const BTC = {
  swapKitId: 'BTC.BTC',
  chain: 'BTC',
  symbol: 'BTC',
  ticker: 'BTC',
  chainId: 'bitcoin',
  decimals: 8,
};
const ZEC = {
  swapKitId: 'ZEC.ZEC',
  chain: 'ZEC',
  symbol: 'ZEC',
  ticker: 'ZEC',
  chainId: 'zcash',
  decimals: 8,
};
const NOW = 1_700_000_000_000;

const sale = (over: Partial<SwapRecordType>) =>
  ({
    recordId: 'rec-1',
    depositAddress: 'vault',
    sourceAddress: '',
    destinationAddress: 'bc1qhthtge6p4c00f9fhwjzeyl4p4untk4usxehn9m',
    provider: SwapKitProviderEnum.MayachainStreaming,
    direction: SwapDirectionEnum.Outbound,
    routeId: 'route-1',
    sellAsset: ZEC,
    receiveAsset: BTC,
    sellAmountHumanDecimal: '0.017',
    expectedReceiveAmount: '0.00028602',
    minReceiveAmount: '0.00028',
    status: SwapStatusEnum.PendingDeposit,
    fiatValueBasis: { sellUsdUnitPrice: 0, receiveUsdUnitPrice: 0 },
    createdAtMs: NOW,
    updatedAtMs: NOW,
    quoteExpiresAtMs: NOW + 10 * 60_000,
    ...over,
  }) as unknown as SwapRecordType;

const main = ChainNameEnum.mainChainName;
const navigation = {
  canGoBack: () => false,
  navigate: jest.fn(),
  replace: jest.fn(),
};

const mount = (
  Screen: typeof SwapDeposit | typeof SwapDetail,
  record: SwapRecordType,
  online: boolean,
) => {
  mockRecord = record;
  mockService = online
    ? { backfillFinishedRecord: jest.fn(async () => undefined) }
    : undefined;
  const Shown = Screen as React.ComponentType<Record<string, unknown>>;
  render(
    <ContextAppLoadedProvider
      value={{
        ...defaultAppContextLoaded,
        translate: (k: string) => k,
        server: online
          ? remoteServer('https://zec.global:443', main)
          : offlineServer(main),
      }}
    >
      <Shown
        navigation={navigation}
        route={{ params: { recordId: record.recordId } }}
      />
    </ContextAppLoadedProvider>,
  );
};

beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('Tests that an unsent sale can be sent again and deleted when the wallet can swap', () => {
  mount(SwapDeposit, sale({}), true);
  expect(screen.getByTestId('swap.deposit.retry')).toBeEnabled();
  expect(screen.getByTestId('swap.deposit.remove')).toBeTruthy();
  expect(screen.queryByTestId('swap.deposit.offline')).toBeNull();
});

test('Tests that Send again is disabled, with the cause, when the wallet is offline', () => {
  mount(SwapDeposit, sale({}), false);
  expect(screen.getByTestId('swap.deposit.retry')).toBeDisabled();
  expect(screen.getByTestId('swap.deposit.offline')).toBeTruthy();
});

test('Tests that Get new quote is absent from an unsent sale past its quote when the wallet is offline', () => {
  mount(SwapDeposit, sale({ quoteExpiresAtMs: NOW - 1 }), false);
  expect(screen.queryByTestId('swap.deposit.new-quote')).toBeNull();
});

test('Tests that Delete is absent from a sale whose deshield went out', () => {
  mount(
    SwapDeposit,
    sale({
      broadcast: {
        status: BroadcastStatusEnum.PendingBroadcast,
        allTxIds: ['deshield-txid'],
      },
    }),
    true,
  );
  expect(screen.queryByTestId('swap.deposit.remove')).toBeNull();
  expect(screen.getByTestId('swap.deposit.retry')).toBeTruthy();
});

test.each([
  [true, 1],
  [false, 0],
])(
  'Tests that Get new quote shows on an expired swap only when the wallet can swap (%s)',
  (online, count) => {
    mount(SwapDetail, sale({ status: SwapStatusEnum.Expired }), online);
    expect(screen.queryAllByTestId('swap.detail.new-quote')).toHaveLength(
      count,
    );
  },
);
