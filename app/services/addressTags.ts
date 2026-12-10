import {
  AddressBookFileClass,
  ChainNameEnum,
  GlobalConst,
} from '@app/AppState';
import {
  AddressTags,
  updateWalletMeta,
  walletsOnDevice,
} from '@app/walletBackend';

/** The tags of the wallet `walletId`, none when the wallet list cannot be read. */
export async function readAddressTags(walletId: string): Promise<AddressTags> {
  const listed = await walletsOnDevice();
  return listed.ok
    ? (listed.value.wallets.find(w => w.id === walletId)?.meta.addressTags ??
        {})
    : {};
}

/** Replaces the tags of the wallet `walletId` and resolves the tags written. */
export async function writeAddressTags(
  walletId: string,
  tags: AddressTags,
): Promise<AddressTags> {
  const written = await updateWalletMeta(walletId, { addressTags: tags });
  if (!written.ok) {
    throw new Error(written.error.message);
  }
  return written.value.addressTags ?? {};
}

/** The tags as entries of the address book the screens read, marked own. */
export const tagEntries = (
  tags: AddressTags,
  chain: ChainNameEnum,
): AddressBookFileClass[] =>
  Object.entries(tags).map(([address, { label, color }]) => ({
    label,
    address,
    color,
    own: true,
    chain,
    swapChain: GlobalConst.zecSwapChain,
  }));

/**
 * Splits the entries an older version saved as own out of the shared book:
 * those of the open wallet become its tags, the others stay hidden in the
 * book until their wallet opens.
 */
export async function claimOwnEntries(
  book: AddressBookFileClass[],
  tags: AddressTags,
  isWalletAddress: (address: string) => Promise<boolean>,
): Promise<{ book: AddressBookFileClass[]; tags: AddressTags }> {
  const own = book.filter(entry => entry.own && !!entry.address);
  const mine = await Promise.all(own.map(e => isWalletAddress(e.address)));
  const claimed = own.filter((_, i) => mine[i]);
  if (claimed.length === 0) {
    return { book, tags };
  }
  return {
    book: book.filter(entry => !claimed.includes(entry)),
    tags: {
      ...Object.fromEntries(
        claimed.map(e => [e.address, { label: e.label, color: e.color }]),
      ),
      ...tags,
    },
  };
}

/** The book the screens read: the shared contacts, then the open wallet's tags. */
export const bookWithTags = (
  contacts: AddressBookFileClass[],
  tags: AddressTags,
  chain: ChainNameEnum,
): AddressBookFileClass[] => [...contacts, ...tagEntries(tags, chain)];

/** The name of an address: its tag and its contact joined by " / " when it has both. */
export const addressName = (
  book: AddressBookFileClass[],
  address: string,
): string =>
  [
    book.find(entry => entry.own && entry.address === address),
    book.find(entry => !entry.own && entry.address === address),
  ]
    .map(entry => entry?.label ?? '')
    .filter(label => label.length > 0)
    .join(' / ');
