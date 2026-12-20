// The record signature gate a name lookup passes before its address reaches Send or the review.

import {
  checkRecordSignature,
  type SignatureCheck,
} from './znsRecordSignature';

export type ZnsNetwork = 'mainnet' | 'testnet';

/**
 * The operator's Ed25519 key pinned per network. Neither ZNS indexer serves
 * one: `status` on light.zcash.me/zns-mainnet and /zns-testnet answered on
 * 20 Dec 2026 with no admin key, and their `resolve` records carried no
 * signature. With no key pinned, a record that does carry a signature cannot
 * be verified and is refused.
 */
export const ZNS_OPERATOR_KEY: Record<ZnsNetwork, string | undefined> = {
  mainnet: undefined,
  testnet: undefined,
};

export type RecordGate =
  /** The record carries a signature that verifies against the pinned key. */
  | { kind: 'verified' }
  /** The record carries no signature: there is nothing to verify. */
  | { kind: 'unsigned' }
  /** The record carries a signature that is bad, malformed or cannot be verified. */
  | { kind: 'refused'; why: Exclude<SignatureCheck['kind'], 'valid' | 'unsigned'> | 'malformed' };

const fieldOf = (record: unknown, key: string): unknown =>
  typeof record === 'object' && record !== null
    ? Object.getOwnPropertyDescriptor(record, key)?.value
    : undefined;

/** True when the record has a signature field that is set, so the gate must verify it. */
export const carriesSignature = (record: unknown): boolean => {
  const signature = fieldOf(record, 'signature');
  return signature !== undefined && signature !== null;
};

/**
 * Checks the signature of the record an address came from. An absent or null
 * signature reads as unsigned; any other value must be a signature that
 * verifies over the record's name, address and action with the pinned key,
 * or the record is refused. There is no path that skips the check for a
 * signed record.
 */
export const gateRecord = (record: unknown, network: ZnsNetwork): RecordGate => {
  if (!carriesSignature(record)) {
    return { kind: 'unsigned' };
  }
  const signature = fieldOf(record, 'signature');
  if (typeof signature !== 'string' || signature === '') {
    return { kind: 'refused', why: 'malformed' };
  }
  const check = checkRecordSignature(
    {
      name: fieldOf(record, 'name'),
      address: fieldOf(record, 'address'),
      nonce: fieldOf(record, 'nonce'),
      signature,
      last_action: fieldOf(record, 'last_action'),
      lastAction: fieldOf(record, 'lastAction'),
    },
    { pinnedKey: ZNS_OPERATOR_KEY[network] },
  );
  if (check.kind === 'valid') {
    return { kind: 'verified' };
  }
  return check.kind === 'unsigned'
    ? { kind: 'refused', why: 'malformed' }
    : { kind: 'refused', why: check.kind };
};
