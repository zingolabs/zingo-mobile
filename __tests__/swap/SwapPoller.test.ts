jest.mock('@app/walletBackend/utils/mixnetFetch', () => ({
  mixnetFetch: jest.fn(),
}));

import { withStoreUpdate } from '../../__mocks__/dataMocks/swap/withStoreUpdate';
import { SwapPoller } from '@app/swap/SwapPoller';
import { BroadcastStatusEnum } from '@app/swap/enums/BroadcastStatusEnum';
import { SwapDirectionEnum } from '@app/swap/enums/SwapDirectionEnum';
import { SwapKitProviderEnum } from '@app/swap/enums/SwapKitProviderEnum';
import { SwapStatusEnum } from '@app/swap/enums/SwapStatusEnum';
import { ProviderRegistry } from '@app/swap/providers/ProviderRegistry';
import type { MidgardClient } from '@app/swap/MidgardClient';
import { FlashnetExecutor } from '@app/swap/providers/FlashnetExecutor';
import { MayaExecutor } from '@app/swap/providers/MayaExecutor';
import { ThorchainExecutor } from '@app/swap/providers/ThorchainExecutor';
import { NearIntentsExecutor } from '@app/swap/providers/NearIntentsExecutor';
import type { SwapKitClient } from '@app/swap/SwapKitClient';
import type { SwapStore } from '@app/swap/SwapStore';
import type { ProviderExecutor } from '@app/swap/providers/ProviderExecutor';
import type { SwapAssetType } from '@app/swap/types/SwapAssetType';
import type { SwapRecordType } from '@app/swap/types/SwapRecordType';
import type { TrackResponseType } from '@app/swap/types/TrackResponseType';

// The poller's clients read `window.electronAPI` at module load; the fakes
// below stand in for every call this suite makes.

const ZEC: SwapAssetType = {
  swapKitId: 'ZEC.ZEC',
  chain: 'ZEC',
  symbol: 'ZEC',
  ticker: 'ZEC',
  chainId: 'zcash',
  decimals: 8,
};

const BTC: SwapAssetType = {
  swapKitId: 'BTC.BTC',
  chain: 'BTC',
  symbol: 'BTC',
  ticker: 'BTC',
  chainId: 'bitcoin',
  decimals: 8,
};

const ETH: SwapAssetType = {
  swapKitId: 'ETH.ETH',
  chain: 'ETH',
  symbol: 'ETH',
  ticker: 'ETH',
  chainId: '1',
  decimals: 18,
};

const makeRecord = (
  overrides: Partial<SwapRecordType> = {},
): SwapRecordType => ({
  recordId: 'rec-1',
  depositAddress: 'maya1vault',
  provider: SwapKitProviderEnum.MayachainStreaming,
  direction: SwapDirectionEnum.Outbound,
  routeId: 'route-1',
  sellAsset: ZEC,
  receiveAsset: BTC,
  sellAmountHumanDecimal: '1.5',
  expectedReceiveAmount: '0.002',
  minReceiveAmount: '0.0019',
  destinationAddress: 'bc1qdestination',
  sourceAddress: 't1ephemeral',
  status: SwapStatusEnum.PendingDeposit,
  providerData: {
    kind: SwapKitProviderEnum.MayachainStreaming,
    vaultAddress: 'maya1vault',
    memo: '=:b:bc1q',
  },
  fiatValueBasis: {
    sellUsdUnitPrice: 30,
    receiveUsdUnitPrice: 60000,
    capturedAt: 0,
  },
  createdAtMs: 1_700_000_000_000,
  updatedAtMs: 1_700_000_000_000,
  ...overrides,
});

const passthroughExecutor = (
  provider: SwapKitProviderEnum,
): ProviderExecutor => ({
  provider,
  extractDepositInstructions: () => {
    throw new Error('not used in this suite');
  },
  applyTrackUpdate: (record: SwapRecordType) => record,
});

type Harness = {
  poller: SwapPoller;
  track: jest.Mock;
  readAll: jest.Mock;
};

const harnessFor = (records: SwapRecordType[]): Harness => {
  const track = jest.fn(async (): Promise<TrackResponseType> => ({
    status: 'PENDING',
  }));
  const readAll = jest.fn(async () => records);
  const store = {
    readAll,
    upsert: jest.fn(async () => undefined),
  } as unknown as typeof SwapStore;
  const poller = new SwapPoller({
    client: { track } as unknown as SwapKitClient,
    registry: new ProviderRegistry([
      passthroughExecutor(SwapKitProviderEnum.MayachainStreaming),
      passthroughExecutor(SwapKitProviderEnum.Near),
    ]),
    store,
    midgardClient: {
      findInboundActionByMemo: jest.fn(async () => null),
    } as unknown as MidgardClient,
    // Zero intervals so every pollable record is due on the first tick and the
    // suite never waits on wall-clock time.
    config: {
      tickIntervalMs: 10_000,
      activePollIntervalMs: 0,
      idlePollIntervalMs: 0,
    },
  });
  return { poller, track, readAll };
};

// A completed inbound Flashnet swap as `/track` reports it when queried by
// deposit address. Its source leg used to come back with an empty hash, which
// is what sent the wallet to Flashnet's own explorer for it; SwapKit fixed that
// on 2026-09-21 and the detour is gone, so this fixture carries what the API
// now answers with. The `spark` leg is Flashnet's internal hop and has no
// chain transaction to name.
const inboundFlashnetTrack: TrackResponseType = {
  status: 'completed',
  trackingStatus: 'completed',
  meta: {
    provider: 'FLASHNET',
    providerOrderId: 'ord_00000000-aaaa-bbbb-cccc-000000000001',
  },
  legs: [
    {
      chainId: 'solana',
      hash: 'SolanaDepositSignature'.padEnd(88, 'x'),
      type: 'native_send',
      status: 'completed',
    },
    {
      chainId: 'spark',
      hash: '0x' + '0'.repeat(64),
      type: 'swap',
      status: 'completed',
    },
    {
      chainId: 'zcash',
      hash: 'ee55'.repeat(16),
      type: 'native_send',
      status: 'completed',
    },
  ],
} as TrackResponseType;

describe('SwapPoller on an inbound Flashnet swap', () => {
  const record = () =>
    makeRecord({
      recordId: 'rec-flashnet-in',
      provider: SwapKitProviderEnum.Flashnet,
      direction: SwapDirectionEnum.Inbound,
      sellAsset: {
        swapKitId: 'SOL.SOL',
        chain: 'SOL',
        symbol: 'SOL',
        ticker: 'SOL',
        chainId: 'solana',
        decimals: 9,
      },
      receiveAsset: ZEC,
      depositAddress: 'SolanaDepositPlaceholder',
      providerData: { kind: SwapKitProviderEnum.Flashnet },
      broadcast: undefined,
      observedDepositTxHash: undefined,
      status: SwapStatusEnum.Processing,
    });

  const pollOnce = async () => {
    const upsert = jest.fn(async (_record: SwapRecordType) => undefined);
    const poller = new SwapPoller({
      client: {
        track: jest.fn(async () => inboundFlashnetTrack),
      } as unknown as SwapKitClient,
      registry: new ProviderRegistry([new FlashnetExecutor()]),
      store: withStoreUpdate({
        readAll: jest.fn(async () => [record()]),
        upsert,
      }) as unknown as typeof SwapStore,
      midgardClient: {
        findInboundActionByMemo: jest.fn(async () => null),
      } as unknown as MidgardClient,
      config: {
        tickIntervalMs: 10_000,
        activePollIntervalMs: 0,
        idlePollIntervalMs: 0,
      },
    });
    await poller.tickOnce();
    poller.stop();
    return upsert.mock.calls.at(-1)?.[0];
  };

  // The deposit the user paid from their other wallet: the one transaction this
  // wallet did not make and cannot find on its own.
  it('takes the deposit hash from the source leg', async () => {
    const stored = await pollOnce();

    expect(stored?.observedDepositTxHash).toBe(
      'SolanaDepositSignature'.padEnd(88, 'x'),
    );
    expect(stored?.destinationTxHash).toBe('ee55'.repeat(16));
  });

  // Flashnet's own hop is not a chain transaction, and an all-zero hash links
  // nowhere.
  it("leaves the provider's internal leg out", async () => {
    const stored = await pollOnce();

    expect(JSON.stringify(stored?.intermediateLegs ?? [])).not.toContain(
      '0000000000',
    );
  });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('SwapPoller auto-stop', () => {
  // The live bug. An outbound Maya swap that was reserved and never paid has
  // no hash, and Maya's /track only answers to a hash — so there is nothing to
  // ask, ever. Counting it as "pollable" kept the interval armed for the life
  // of the process, decrypting the whole store every 20 seconds.
  it('stops rather than spinning on a reserved swap that can never be queried', async () => {
    const { poller, track } = harnessFor([makeRecord()]);
    poller.start();
    await poller.tickOnce();
    expect(track).not.toHaveBeenCalled();
    expect(poller.isRunning()).toBe(false);
  });

  it('stops when every record has already settled', async () => {
    const { poller, track } = harnessFor([
      makeRecord({ status: SwapStatusEnum.Completed }),
      makeRecord({ recordId: 'rec-2', status: SwapStatusEnum.Refunded }),
    ]);
    poller.start();
    await poller.tickOnce();
    expect(track).not.toHaveBeenCalled();
    expect(poller.isRunning()).toBe(false);
  });

  it('stops on a record whose provider has no executor', async () => {
    const { poller } = harnessFor([
      makeRecord({ provider: SwapKitProviderEnum.Chainflip }),
    ]);
    poller.start();
    await poller.tickOnce();
    expect(poller.isRunning()).toBe(false);
  });

  // The distinction the fix turns on: a record that is merely not due yet must
  // keep the interval alive, or the poller would stop the moment it caught up.
  it('keeps running for a record that is pollable but not due yet', async () => {
    const { poller, track } = harnessFor([
      makeRecord({
        status: SwapStatusEnum.Pending,
        broadcast: {
          status: BroadcastStatusEnum.Broadcasted,
          txId: 'a'.repeat(64),
        },
      }),
    ]);
    poller.start();
    await poller.tickOnce();
    expect(track).toHaveBeenCalled();
    expect(poller.isRunning()).toBe(true);
    poller.stop();
  });

  it('keeps running when one record is dead and another is live', async () => {
    const { poller } = harnessFor([
      makeRecord({ recordId: 'dead', status: SwapStatusEnum.Completed }),
      makeRecord({
        recordId: 'live',
        status: SwapStatusEnum.Pending,
        broadcast: {
          status: BroadcastStatusEnum.Broadcasted,
          txId: 'b'.repeat(64),
        },
      }),
    ]);
    poller.start();
    await poller.tickOnce();
    expect(poller.isRunning()).toBe(true);
    poller.stop();
  });

  // NEAR mints a deposit address per quote and tracks on that, so it has
  // something to ask from the moment it is reserved — unlike Maya.
  it('keeps polling a channel-provider swap that has no hash', async () => {
    const { poller, track } = harnessFor([
      makeRecord({
        provider: SwapKitProviderEnum.Near,
        depositAddress: 'near1deposit',
      }),
    ]);
    poller.start();
    await poller.tickOnce();
    expect(track).toHaveBeenCalledWith(
      expect.objectContaining({ depositAddress: 'near1deposit' }),
    );
    expect(poller.isRunning()).toBe(true);
    poller.stop();
  });

  // Attaching a deposit transaction is what rescues the first case above, so
  // the same record has to become pollable once it carries a hash.
  it('polls the once-unqueryable record after a hash reaches it', async () => {
    const { poller, track } = harnessFor([
      makeRecord({
        status: SwapStatusEnum.Pending,
        broadcast: {
          status: BroadcastStatusEnum.Broadcasted,
          txId: 'c'.repeat(64),
        },
      }),
    ]);
    await poller.tickOnce();
    expect(track).toHaveBeenCalledWith(
      expect.objectContaining({ hash: 'c'.repeat(64), chainId: 'zcash' }),
    );
  });
});

describe('SwapPoller on an awaited deposit with a deadline', () => {
  const T0 = 1_700_000_000_000;
  const awaited = (overrides: Partial<SwapRecordType> = {}) =>
    makeRecord({
      recordId: 'rec-await',
      provider: SwapKitProviderEnum.Near,
      direction: SwapDirectionEnum.Inbound,
      sellAsset: BTC,
      receiveAsset: ZEC,
      depositAddress: 'bc1qdeposit',
      providerData: {
        kind: SwapKitProviderEnum.Near,
        depositAddress: 'bc1qdeposit',
      },
      broadcast: undefined,
      status: SwapStatusEnum.AwaitingExternalDeposit,
      createdAtMs: T0,
      updatedAtMs: T0,
      depositDeadlineMs: T0 + 600_000,
      ...overrides,
    });

  const harnessAt = (nowMs: number, records: SwapRecordType[]) => {
    jest.useFakeTimers({ now: nowMs });
    const track = jest.fn(async (): Promise<TrackResponseType> => ({
      status: 'NOT_STARTED',
    }));
    const upsert = jest.fn(async (_record: SwapRecordType) => undefined);
    const poller = new SwapPoller({
      client: { track } as unknown as SwapKitClient,
      registry: new ProviderRegistry([
        passthroughExecutor(SwapKitProviderEnum.MayachainStreaming),
        passthroughExecutor(SwapKitProviderEnum.Near),
      ]),
      store: withStoreUpdate({
        readAll: jest.fn(async () => records),
        upsert,
      }) as unknown as typeof SwapStore,
      midgardClient: {
        findInboundActionByMemo: jest.fn(async () => null),
      } as unknown as MidgardClient,
      config: {
        tickIntervalMs: 10_000,
        activePollIntervalMs: 0,
        idlePollIntervalMs: 0,
      },
    });
    return { poller, track, upsert };
  };

  // The reported case: a deposit that never came kept the swap "in progress"
  // for twelve hours, because only `/track` could end it and it never did.
  it('expires the swap at the deadline with nothing seen, without asking /track', async () => {
    const { poller, track, upsert } = harnessAt(T0 + 600_000, [awaited()]);
    await poller.tickOnce();
    expect(track).not.toHaveBeenCalled();
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        recordId: 'rec-await',
        status: SwapStatusEnum.Expired,
        terminalAtMs: T0 + 600_000,
      }),
    );
  });

  /**
   * A NEAR purchase paid two minutes late on 2026-11-06 was refunded within
   * two minutes, and the app never noticed: the tick that expired the only
   * swap left stopped the poller before the late watch could ask.
   */
  it('Tests that the poller keeps running for the late watch when it expires the only swap', async () => {
    const { poller, upsert } = harnessAt(T0 + 600_000, [awaited()]);
    poller.start();
    await poller.tickOnce();
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ status: SwapStatusEnum.Expired }),
    );
    expect(poller.isRunning()).toBe(true);
    poller.stop();
  });

  it('keeps asking /track while the deadline is ahead', async () => {
    const { poller, track, upsert } = harnessAt(T0 + 599_000, [awaited()]);
    await poller.tickOnce();
    expect(track).toHaveBeenCalledWith(
      expect.objectContaining({ depositAddress: 'bc1qdeposit' }),
    );
    expect(upsert).not.toHaveBeenCalled();
  });

  // A deposit nothing can be asked about still has a deadline to meet, and
  // the tick has to stay alive to meet it.
  it('keeps running for an unqueryable deposit until its deadline', async () => {
    const { poller, track, upsert } = harnessAt(T0 + 1_000, [
      awaited({ provider: SwapKitProviderEnum.Chainflip }),
    ]);
    poller.start();
    await poller.tickOnce();
    expect(track).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
    expect(poller.isRunning()).toBe(true);
    poller.stop();
  });

  it('expires an unqueryable deposit at its deadline', async () => {
    const { poller, upsert } = harnessAt(T0 + 600_000, [
      awaited({ provider: SwapKitProviderEnum.Chainflip }),
    ]);
    poller.start();
    await poller.tickOnce();
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ status: SwapStatusEnum.Expired }),
    );
    expect(poller.isRunning()).toBe(false);
  });

  it('leaves a deposit the provider saw alone past the deadline', async () => {
    const { poller, upsert } = harnessAt(T0 + 900_000, [
      awaited({ observedDepositTxHash: 'ab'.repeat(32) }),
    ]);
    await poller.tickOnce();
    expect(upsert).not.toHaveBeenCalledWith(
      expect.objectContaining({ status: SwapStatusEnum.Expired }),
    );
  });

  // Records made before the deadline was kept read the window from their
  // creation, so the ones already stuck end on the next launch.
  it('expires a record without a deadline 24 hours after creation', async () => {
    const { poller, upsert } = harnessAt(T0 + 24 * 60 * 60 * 1000, [
      awaited({ depositDeadlineMs: undefined }),
    ]);
    await poller.tickOnce();
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ status: SwapStatusEnum.Expired }),
    );
  });
});

describe('SwapPoller on an expired purchase', () => {
  const T0 = 1_700_000_000_000;
  const expiredAt = T0 + 600_000;
  const expired = (overrides: Partial<SwapRecordType> = {}) =>
    makeRecord({
      recordId: 'rec-expired',
      provider: SwapKitProviderEnum.Near,
      direction: SwapDirectionEnum.Inbound,
      sellAsset: BTC,
      receiveAsset: ZEC,
      depositAddress: 'bc1qdeposit',
      providerData: {
        kind: SwapKitProviderEnum.Near,
        depositAddress: 'bc1qdeposit',
      },
      broadcast: undefined,
      status: SwapStatusEnum.Expired,
      createdAtMs: T0,
      updatedAtMs: T0,
      depositDeadlineMs: expiredAt,
      terminalAtMs: expiredAt,
      ...overrides,
    });

  const harnessAt = (
    nowMs: number,
    records: SwapRecordType[],
    answer: TrackResponseType,
  ) => {
    jest.useFakeTimers({ now: nowMs });
    const track = jest.fn(async (): Promise<TrackResponseType> => answer);
    const upsert = jest.fn(async (_record: SwapRecordType) => undefined);
    const poller = new SwapPoller({
      client: { track } as unknown as SwapKitClient,
      registry: new ProviderRegistry([new NearIntentsExecutor()]),
      store: withStoreUpdate({
        readAll: jest.fn(async () => records),
        upsert,
      }) as unknown as typeof SwapStore,
      midgardClient: {
        findInboundActionByMemo: jest.fn(async () => null),
      } as unknown as MidgardClient,
      config: {
        tickIntervalMs: 10_000,
        activePollIntervalMs: 0,
        idlePollIntervalMs: 0,
      },
    });
    return { poller, track, upsert };
  };

  // An unpaid address answers with an open state; that is no payment.
  it('keeps asking within the watch and stays expired on an answer without a payment', async () => {
    const { poller, track, upsert } = harnessAt(
      expiredAt + 60_000,
      [expired()],
      {
        status: 'PENDING',
      },
    );
    await poller.tickOnce();
    expect(track).toHaveBeenCalledWith(
      expect.objectContaining({ depositAddress: 'bc1qdeposit' }),
    );
    expect(upsert).not.toHaveBeenCalled();
  });

  it('turns to refunding on a late payment the provider saw', async () => {
    const { poller, upsert } = harnessAt(expiredAt + 60_000, [expired()], {
      status: 'PENDING',
      trackingStatus: 'inbound',
      legs: [{ chainId: 'bitcoin', hash: 'ab'.repeat(32) }],
    });
    await poller.tickOnce();
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        status: SwapStatusEnum.Pending,
        observedDepositTxHash: 'ab'.repeat(32),
        lateDepositAtMs: expiredAt + 60_000,
      }),
    );
  });

  it('takes the refund verdict straight away', async () => {
    const { poller, upsert } = harnessAt(expiredAt + 60_000, [expired()], {
      status: 'REFUNDED',
    });
    await poller.tickOnce();
    const stored = upsert.mock.calls.at(-1)?.[0];
    expect(stored?.status).toBe(SwapStatusEnum.Refunded);
    expect(stored?.lateDepositAtMs).toBeUndefined();
  });

  it('stops asking once the watch is over', async () => {
    const { poller, track } = harnessAt(
      expiredAt + 24 * 60 * 60 * 1000,
      [expired()],
      { status: 'PENDING' },
    );
    poller.start();
    await poller.tickOnce();
    expect(track).not.toHaveBeenCalled();
    expect(poller.isRunning()).toBe(false);
  });
});

describe.each([
  SwapKitProviderEnum.MayachainStreaming,
  SwapKitProviderEnum.ThorchainStreaming,
])('SwapPoller on a completed %s purchase with no delivery', provider => {
  const T0 = 1_700_000_000_000;
  const hash = 'cd'.repeat(32);
  const delivered = 'ef'.repeat(32);
  const completed = makeRecord({
    recordId: 'rec-no-delivery',
    provider,
    direction: SwapDirectionEnum.Inbound,
    sellAsset: BTC,
    receiveAsset: ZEC,
    depositAddress: 'bc1qvault',
    destinationAddress: 't1wallet',
    providerData: { kind: provider, memo: '=:z:t1wallet' },
    broadcast: undefined,
    observedDepositTxHash: hash,
    status: SwapStatusEnum.Completed,
    createdAtMs: T0,
    updatedAtMs: T0,
    terminalAtMs: T0,
  } as Partial<SwapRecordType>);

  const harness = (nowMs: number, delivery?: object) => {
    jest.useFakeTimers({ now: nowMs });
    const upsert = jest.fn(async (_record: SwapRecordType) => undefined);
    const track = jest.fn(async () => ({
      status: 'completed',
      trackingStatus: 'completed',
      type: 'native_send',
      toAsset: 'BTC.BTC',
      legs: [{ hash, chainId: 'bitcoin', type: 'native_send' }],
    }));
    const find = jest.fn(async () => ({
      sourceTxHash: hash,
      sourceChainPrefix: 'BTC',
      delivery,
    }));
    const registry = new ProviderRegistry([
      new MayaExecutor(),
      new ThorchainExecutor(),
    ]);
    const poller = new SwapPoller({
      client: { track } as unknown as SwapKitClient,
      registry,
      store: withStoreUpdate({
        readAll: jest.fn(async () => [completed]),
        upsert,
      }) as unknown as typeof SwapStore,
      midgardClient: {
        findInboundActionByMemo: find,
      } as unknown as MidgardClient,
      config: {
        tickIntervalMs: 10_000,
        activePollIntervalMs: 0,
        idlePollIntervalMs: 0,
      },
    });
    return { poller, upsert, track, find };
  };

  it('keeps it completed and adds the ZEC transaction Midgard reports', async () => {
    const { poller, upsert, track } = harness(T0 + 60_000, {
      txHash: delivered,
      amount: '0.01477710',
    });

    await poller.tickOnce();

    expect(track).toHaveBeenCalled();
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        status: SwapStatusEnum.Completed,
        destinationTxHash: delivered,
        actualReceiveAmount: '0.01477710',
        observedDepositTxHash: hash,
      }),
    );
  });

  it('keeps tracking it while neither source reports the delivery', async () => {
    const { poller, upsert, track, find } = harness(T0 + 60_000);

    await poller.tickOnce();

    expect(find).toHaveBeenCalled();
    expect(track).toHaveBeenCalled();
    expect(upsert.mock.calls.at(-1)?.[0]?.destinationTxHash).toBeUndefined();
  });

  it('stops asking once the watch is over', async () => {
    const { poller, track, find } = harness(T0 + 25 * 60 * 60 * 1000);

    await poller.tickOnce();

    expect(find).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
  });
});

describe('SwapPoller on a Maya purchase whose deposit Midgard has not seen', () => {
  const T0 = 1_700_000_000_000;
  const IDLE = 90_000;

  const harness = () => {
    jest.useFakeTimers({ now: T0 });
    const record = makeRecord({
      recordId: 'rec-awaiting',
      provider: SwapKitProviderEnum.MayachainStreaming,
      direction: SwapDirectionEnum.Inbound,
      sellAsset: ETH,
      receiveAsset: ZEC,
      depositAddress: '0xvault',
      destinationAddress: 't1wallet',
      providerData: {
        kind: SwapKitProviderEnum.MayachainStreaming,
        memo: '=:z:t1wallet',
      },
      broadcast: undefined,
      status: SwapStatusEnum.AwaitingExternalDeposit,
      depositDeadlineMs: T0 + 12 * 60 * 60 * 1000,
      createdAtMs: T0,
      updatedAtMs: T0,
    } as Partial<SwapRecordType>);
    const track = jest.fn(async () => {
      throw new Error('Deposit channel not found');
    });
    const find = jest.fn(async () => null);
    const poller = new SwapPoller({
      client: { track } as unknown as SwapKitClient,
      registry: new ProviderRegistry([new MayaExecutor()]),
      store: withStoreUpdate({
        readAll: jest.fn(async () => [record]),
        upsert: jest.fn(async () => undefined),
      }) as unknown as typeof SwapStore,
      midgardClient: {
        findInboundActionByMemo: find,
      } as unknown as MidgardClient,
      config: {
        tickIntervalMs: 10_000,
        activePollIntervalMs: IDLE,
        idlePollIntervalMs: IDLE,
      },
    });
    return { poller, track, find };
  };

  it('Tests that /track is not asked when there is no hash to ask it by', async () => {
    const { poller, track, find } = harness();

    await poller.tickOnce();

    expect(find).toHaveBeenCalledTimes(1);
    expect(track).not.toHaveBeenCalled();
  });

  it('Tests that Midgard is asked again one interval later when it found nothing', async () => {
    const { poller, find } = harness();

    for (let probe = 1; probe <= 4; probe++) {
      await poller.tickOnce();
      jest.setSystemTime(T0 + probe * IDLE);
    }

    expect(find).toHaveBeenCalledTimes(4);
  });
});

describe('SwapPoller on a Maya purchase paid to a unified address', () => {
  const T0 = 1_700_000_000_000;
  const ua =
    'u1al9gxy2marwsn6l33ml8gjgjdfj90lxa02eekw8cajnpjhgra5l08v739f9j9w0tfvzzw3tykq4patssk8apgyhply9n5zdu9ek9e7y8djl3gcaww2fvv96vrf3dq6kasxh00q8sgg0a8mw8zszsj3l5629y4h0nxu6vd5ls9ced0gux';

  it('Tests that Midgard is asked under the Sapling receiver when the destination is a unified address', async () => {
    jest.useFakeTimers({ now: T0 + 60_000 });
    const record = makeRecord({
      recordId: 'rec-shielded',
      provider: SwapKitProviderEnum.MayachainStreaming,
      direction: SwapDirectionEnum.Inbound,
      sellAsset: ETH,
      receiveAsset: ZEC,
      depositAddress: '0xvault',
      destinationAddress: ua,
      providerData: {
        kind: SwapKitProviderEnum.MayachainStreaming,
        memo: `=:z:${ua}`,
      },
      broadcast: undefined,
      observedDepositTxHash: 'cd'.repeat(32),
      status: SwapStatusEnum.Completed,
      createdAtMs: T0,
      updatedAtMs: T0,
      terminalAtMs: T0,
    } as Partial<SwapRecordType>);
    const find = jest.fn(async () => null);
    const poller = new SwapPoller({
      client: {
        track: jest.fn(async () => ({ status: 'completed', legs: [] })),
      } as unknown as SwapKitClient,
      registry: new ProviderRegistry([new MayaExecutor()]),
      store: withStoreUpdate({
        readAll: jest.fn(async () => [record]),
        upsert: jest.fn(async () => undefined),
      }) as unknown as typeof SwapStore,
      midgardClient: {
        findInboundActionByMemo: find,
      } as unknown as MidgardClient,
      config: {
        tickIntervalMs: 10_000,
        activePollIntervalMs: 0,
        idlePollIntervalMs: 0,
      },
    });

    await poller.tickOnce();

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        destinationAddress:
          'zs1k6xpp9f62jfqdmg6dwl2u7rsj8k87m97phtzmea5l4hfplpt5y5dn9qe8umplqhvvfmp52eh3n4',
      }),
    );
  });
});

describe('SwapPoller on an expired Maya purchase Midgard finds a payment for', () => {
  const T0 = 1_700_000_000_000;
  const expiredAt = T0 + 600_000;
  const now = expiredAt + 60_000;
  const expired = makeRecord({
    recordId: 'rec-maya-late',
    direction: SwapDirectionEnum.Inbound,
    sellAsset: BTC,
    receiveAsset: ZEC,
    depositAddress: 'bc1qmayavault',
    destinationAddress: 't1wallet',
    broadcast: undefined,
    status: SwapStatusEnum.Expired,
    createdAtMs: T0,
    updatedAtMs: T0,
    depositDeadlineMs: expiredAt,
    terminalAtMs: expiredAt,
  });

  const harness = (track: jest.Mock, delivery?: object) => {
    jest.useFakeTimers({ now });
    const upsert = jest.fn(async (_record: SwapRecordType) => undefined);
    const poller = new SwapPoller({
      client: { track } as unknown as SwapKitClient,
      registry: new ProviderRegistry([new MayaExecutor()]),
      store: withStoreUpdate({
        readAll: jest.fn(async () => [expired]),
        upsert,
      }) as unknown as typeof SwapStore,
      midgardClient: {
        findInboundActionByMemo: jest.fn(async () => ({
          sourceTxHash: 'cd'.repeat(32),
          sourceChainPrefix: 'BTC',
          delivery,
        })),
      } as unknown as MidgardClient,
      config: {
        tickIntervalMs: 10_000,
        activePollIntervalMs: 0,
        idlePollIntervalMs: 0,
      },
    });
    return { poller, upsert };
  };

  it('Tests that it keeps the delivery when Midgard also shows it', async () => {
    const { poller, upsert } = harness(
      jest.fn(async () => {
        throw new Error('offline');
      }),
      { txHash: 'ef'.repeat(32), amount: '0.01477710' },
    );
    await poller.tickOnce();
    const stored = upsert.mock.calls[0][0];
    expect(stored.status).toBe(SwapStatusEnum.Pending);
    expect(stored.destinationTxHash).toBe('ef'.repeat(32));
    expect(stored.lateDepositAtMs).toBeUndefined();
  });

  it('Tests that it reopens as in progress when that tick cannot ask /track', async () => {
    const { poller, upsert } = harness(
      jest.fn(async () => {
        throw new Error('offline');
      }),
    );
    await poller.tickOnce();
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        status: SwapStatusEnum.Pending,
        observedDepositTxHash: 'cd'.repeat(32),
      }),
    );
    expect(upsert.mock.calls[0][0].lateDepositAtMs).toBeUndefined();
  });
});

describe('SwapPoller one walk at a time', () => {
  const pending = (recordId: string, hashChar: string) =>
    makeRecord({
      recordId,
      status: SwapStatusEnum.Pending,
      broadcast: {
        status: BroadcastStatusEnum.Broadcasted,
        txId: hashChar.repeat(64),
      },
    });

  /** A `/track` that answers only when the test says so. */
  const holdTrack = (track: jest.Mock) => {
    const answers: Array<() => void> = [];
    track.mockImplementation(
      () =>
        new Promise<TrackResponseType>(resolve => {
          answers.push(() => resolve({ status: 'PENDING' }));
        }),
    );
    return answers;
  };

  const flush = async () => {
    for (let i = 0; i < 10; i += 1) {
      await Promise.resolve();
    }
  };

  afterEach(() => {
    jest.useRealTimers();
  });

  it('Tests that a tick does not ask /track again when the interval fires while the last walk is slow', async () => {
    jest.useFakeTimers();
    const { poller, track } = harnessFor([pending('rec-1', 'd')]);
    const answers = holdTrack(track);
    poller.start();
    await flush();
    expect(track).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(10_000);
    await flush();
    const manual = poller.tickOnce();
    await flush();
    expect(track).toHaveBeenCalledTimes(1);

    answers[0]();
    await manual;
    poller.stop();
  });

  it('Tests that a walk in flight polls no further record when the poller stops', async () => {
    const { poller, track } = harnessFor([
      pending('rec-1', 'e'),
      pending('rec-2', 'f'),
    ]);
    const answers = holdTrack(track);
    poller.start();
    await flush();
    expect(track).toHaveBeenCalledTimes(1);

    poller.stop();
    answers[0]();
    await flush();
    expect(track).toHaveBeenCalledTimes(1);
  });
});
