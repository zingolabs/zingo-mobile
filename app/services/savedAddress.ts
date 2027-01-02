import { ChainNameEnum, UnifiedAddressClass } from '@app/AppState';
import { WalletEntry } from '@app/walletBackend/utils/walletStore';

/** What a wallet offers the other wallets' recipient picker. */
export type SavedAddressPick =
  { kind: 'none' } | { kind: 'address'; address: string };

/** Another wallet of the open one's network, as the recipient picker lists it. */
export type OtherWallet = {
  id: string;
  name: string;
  address: string;
  viewOnly: boolean;
};

/**
 * The newest unified address that no swap made. Never a transparent-only one:
 * a user who wants that address picks it in that wallet.
 */
export function pickSavedAddress(
  unified: UnifiedAddressClass[],
  swapMade: ReadonlySet<string>,
): SavedAddressPick {
  const newest = unified
    .filter(
      a =>
        a.address.length > 0 &&
        (a.has_orchard || a.has_sapling || !a.has_transparent) &&
        !swapMade.has(a.address),
    )
    .sort((a, b) => b.index - a.index)[0];
  return newest
    ? { kind: 'address', address: newest.address }
    : { kind: 'none' };
}

/** The wallets of the open one's network that saved an address, in the user's order. */
export function otherWalletsOf(
  wallets: WalletEntry[],
  openId: string,
  chain: ChainNameEnum,
): OtherWallet[] {
  return wallets.flatMap(w =>
    w.id !== openId &&
    (w.meta.chain ?? ChainNameEnum.mainChainName) === chain &&
    w.meta.savedAddress
      ? [
          {
            id: w.id,
            name: w.meta.name,
            address: w.meta.savedAddress,
            viewOnly: w.meta.kind === 'ufvk',
          },
        ]
      : [],
  );
}

/** Whether an address is one of the user's other wallets. */
export type OtherWalletMatch =
  { kind: 'none' } | { kind: 'wallet'; wallet: OtherWallet };

/** The user's other wallet of this network whose saved address this is. */
export function otherWalletOf(
  wallets: WalletEntry[],
  openId: string,
  chain: ChainNameEnum,
  address: string,
): OtherWalletMatch {
  const wallet = otherWalletsOf(wallets, openId, chain).find(
    w => w.address === address,
  );
  return wallet ? { kind: 'wallet', wallet } : { kind: 'none' };
}
