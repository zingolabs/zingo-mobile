import {
  AddressBookFileClass,
  ChainNameEnum,
  GlobalConst,
} from '@app/AppState';
import { resolveZnsName, ZnsResolution } from './resolveZnsName';
import { isSameZnsAlias } from './znsName';

const RECHECK_TIMEOUT_MS = 8000;

/** What the lookup right before a payment found for its recipient. */
export type ZnsCheck =
  /** The payment was reached by no name. */
  | { kind: 'none' }
  /** The name points to `address`, the address the contact holds. */
  | { kind: 'current'; alias: string; address: string }
  /** The owner pointed the name from `previous`, the saved or typed address, to `address`. */
  | {
      kind: 'changed';
      alias: string;
      previous: string;
      address: string;
      typed?: boolean;
    }
  /** The resolver did not answer: the payment goes to the address shown. */
  | { kind: 'unchecked'; alias: string }
  /** Nobody holds the name any more: the payment does not go ahead. */
  | { kind: 'gone'; alias: string }
  /** The name's record carried a signature that did not verify: the payment does not go ahead. */
  | { kind: 'refused'; alias: string };

/**
 * The contact saved from `znsAlias`, the ZNS name the payment was reached by.
 */
export const znsContactFor = (
  znsAlias: string,
  book: AddressBookFileClass[],
  chain: ChainNameEnum,
): AddressBookFileClass | undefined =>
  book.find(
    entry =>
      entry.chain === chain &&
      entry.swapChain === GlobalConst.zecSwapChain &&
      !!entry.znsAlias &&
      !!znsAlias &&
      isSameZnsAlias(entry.znsAlias, znsAlias),
  );

/**
 * Resolves again, past the cache and within 8 s, the name a payment to `to` was reached by, and compares it with the address saved from it or typed.
 */
export const recheckZnsContact = async (
  to: string,
  znsAlias: string,
  book: AddressBookFileClass[],
  chain: ChainNameEnum,
  resolve: (alias: string) => Promise<ZnsResolution> = alias =>
    resolveZnsName(alias, chain, { fresh: true }),
): Promise<ZnsCheck> => {
  if (!znsAlias) {
    return { kind: 'none' };
  }
  const contact = znsContactFor(znsAlias, book, chain);
  const alias = contact?.znsAlias ?? znsAlias;
  const saved = contact?.address ?? to;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'late'>(done => {
    timer = setTimeout(() => done('late'), RECHECK_TIMEOUT_MS);
  });
  const answer = await Promise.race([resolve(alias), late]);
  clearTimeout(timer);
  if (answer === 'late') {
    return { kind: 'unchecked', alias };
  }
  if (answer.ok) {
    return answer.address === saved
      ? { kind: 'current', alias, address: answer.address }
      : {
          kind: 'changed',
          alias,
          previous: saved,
          address: answer.address,
          ...(contact ? {} : { typed: true }),
        };
  }
  return answer.reason === 'not-found'
    ? { kind: 'gone', alias }
    : answer.reason === 'bad-signature'
      ? { kind: 'refused', alias }
      : { kind: 'unchecked', alias };
};

/**
 * The check when it concerns `znsAlias`, the name the payment was reached by, and `none` when it moves the payment after another name.
 */
export const ownCheck = (check: ZnsCheck, znsAlias: string): ZnsCheck =>
  check.kind === 'none' ||
  check.kind === 'gone' ||
  (!!znsAlias && isSameZnsAlias(check.alias, znsAlias))
    ? check
    : { kind: 'none' };

/**
 * Whether `entry` names the recipient at `address` reached by `znsAlias`, where an entry saved from a name names only a recipient reached by that name.
 */
export const namesRecipient = (
  entry: AddressBookFileClass,
  address: string,
  znsAlias: string,
): boolean =>
  znsAlias
    ? (!!entry.znsAlias && isSameZnsAlias(entry.znsAlias, znsAlias)) ||
      (!entry.znsAlias && entry.address === address)
    : entry.address === address;
