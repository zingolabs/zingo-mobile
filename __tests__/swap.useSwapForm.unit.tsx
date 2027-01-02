jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);
jest.mock('@app/walletBackend', () => ({
  deriveRefundAddress: jest.fn(async () => ({
    ok: true,
    value: JSON.stringify({ encoded_address: 't1ephemeral' }),
  })),
}));

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { ChainNameEnum } from '@app/AppState';
import { SwapKitProviderEnum } from '@app/swap/enums/SwapKitProviderEnum';
import { SwapDirectionEnum } from '@app/swap/enums/SwapDirectionEnum';
import type {
  QuoteInput,
  RouteOptionType,
  SwapService,
  TokenEntryType,
} from '@app/swap';
import { useSwapForm } from '@screens/Swap/useSwapForm';

const BTC: TokenEntryType = {
  chain: 'BTC',
  chainId: 'bitcoin',
  ticker: 'BTC',
  identifier: 'BTC.BTC',
  symbol: 'BTC',
  name: 'Bitcoin',
  decimals: 8,
};

const route = (overrides: Partial<RouteOptionType> = {}): RouteOptionType => ({
  routeId: 'route-near',
  provider: SwapKitProviderEnum.Near,
  expectedReceiveAmount: '0.002',
  minReceiveAmount: '0.0019',
  totalFeesInSellAsset: '0.001',
  ...overrides,
});

const BTC_ADDRESS = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';

const service = (routes: RouteOptionType[] = [route()]) => {
  const quote = jest.fn(async (_input: QuoteInput) => ({
    routes,
    unavailable: [],
    rawResponse: {},
  }));
  const listRoutableTokens = jest.fn(async () => [BTC]);
  return {
    swapService: { quote, listRoutableTokens } as unknown as SwapService,
    quote,
  };
};

const render = (swapService: SwapService, spendable = 10) =>
  renderHook(() =>
    useSwapForm({
      swapService,
      spendable,
      zecChain: ChainNameEnum.mainChainName,
      mixnetBlocked: false,
      paused: false,
    }),
  );

const settle = async (ms: number) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
};

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

test('Tests that the form quotes once the amount settles when the catalog has landed', async () => {
  const { swapService, quote } = service();
  const { result } = render(swapService);
  await waitFor(() => expect(result.current.selectedToken).toEqual(BTC));

  act(() => result.current.setAmount('1'));
  expect(result.current.cta).toBe('noAddress');
  await settle(999);
  expect(quote).not.toHaveBeenCalled();
  await settle(1);
  await waitFor(() => expect(result.current.routes).toHaveLength(1));

  expect(quote).toHaveBeenCalledTimes(1);
  expect(quote.mock.calls[0][0]).toMatchObject({
    sellAmountHumanDecimal: '1',
    sellAsset: { swapKitId: 'ZEC.ZEC' },
    receiveAsset: { swapKitId: 'BTC.BTC' },
  });
  expect(result.current.chosenRoute?.routeId).toBe('route-near');
});

test('Tests that the main action is ready when a valid destination address is bound to the quote', async () => {
  const { swapService, quote } = service();
  const { result } = render(swapService);
  await waitFor(() => expect(result.current.selectedToken).toEqual(BTC));

  act(() => {
    result.current.setAmount('1');
    result.current.setActiveAddress(BTC_ADDRESS);
  });
  await waitFor(() => expect(result.current.addressValid).toBe(true));
  await settle(1000);
  await waitFor(() => expect(result.current.cta).toBe('ready'));

  expect(quote.mock.calls[0][0]).toMatchObject({
    destinationAddress: BTC_ADDRESS,
    sourceAddress: 't1ephemeral',
  });
  const taken: { review: ReturnType<typeof result.current.review> } = {
    review: null,
  };
  act(() => {
    taken.review = result.current.review();
  });
  expect(taken.review?.route.routeId).toBe('route-near');
});

test('Tests that a quote with no routes is asked once until an input changes', async () => {
  const { swapService, quote } = service([]);
  const { result } = render(swapService);
  await waitFor(() => expect(result.current.selectedToken).toEqual(BTC));

  act(() => result.current.setAmount('0.0001'));
  await settle(1000);
  await waitFor(() => expect(result.current.cta).toBe('noRoutes'));
  await settle(5000);
  expect(quote).toHaveBeenCalledTimes(1);

  act(() => result.current.setAmount('0.5'));
  await settle(1000);
  await waitFor(() => expect(quote).toHaveBeenCalledTimes(2));
});

test('Tests that flipping the direction drops the routes and quotes the other way round', async () => {
  const { swapService, quote } = service();
  const { result } = render(swapService);
  await waitFor(() => expect(result.current.selectedToken).toEqual(BTC));
  act(() => result.current.setAmount('1'));
  await settle(1000);
  await waitFor(() => expect(result.current.routes).toHaveLength(1));

  act(() => result.current.flip());

  expect(result.current.isOutbound).toBe(false);
  expect(result.current.routes).toBeNull();
  await waitFor(() => expect(result.current.selectedToken).toEqual(BTC));
  await settle(1000);
  await waitFor(() => expect(quote).toHaveBeenCalledTimes(2));
  expect(quote.mock.calls[1][0]).toMatchObject({
    sellAsset: { swapKitId: 'BTC.BTC' },
    receiveAsset: { swapKitId: 'ZEC.ZEC' },
  });
});

test('Tests that an amount over the spendable balance is refused when selling ZEC', async () => {
  const { swapService } = service();
  const { result } = render(swapService, 0.5);
  await waitFor(() => expect(result.current.selectedToken).toEqual(BTC));

  act(() => result.current.setAmount('1'));

  expect(result.current.overBalance).toBe(true);
  expect(result.current.cta).toBe('overBalance');
});

test('Tests that the quote countdown holds while a sheet is open and carries on when it closes', async () => {
  const { swapService, quote } = service();
  const { result, rerender } = renderHook(
    ({ paused }: { paused: boolean }) =>
      useSwapForm({
        swapService,
        spendable: 10,
        zecChain: ChainNameEnum.mainChainName,
        mixnetBlocked: false,
        paused,
      }),
    { initialProps: { paused: false } },
  );
  await waitFor(() => expect(result.current.selectedToken).toEqual(BTC));
  act(() => result.current.setAmount('1'));
  await settle(1000);
  await waitFor(() => expect(result.current.routes).toHaveLength(1));
  expect(quote).toHaveBeenCalledTimes(1);

  rerender({ paused: true });
  await settle(30_000);
  expect(quote).toHaveBeenCalledTimes(1);

  rerender({ paused: false });
  await settle(15_000);
  expect(quote).toHaveBeenCalledTimes(1);
  await settle(7_000);
  await waitFor(() => expect(quote).toHaveBeenCalledTimes(2));
});

const PREFILL = {
  direction: SwapDirectionEnum.Inbound,
  asset: {
    swapKitId: 'BTC.BTC',
    chain: 'BTC',
    symbol: 'BTC',
    ticker: 'BTC',
    chainId: 'bitcoin',
    decimals: 8,
  },
  sellAmountHumanDecimal: '0.03',
  address: BTC_ADDRESS,
  requestedAtMs: 1,
};

test('Tests that a purchase asked about again fills the coin, the amount and the refund address, buying ZEC, and leaves the review to the user', async () => {
  const { swapService } = service();
  const { result } = renderHook(() =>
    useSwapForm({
      swapService,
      spendable: 10,
      zecChain: ChainNameEnum.mainChainName,
      mixnetBlocked: false,
      paused: false,
      prefill: PREFILL,
    }),
  );

  await waitFor(() => expect(result.current.amount).not.toBe(''));
  expect(result.current.isOutbound).toBe(false);
  expect(result.current.selectedToken).toEqual(BTC);
  expect(result.current.amount).toBe('0.03');
  expect(result.current.activeAddress).toBe(BTC_ADDRESS);
});

test('Tests that a sale asked about again fills the coin received, the amount and the destination, selling ZEC, and leaves the review to the user', async () => {
  const { swapService } = service();
  const { result } = renderHook(() =>
    useSwapForm({
      swapService,
      spendable: 10,
      zecChain: ChainNameEnum.mainChainName,
      mixnetBlocked: false,
      paused: false,
      prefill: {
        ...PREFILL,
        direction: SwapDirectionEnum.Outbound,
        sellAmountHumanDecimal: '0.01',
      },
    }),
  );

  await waitFor(() => expect(result.current.amount).not.toBe(''));
  expect(result.current.isOutbound).toBe(true);
  expect(result.current.selectedToken).toEqual(BTC);
  expect(result.current.amount).toBe('0.01');
  expect(result.current.activeAddress).toBe(BTC_ADDRESS);
});

test('Tests that the chosen coin stays when a flip loads the other direction’s catalog', async () => {
  const USDT: TokenEntryType = {
    chain: 'ETH',
    chainId: '1',
    ticker: 'USDT',
    identifier: 'ETH.USDT-0xdAC17F958D2ee523a2206206994597C13D831ec7',
    symbol: 'USDT',
    name: 'Tether',
    decimals: 6,
  };
  const { swapService } = service();
  (
    swapService.listRoutableTokens as jest.MockedFunction<
      SwapService['listRoutableTokens']
    >
  ).mockImplementation(async () => [BTC, USDT]);
  const { result } = render(swapService);
  await waitFor(() => expect(result.current.selectedToken).toEqual(BTC));
  act(() => result.current.setSelectedToken(USDT));

  act(() => result.current.flip());

  await waitFor(() => expect(result.current.isOutbound).toBe(false));
  await waitFor(() =>
    expect(swapService.listRoutableTokens).toHaveBeenCalledTimes(2),
  );
  expect(result.current.selectedToken).toEqual(USDT);
});

test('Tests that a flip sells what the chosen route would have bought when a quote is on screen', async () => {
  const { swapService } = service([route({ expectedReceiveAmount: '800' })]);
  const { result } = render(swapService);
  await waitFor(() => expect(result.current.selectedToken).toEqual(BTC));
  act(() => result.current.setAmount('1'));
  await settle(1000);
  await waitFor(() => expect(result.current.routes).toHaveLength(1));

  act(() => result.current.flip());

  expect(result.current.isOutbound).toBe(false);
  expect(result.current.amount).toBe('800');
  await waitFor(() =>
    expect(result.current.tokensDirection).toBe(SwapDirectionEnum.Inbound),
  );
});

test('Tests that a flip clears the amount when no quote is on screen. The number belonged to the other coin.', async () => {
  const { swapService } = service();
  const { result } = render(swapService);
  await waitFor(() => expect(result.current.selectedToken).toEqual(BTC));
  act(() => result.current.setAmount('1'));

  act(() => result.current.flip());

  expect(result.current.isOutbound).toBe(false);
  expect(result.current.amount).toBe('');
  await waitFor(() =>
    expect(result.current.tokensDirection).toBe(SwapDirectionEnum.Inbound),
  );
});

const ETH: TokenEntryType = {
  chain: 'ETH',
  chainId: '1',
  ticker: 'ETH',
  identifier: 'ETH.ETH',
  symbol: 'ETH',
  name: 'Ethereum',
  decimals: 18,
};

type QuoteReply = Awaited<ReturnType<SwapService['quote']>>;

/** A service whose quotes answer only when the test says so, in any order. */
const heldService = () => {
  const replies: Array<(reply: QuoteReply) => void> = [];
  const quote = jest.fn(
    (_input: QuoteInput) =>
      new Promise<QuoteReply>(resolve => {
        replies.push(resolve);
      }),
  );
  const listRoutableTokens = jest.fn(async () => [BTC, ETH]);
  return {
    swapService: { quote, listRoutableTokens } as unknown as SwapService,
    quote,
    answer: (index: number, routeId: string) =>
      act(async () => {
        replies[index]({
          routes: [route({ routeId })],
          unavailable: [],
          rawResponse: {},
        } as unknown as QuoteReply);
      }),
  };
};

test('Tests that a quote for the previous coin is dropped when the coin changes while it is asked', async () => {
  const { swapService, quote, answer } = heldService();
  const { result } = render(swapService);
  await waitFor(() => expect(result.current.selectedToken).toEqual(BTC));
  act(() => result.current.setAmount('1'));
  await settle(1000);
  await waitFor(() => expect(quote).toHaveBeenCalledTimes(1));

  act(() => result.current.setSelectedToken(ETH));
  await settle(1000);
  await waitFor(() => expect(quote).toHaveBeenCalledTimes(2));
  expect(quote.mock.calls[1][0]).toMatchObject({
    receiveAsset: { swapKitId: 'ETH.ETH' },
  });
  await answer(0, 'route-btc');

  expect(result.current.routes).toBeNull();
  expect(result.current.quoteContext).toBeNull();
  await answer(1, 'route-eth');
  expect(result.current.chosenRoute?.routeId).toBe('route-eth');
  expect(result.current.quoteContext?.quoteInput.receiveAsset.swapKitId).toBe(
    'ETH.ETH',
  );
});

test('Tests that a quote for the previous amount is dropped when the amount changes while it is asked', async () => {
  const { swapService, quote, answer } = heldService();
  const { result } = render(swapService);
  await waitFor(() => expect(result.current.selectedToken).toEqual(BTC));
  act(() => result.current.setAmount('1'));
  await settle(1000);
  await waitFor(() => expect(quote).toHaveBeenCalledTimes(1));

  act(() => result.current.setAmount('2'));
  await settle(1000);
  await waitFor(() => expect(quote).toHaveBeenCalledTimes(2));
  await answer(1, 'route-two');
  await answer(0, 'route-one');

  expect(result.current.chosenRoute?.routeId).toBe('route-two');
  expect(result.current.quoteContext?.quoteInput.sellAmountHumanDecimal).toBe(
    '2',
  );
});

test('Tests that Try again counts the seconds left and quotes again after the five-second wait when the last quote failed', async () => {
  const quote = jest.fn(async (_input: QuoteInput) => {
    throw new Error('no route');
  });
  const swapService = {
    quote,
    listRoutableTokens: jest.fn(async () => [BTC]),
  } as unknown as SwapService;
  const { result } = render(swapService);
  await waitFor(() => expect(result.current.selectedToken).toEqual(BTC));

  act(() => result.current.setAmount('1'));
  await settle(1000);
  await waitFor(() => expect(result.current.quoteError).not.toBe(''));
  expect(quote).toHaveBeenCalledTimes(1);

  act(() => result.current.refreshNow());
  await waitFor(() => expect(quote).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(result.current.quoting).toBe(false));
  expect(result.current.refreshDisabled).toBe(true);
  expect(result.current.retryWaitSeconds).toBe(5);

  await settle(2000);
  expect(result.current.retryWaitSeconds).toBe(3);

  await settle(3000);
  expect(result.current.refreshDisabled).toBe(false);
  expect(result.current.retryWaitSeconds).toBe(0);
  act(() => result.current.refreshNow());
  await waitFor(() => expect(quote).toHaveBeenCalledTimes(3));
});
