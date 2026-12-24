import { RPCMixnetIndicatorEnum } from '@app/walletBackend/enums/RPCMixnetIndicatorEnum';
import { RPCNetworkStatusType } from '@app/walletBackend/types/RPCMixnetType';
import { IndexerReport, UNLINKED, transformIndexer } from './indexerLink';

export type MixnetFailure =
  | { readonly reason: 'nativeRejection'; readonly message: string }
  | { readonly reason: 'malformedPayload'; readonly payload: string }
  | { readonly reason: 'unrecognizedIndicator'; readonly claimed: string };

/**
 * The wallet's Nym client as the app reads it. `detail` names the reconnect
 * attempt and its cause, `reconnecting` marks a client that stalled or lost its
 * connection, and `indexer` is the indexer link.
 */
export type MixnetStatusReport =
  | {
      readonly kind: 'status';
      readonly indicator: RPCMixnetIndicatorEnum;
      readonly detail: string | null;
      readonly reconnecting: boolean;
      readonly indexer: IndexerReport;
    }
  | { readonly kind: 'failure'; readonly failure: MixnetFailure };

export function describeRejection(thrown: unknown): MixnetFailure {
  const message =
    thrown instanceof Error ? thrown.message : String(thrown ?? 'unknown');
  return { reason: 'nativeRejection', message };
}

/** The report of a wallet whose Nym client has not published a state yet. */
export const STARTING_REPORT: MixnetStatusReport = {
  kind: 'status',
  indicator: RPCMixnetIndicatorEnum.bootstrapping,
  detail: null,
  reconnecting: false,
  indexer: UNLINKED,
};

function parseJson(
  dataReply: string,
): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(dataReply) };
  } catch {
    return { ok: false };
  }
}

/** Reads the native network status as a report; "null" is a wallet still starting its Nym client. */
export function transformNetworkStatus(dataReply: string): MixnetStatusReport {
  const parsed = parseJson(dataReply);
  if (
    !parsed.ok ||
    (parsed.value !== null && typeof parsed.value !== 'object')
  ) {
    return {
      kind: 'failure',
      failure: { reason: 'malformedPayload', payload: dataReply },
    };
  }
  if (parsed.value === null) {
    return STARTING_REPORT;
  }
  const status = parsed.value as RPCNetworkStatusType;
  const indexer = transformIndexer(status.indexer);
  const report = (
    indicator: RPCMixnetIndicatorEnum,
    reconnecting: boolean = false,
    detail: string | null = null,
  ): MixnetStatusReport => ({
    kind: 'status',
    indicator,
    detail,
    reconnecting,
    indexer,
  });
  const nym = status.nym;
  if (nym === null || nym === undefined) {
    return report(RPCMixnetIndicatorEnum.bootstrapping);
  }
  switch (nym.state) {
    case 'starting':
      return report(RPCMixnetIndicatorEnum.bootstrapping);
    case 'ready':
      return report(RPCMixnetIndicatorEnum.ready);
    case 'stalled':
      return report(RPCMixnetIndicatorEnum.bootstrapping, true);
    case 'reconnecting':
      return report(
        RPCMixnetIndicatorEnum.bootstrapping,
        true,
        `attempt ${nym.attempt}: ${nym.cause}`,
      );
    case 'stopped':
      return report(RPCMixnetIndicatorEnum.died);
    default:
      return {
        kind: 'failure',
        failure: {
          reason: 'unrecognizedIndicator',
          claimed: String(nym.state),
        },
      };
  }
}
