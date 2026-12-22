// Verifies the operator's Ed25519 signature over a ZNS name record, offline.

import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha2.js';

ed.etc.sha512Sync = (...messages: Uint8Array[]) =>
  sha512(ed.etc.concatBytes(...messages));

/** A name record in the indexer's or the SDK's field names. */
export type ZnsRecord = {
  name?: unknown;
  address?: unknown;
  nonce?: unknown;
  signature?: unknown;
  last_action?: unknown;
  lastAction?: unknown;
};

export type SignatureCheck =
  | { kind: 'unsigned' }
  | { kind: 'noOperatorKey' }
  | { kind: 'operatorKeyChanged'; pinned: string; offered: string }
  | { kind: 'unknownAction'; action: string }
  | { kind: 'valid'; payload: string }
  | { kind: 'invalid'; payload: string };

const text = (v: unknown): string | undefined =>
  typeof v === 'string' ? v : undefined;

const whole = (v: unknown): number | undefined => {
  const n = typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v;
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
    ? n
    : undefined;
};

/** Returns the record's last action in upper case, as the indexer stores it. */
export const actionOf = (record: ZnsRecord): string | undefined =>
  text(record.last_action ?? record.lastAction)?.toUpperCase();

/** Builds the text the operator signed for the record's last action, as `signing_payload` in the indexer does. */
export const recordSigningPayload = (record: ZnsRecord): string | undefined => {
  const name = text(record.name);
  const address = text(record.address);
  const action = actionOf(record);
  const nonce = whole(record.nonce);
  if (!name) {
    return undefined;
  }
  switch (action) {
    case 'CLAIM':
    case 'BUY':
      return address ? `${action}:${name}:${address}` : undefined;
    case 'UPDATE':
      return address && nonce !== undefined
        ? `UPDATE:${name}:${address}:${nonce}`
        : undefined;
    case 'DELIST':
    case 'RELEASE':
      return nonce !== undefined ? `${action}:${name}:${nonce}` : undefined;
    default:
      return undefined;
  }
};

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

const fromBase64 = (b64: string): Uint8Array | undefined =>
  BASE64.test(b64) && b64.length % 4 === 0
    ? Uint8Array.from(globalThis.atob(b64), c => c.charCodeAt(0))
    : undefined;

/** Verifies a base64 Ed25519 signature over UTF-8 text with a base64 public key. */
export const verifyEd25519 = (
  message: string,
  signatureB64: string,
  publicKeyB64: string,
): boolean => {
  const signature = fromBase64(signatureB64);
  const publicKey = fromBase64(publicKeyB64);
  if (signature?.length !== 64 || publicKey?.length !== 32) {
    return false;
  }
  try {
    return ed.verify(signature, new TextEncoder().encode(message), publicKey);
  } catch {
    return false;
  }
};

/** Checks the record's signature against the pinned operator key, or else the key the indexer offers. */
export const checkRecordSignature = (
  record: ZnsRecord,
  keys: { offeredKey?: string; pinnedKey?: string },
): SignatureCheck => {
  const signature = text(record.signature);
  if (!signature) {
    return { kind: 'unsigned' };
  }
  const { offeredKey, pinnedKey } = keys;
  if (pinnedKey && offeredKey && pinnedKey !== offeredKey) {
    return { kind: 'operatorKeyChanged', pinned: pinnedKey, offered: offeredKey };
  }
  const key = pinnedKey ?? offeredKey;
  if (!key) {
    return { kind: 'noOperatorKey' };
  }
  const payload = recordSigningPayload(record);
  if (!payload) {
    return { kind: 'unknownAction', action: actionOf(record) ?? '' };
  }
  return verifyEd25519(payload, signature, key)
    ? { kind: 'valid', payload }
    : { kind: 'invalid', payload };
};
