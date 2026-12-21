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
  /** The recipient is no contact saved from a name. */
  | { kind: 'none' }
  /** The name points to `address`, the address the contact holds. */
  | { kind: 'current'; alias: string; address: string }
  /** The owner pointed the name from `previous` to `address`. */
  | { kind: 'changed'; alias: string; previous: string; address: string }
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
 * Resolves again, past the cache and within 8 s, the name of the contact a
 * payment to `to` reaches, and compares it with the address the contact holds.
 */
export const recheckZnsContact = async (
  to: string,
  znsAlias: string,
  book: AddressBookFileClass[],
  chain: ChainNameEnum,
  resolve: (alias: string) => Promise<ZnsResolution> = alias =>
    resolveZnsName(alias, chain, { fresh: true }),
): Promise<ZnsCheck> => {
  const contact = znsContactFor(znsAlias, book, chain);
  if (!contact?.znsAlias) {
    return { kind: 'none' };
  }
  const alias = contact.znsAlias;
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
    return answer.address === contact.address
      ? { kind: 'current', alias, address: answer.address }
      : {
          kind: 'changed',
          alias,
          previous: contact.address,
          address: answer.address,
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
  (!!znsAlias && isSameZnsAlias(check.alias, znsAlias))
    ? check
    : { kind: 'none' };
