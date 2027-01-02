import React, {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { ChainNameEnum, ReceiverEnum, ValueTransferType } from '@app/AppState';
import { createNewUnifiedAddress, readOpenWalletId } from '@app/walletBackend';
import type { RPCUnifiedAddressType } from '@app/walletBackend/types/RPCUnifiedAddressType';
import { resetPinnedAddress } from '@app/hooks/usePinnedAddress';
import { resetIronwoodNoticeHide } from '@app/hooks/useIronwoodNoticeHide';
import { adoptWalletOnFile } from '@app/services/WalletLocalData';
import {
  SwapService,
  SwapStore,
  createSwapService,
  swapRecordToValueTransfer,
} from '@app/swap';
import type { SwapRecordType } from '@app/swap';
import { SWAPKIT_API_KEY } from '@app/swap/swapKitSecrets';
import { payoutNotesFrom } from '@app/swap/payoutNotes';
import { refundNotesFrom } from '@app/swap/refundNotes';
import { awaitsSaleDeposit, sentPaymentsFrom } from '@app/swap/saleDeposits';
import { ContextAppLoaded } from './contextAppLoaded';

/**
 * Provides the `SwapService` of the open wallet and owns the polling
 * lifecycle: non-terminal records from a previous session resume tracking on
 * mount, and the poller stops on unmount so no timer survives a wallet
 * switch. `SwapPoller` stops itself once nothing is left to poll;
 * `SwapService.commitRoute` and `markBroadcasted` re-arm it.
 *
 * The value is `null` off mainnet, a second gate behind the UI hiding its
 * entry points: SwapKit routes none of our providers on testnet or regtest.
 * It is `null` for an Offline wallet too: part of the swap traffic leaves
 * the device directly, not through the wallet's server.
 */
const SwapServiceContext = createContext<SwapService | null>(null);

/** A new unified address with an Orchard receiver alone, where NEAR pays a purchase or a refund. */
async function newShieldedAddress(): Promise<string> {
  const created = await createNewUnifiedAddress(ReceiverEnum.o);
  if (!created.ok) {
    throw new Error(created.error.message);
  }
  const parsed: RPCUnifiedAddressType = JSON.parse(created.value);
  if (!parsed.encoded_address) {
    throw new Error('the wallet named no address');
  }
  return parsed.encoded_address;
}

export type SwapServiceProviderProps = {
  chainName: ChainNameEnum;
  /** The wallet is Offline: the store stays bound, nothing is quoted or polled. */
  offline?: boolean;
  /** Override the bundled API key. Intended for tests. */
  apiKey?: string;
  children: ReactNode;
};

export function SwapServiceProvider({
  chainName,
  offline = false,
  apiKey,
  children,
}: SwapServiceProviderProps) {
  // Two concerns, deliberately decoupled. Binding the store to the wallet
  // needs no server and runs on every chain, so History lists past swaps
  // everywhere. Creating the service, which quotes and polls a mainnet-only
  // provider, is gated on the chain.
  const [service, setService] = useState<SwapService | null>(null);

  useEffect(() => {
    let cancelled = false;
    let created: SwapService | null = null;

    (async () => {
      try {
        const walletId = await readOpenWalletId();
        if (cancelled) {
          return;
        }
        if (!walletId) {
          console.error('SwapServiceProvider: no wallet is open');
          return;
        }
        await adoptWalletOnFile(walletId);
        await SwapStore.bindToWallet(walletId);
        if (cancelled || offline || chainName !== ChainNameEnum.mainChainName) {
          return;
        }
        created = createSwapService({
          apiKey: apiKey ?? SWAPKIT_API_KEY,
          chainName,
          newShieldedAddress,
        });
        setService(created);
        created.startPolling();
      } catch (error) {
        console.error(`SwapServiceProvider: init failed ${error}`);
      }
    })();

    return () => {
      cancelled = true;
      if (created) {
        created.stopPolling();
      }
      setService(null);
      // The binding is module state, so left in place it would keep naming
      // the departing wallet's bucket until the next wallet finishes
      // binding, and a History mounted in that window would list another
      // wallet's swaps.
      SwapStore.unbind().catch(error =>
        console.error(`SwapServiceProvider: unbind failed ${error}`),
      );
      // The pinned Receive address and the hidden Ironwood notice are per
      // wallet too.
      resetPinnedAddress();
      resetIronwoodNoticeHide();
    };
  }, [chainName, offline, apiKey]);

  usePayoutClaims(service);
  useRefundClaims(service);
  useSaleDepositClaims(service);

  return (
    <SwapServiceContext.Provider value={service}>
      {children}
    </SwapServiceContext.Provider>
  );
}

/**
 * Hands every payout the wallet received to the service, which ties it to its
 * purchase. A payout it could not tie yet, because Midgard does not know the
 * swap, goes again with the next change to the wallet's transfers.
 */
function usePayoutClaims(service: SwapService | null): void {
  const { valueTransfers } = useContext(ContextAppLoaded);
  const settled = useRef(new Set<string>());
  const running = useRef(false);

  useEffect(() => {
    if (!service || !valueTransfers || running.current) {
      return;
    }
    const notes = payoutNotesFrom(valueTransfers).filter(
      note => !settled.current.has(note.txid),
    );
    if (notes.length === 0) {
      return;
    }
    running.current = true;
    service
      .claimPayouts(notes)
      .then(txids => txids.forEach(txid => settled.current.add(txid)))
      .catch(error =>
        console.error(`SwapServiceProvider: payout claim failed ${error}`),
      )
      .finally(() => {
        running.current = false;
      });
  }, [service, valueTransfers]);
}

/** Hands every refund the wallet received to the service, which ties it to its sale. */
function useRefundClaims(service: SwapService | null): void {
  const { valueTransfers } = useContext(ContextAppLoaded);
  const settled = useRef(new Set<string>());
  const running = useRef(false);

  useEffect(() => {
    if (!service || !valueTransfers || running.current) {
      return;
    }
    const notes = refundNotesFrom(valueTransfers).filter(
      note => !settled.current.has(note.txid),
    );
    if (notes.length === 0) {
      return;
    }
    running.current = true;
    service
      .claimRefunds(notes)
      .then(txids => txids.forEach(txid => settled.current.add(txid)))
      .catch(error =>
        console.error(`SwapServiceProvider: refund claim failed ${error}`),
      )
      .finally(() => {
        running.current = false;
      });
  }, [service, valueTransfers]);
}

/**
 * Hands the wallet's sends to the service while a sale has no deposit tied
 * to it, so a deposit that left without the send reporting it is found
 * without the user asking to pay again.
 */
function useSaleDepositClaims(service: SwapService | null): void {
  const { valueTransfers } = useContext(ContextAppLoaded);
  const records = useSwapRecords();
  const waiting = records.some(awaitsSaleDeposit);

  useEffect(() => {
    if (!service || !valueTransfers || !waiting) {
      return;
    }
    service
      .claimSaleDeposits(sentPaymentsFrom(valueTransfers))
      .catch(error =>
        console.error(
          `SwapServiceProvider: sale deposit claim failed ${error}`,
        ),
      );
  }, [service, valueTransfers, waiting]);
}

/**
 * `null` off mainnet and while the service is still being built; callers
 * branch on it to hide the swap entry point.
 */
export function useSwapService(): SwapService | null {
  return useContext(SwapServiceContext);
}

/**
 * The swap records of the bound wallet, kept live by the store's own change
 * notifications. Reads the store rather than the service, so History still
 * lists past swaps off mainnet and offline, where the service is `null`.
 */
export function useSwapRecords(): SwapRecordType[] {
  /** Starts from the store's last list, so a screen opened from History has its record on the first frame. */
  const [records, setRecords] = useState<SwapRecordType[]>(() =>
    SwapStore.snapshot(),
  );

  useEffect(() => {
    let cancelled = false;
    // `subscribe` registers without replaying, and History mounts long after
    // the provider bound the store, so the first read is explicit. A
    // notification that lands while it is in flight is newer and wins.
    const unsubscribe = SwapStore.subscribe(setRecords);
    SwapStore.readAll()
      .then(current => {
        if (!cancelled) {
          setRecords(previous => (previous.length === 0 ? current : previous));
        }
      })
      .catch(error =>
        console.error(`useSwapRecords: initial read failed ${error}`),
      );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  return records;
}

/**
 * zingolib's transfers with this wallet's swaps folded in, newest first.
 *
 * Swaps are not deduplicated against the transfer that paid them: the user
 * sees the swap beside the send, so zingolib's transaction stays visible.
 */
export function useValueTransfersWithSwaps(
  valueTransfers: ValueTransferType[],
): ValueTransferType[] {
  const swapRecords = useSwapRecords();

  return useMemo(() => {
    if (swapRecords.length === 0) {
      return valueTransfers;
    }
    return [
      ...valueTransfers,
      ...swapRecords.map(swapRecordToValueTransfer),
    ].sort((a, b) => b.time - a.time);
  }, [valueTransfers, swapRecords]);
}
