import { RPCNetworkStatusType } from '@app/walletBackend/types/RPCMixnetType';

const LINKS = [
  'connecting',
  'fast',
  'connected',
  'degraded',
  'slow',
  'server_overloaded',
  'server_offline',
  'no_connection',
] as const;

/** The indexer link as zingolib reports it, the device's path judged before the server. */
export type IndexerLink = (typeof LINKS)[number];

export type IndexerReport =
  | {
      readonly kind: 'linked';
      readonly link: IndexerLink;
      readonly label: string;
    }
  | { readonly kind: 'unlinked' }
  | { readonly kind: 'unreachable' };

export const UNLINKED: IndexerReport = { kind: 'unlinked' };

/** Every Recommended server was offline in a row, which the app holds until it restarts. */
export const UNREACHABLE: IndexerReport = { kind: 'unreachable' };

/** Reads the indexer part of the native network status, unlinked when a field is missing or unknown. */
export function transformIndexer(
  indexer: RPCNetworkStatusType['indexer'],
): IndexerReport {
  const link = LINKS.find(known => known === indexer?.status);
  const label = indexer?.label;
  if (link === undefined || typeof label !== 'string') {
    return UNLINKED;
  }
  return { kind: 'linked', link, label };
}

export type ServerLevel = 'ok' | 'slow' | 'down' | 'unreachable';

/** The server's own state, `ok` for every fault of the device's path. */
export const serverLevel = (report: IndexerReport): ServerLevel => {
  if (report.kind === 'unlinked') {
    return 'ok';
  }
  if (report.kind === 'unreachable') {
    return 'unreachable';
  }
  if (report.link === 'server_offline') {
    return 'down';
  }
  return report.link === 'server_overloaded' || report.link === 'degraded'
    ? 'slow'
    : 'ok';
};
