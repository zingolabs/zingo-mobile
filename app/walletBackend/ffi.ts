/**
 * The typed FFI error contract at the TS boundary (ADRs 0001/0002): every
 * native method resolves only success payloads, and every failure is a
 * rejected promise whose `.code` is a FailureKind or ZingolibError variant
 * name. callFfi is the one place a native promise becomes a discriminated
 * FfiResult; wrappers stay pure — one native call, one mapped return, no
 * side effects.
 */

import { get } from 'lodash';

// The stable rejection codes: the FailureKind and ZingolibError variant
// names the native bridges emit, plus their own DiskFull for a save the
// storage refused. Anything unrecognized maps to 'Unknown'.
const FFI_ERROR_CODES = [
  'DiskFull',
  'LightclientNotInitialized',
  'LightclientLockPoisoned',
  'Panic',
  'Save',
  'Initialization',
  'Sync',
  'Rescan',
  'Read',
  'Send',
  'Shield',
  'SendAfterDeshield',
  'Transmission',
  'InvalidInput',
  'Wallet',
  'Indexer',
  'Offline',
  'SideChannelPoisoned',
  'MigrationNotInProgress',
  'MigrationAlreadyInProgress',
  'MigrationConsentStale',
  'MigrationCadenceFixed',
  'MigrationSplit',
  'Migration',
  'Mixnet',
  'WalletChainMismatch',
  'MixnetOff',
  'NotHttps',
  'InvalidRequest',
  'UnknownMethod',
  'Unreached',
  'Lost',
  'BodyTooLarge',
  'Deadline',
  'GrpcStatus',
  'Internal',
] as const;

export type FfiErrorCode = (typeof FFI_ERROR_CODES)[number] | 'Unknown';

/** A node's refusal of a transmission: its reject code and its reason. */
export type NodeReject = { code: number; reason: string };

export type FfiError = {
  code: FfiErrorCode;
  message: string;
  reject?: NodeReject;
};

export type FfiResult<T> =
  { ok: true; value: T } | { ok: false; error: FfiError };

const KNOWN_CODES: ReadonlySet<string> = new Set(FFI_ERROR_CODES);

// Maps a native rejection to a typed FfiError: the bridge's `.code` when it
// is a known variant name, 'Unknown' otherwise.
export function toFfiError(rejection: unknown): FfiError {
  const code =
    typeof rejection === 'object' && rejection !== null && 'code' in rejection
      ? String((rejection as { code: unknown }).code)
      : undefined;
  const reject = nodeRejectOf(rejection);
  return {
    code:
      code !== undefined && KNOWN_CODES.has(code)
        ? (code as FfiErrorCode)
        : 'Unknown',
    message: rejection instanceof Error ? rejection.message : String(rejection),
    ...(reject && { reject }),
  };
}

/** The node's refusal the bridges put in the userInfo of a failed transmission. */
function nodeRejectOf(rejection: unknown): NodeReject | undefined {
  const code = get(rejection, ['userInfo', 'rejectCode']);
  const reason = get(rejection, ['userInfo', 'rejectReason']);
  return typeof code === 'number' && typeof reason === 'string'
    ? { code, reason }
    : undefined;
}

/** A native call's typed rejection, rethrown by a backend module as an Error. */
export class FfiFailure extends Error {
  readonly failure: FfiError;

  constructor(failure: FfiError) {
    super(failure.message);
    this.failure = failure;
  }
}

// The one funnel from the promise channel to the discriminated union:
// resolution → ok, rejection → typed error.
export async function callFfi(
  call: Promise<string>,
): Promise<FfiResult<string>> {
  try {
    return { ok: true, value: await call };
  } catch (rejection) {
    return { ok: false, error: toFfiError(rejection) };
  }
}
