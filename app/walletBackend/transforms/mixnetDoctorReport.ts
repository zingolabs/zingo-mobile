import type { ServerProbe } from '@app/walletBackend/utils/walletUtils';
import type { MixnetJournalEntry } from '@app/walletBackend/modules/MixnetJournal';
import { MixnetFailure, MixnetStatusReport } from './mixnetTransform';

/**
 * The selected server asked directly, with no tunnel: what tells a dead server
 * from a dead mixnet. It leaves from the real IP, the one sync already shows that
 * server, so it only runs when the user asks.
 */
export type MixnetDirectProbe =
  | { readonly kind: 'not-run' }
  | { readonly kind: 'refused'; readonly cause: string }
  | { readonly kind: 'probed'; readonly probe: ServerProbe };

export function directAnswered(direct: MixnetDirectProbe): boolean {
  return direct.kind === 'probed' && direct.probe.outcome === 'verified';
}

/** One gathered Mixnet Doctor run: the server, the wallet's network status with its read time, and the direct probe. */
export type MixnetDoctorRun = {
  readonly serverUri: string;
  readonly chainName: string;
  readonly status: MixnetStatusReport;
  readonly statusMillis: number;
  readonly direct: MixnetDirectProbe;
};

/**
 * The stable first line of every report. A support reply can key on it, and
 * a user who copies only one line still names the surface. Deliberately
 * untranslated: the report is a copyable artifact, so every locale pastes
 * the same text.
 */
export const MIXNET_DOCTOR_HEADLINE = 'zingo mixnet doctor report';

/**
 * One typed failure as a single cause line. Exhaustive over every reason, so
 * a new failure arm fails compilation here until it decides what it prints.
 */
export function failureCause(failure: MixnetFailure): string {
  switch (failure.reason) {
    case 'nativeRejection':
      return `native rejection: ${failure.message}`;
    case 'malformedPayload':
      return `malformed payload: ${failure.payload}`;
    case 'unrecognizedIndicator':
      return `unrecognized indicator: ${failure.claimed}`;
  }
}

function statusLine(status: MixnetStatusReport, millis: number): string {
  if (status.kind === 'failure') {
    return `- status probe: FAILED in ${millis} ms — ${failureCause(status.failure)}`;
  }
  const detail = status.detail === null ? '' : `, "${status.detail}"`;
  const indexer =
    status.indexer.kind === 'linked' ? `, indexer ${status.indexer.label}` : '';
  return `- status probe: ok in ${millis} ms — indicator ${status.indicator}${detail}${indexer}`;
}

function directText(direct: MixnetDirectProbe): string {
  if (direct.kind === 'not-run') {
    return 'not run';
  }
  if (direct.kind === 'refused') {
    return `could not run: ${direct.cause}`;
  }
  const { probe } = direct;
  switch (probe.outcome) {
    case 'verified':
      return `${probe.chainName} at height ${probe.blockHeight}, ${probe.latencyMs} ms`;
    case 'unresolved':
      return `${probe.host}:${probe.port} did not resolve: ${probe.cause}`;
    case 'unreachable':
      return `${probe.host}:${probe.port} unreachable: ${probe.cause}`;
    case 'noAnswer':
      return `${probe.host}:${probe.port} gave no answer in ${probe.afterSeconds} s`;
    case 'refused':
      return `${probe.host}:${probe.port} refused: ${probe.cause}`;
  }
}

/**
 * One row of the on-screen list: a label and its value. Distinct from the
 * copied lines below, whose markdown must stay stable for pasting into an
 * issue.
 */
export type MixnetDoctorRow = {
  readonly label: string;
  readonly value: string;
};

function statusRows(
  status: MixnetStatusReport,
  millis: number,
): MixnetDoctorRow[] {
  if (status.kind === 'failure') {
    return [
      { label: 'Status', value: 'failed' },
      { label: 'Latency', value: `${millis} ms` },
      { label: 'Cause', value: failureCause(status.failure) },
    ];
  }
  const rows: MixnetDoctorRow[] = [
    { label: 'Status', value: 'ok' },
    { label: 'Latency', value: `${millis} ms` },
    { label: 'Indicator', value: status.indicator },
  ];
  if (status.detail !== null) {
    rows.push({ label: 'Detail', value: status.detail });
  }
  if (status.indexer.kind === 'linked') {
    rows.push({ label: 'Indexer', value: status.indexer.label });
  }
  return rows;
}

/** The run as labelled rows for the screen list, one value per row. */
export function mixnetDoctorRows(run: MixnetDoctorRun): MixnetDoctorRow[] {
  return [
    { label: 'Server', value: run.serverUri },
    { label: 'Chain', value: run.chainName },
    ...statusRows(run.status, run.statusMillis),
    { label: 'Direct to server', value: directText(run.direct) },
  ];
}

/**
 * The run's body lines, shared by the on-screen rows and the copied markdown
 * so the user pastes exactly what they saw.
 */
export function mixnetDoctorLines(run: MixnetDoctorRun): string[] {
  return [
    `- server: ${run.serverUri}`,
    `- chain: ${run.chainName}`,
    statusLine(run.status, run.statusMillis),
    `- direct to server: ${directText(run.direct)}`,
  ];
}

export function mixnetJournalLine(entry: MixnetJournalEntry): string {
  return `${new Date(entry.atMillis).toISOString()} ${entry.kind}: ${entry.text}`;
}

/**
 * The whole run as one markdown document, ready to paste into an issue. It holds
 * servers, exits, times and errors, never keys, addresses or balances.
 */
export function mixnetDoctorReport(
  run: MixnetDoctorRun,
  journal: readonly MixnetJournalEntry[],
): string {
  return [
    `## ${MIXNET_DOCTOR_HEADLINE}`,
    ...mixnetDoctorLines(run),
    '',
    '### journal',
    '```',
    ...journal.map(mixnetJournalLine),
    '```',
  ].join('\n');
}
