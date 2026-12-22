import {
  AddressBookFileClass,
  ChainNameEnum,
  GlobalConst,
} from '@app/AppState';
import {
  isNewOwnerAction,
  resolveZnsName,
  ZnsResolution,
} from './resolveZnsName';
import { isSameZnsAlias } from './znsName';

const RECHECK_TIMEOUT_MS = 8000;

/** What the lookup right before a payment found for its recipient. */
export type ZnsCheck =
  /** The payment was reached by no name. */
  | { kind: 'none' }
  /** The name points to `address`, the address the contact holds. */
  | { kind: 'current'; alias: string; address: string }
  /** The owner pointed the name from `previous`, the address shown or saved, to `address` at block `height`. */
  | {
      kind: 'changed';
      alias: string;
      previous: string;
      address: string;
      typed?: boolean;
      height?: number;
    }
  /** The name was claimed or bought again since the address the user had: the payment does not go ahead. */
  | { kind: 'newOwner'; alias: string }
  /** The resolver did not answer: the payment goes to the address shown. */
  | { kind: 'unchecked'; alias: string }
  /** Nobody holds the name any more: the payment does not go ahead. */
  | { kind: 'gone'; alias: string };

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
    const previous = answer.address === to ? saved : to;
    if (answer.address === previous) {
      return { kind: 'current', alias, address: answer.address };
    }
    if (isNewOwnerAction(answer.action)) {
      return { kind: 'newOwner', alias };
    }
    return {
      kind: 'changed',
      alias,
      previous,
      address: answer.address,
      ...(contact ? {} : { typed: true }),
      ...(answer.height ? { height: answer.height } : {}),
    };
  }
  return answer.reason === 'not-found'
    ? { kind: 'gone', alias }
    : { kind: 'unchecked', alias };
};

/**
 * The check when it concerns `znsAlias`, the name the payment was reached by, and `none` when it moves the payment after another name.
 */
export const ownCheck = (check: ZnsCheck, znsAlias: string): ZnsCheck =>
  check.kind === 'none' ||
  check.kind === 'gone' ||
  check.kind === 'newOwner' ||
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
