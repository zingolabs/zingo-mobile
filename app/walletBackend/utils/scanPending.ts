import RPCModule from '@app/RPCModule';
import { callFfi } from '@app/walletBackend/ffi';
import { RPCSyncStatusType } from '@app/walletBackend/types/RPCSyncStatusType';
import { RPCSyncScanRangeStatusType } from '@app/walletBackend/types/RPCSyncScanRangeStatusType';
import { RPCSyncScanRangePriorityStatusEnum } from '@app/walletBackend/enums/RPCSyncScanRangePriorityStatusEnum';

/** The ranges of a sync status still to scan, which leave the notes below them possibly spent. */
export const rangesLeft = (
  ss: RPCSyncStatusType,
): RPCSyncScanRangeStatusType[] =>
  (ss.scan_ranges ?? []).filter(
    range => range.priority !== RPCSyncScanRangePriorityStatusEnum.Scanned,
  );

/** Whether a sync status still holds blocks to scan. */
export const rangesPending = (ss: RPCSyncStatusType): boolean =>
  rangesLeft(ss).length > 0;

/** Asks zingolib for the ranges its sync has left to scan; a status it cannot give reads as none. */
export async function pendingRanges(): Promise<RPCSyncScanRangeStatusType[]> {
  const status = await callFfi(RPCModule.statusSyncInfo());
  if (!status.ok) {
    return [];
  }
  try {
    return rangesLeft(JSON.parse(status.value) as RPCSyncStatusType);
  } catch {
    return [];
  }
}

/** Asks zingolib whether its sync has blocks left to scan. */
export async function scanPending(): Promise<boolean> {
  return (await pendingRanges()).length > 0;
}

/** The ranges left to scan as a log reads them: priority and blocks, or "none". */
export const describeRanges = (ranges: RPCSyncScanRangeStatusType[]): string =>
  ranges.length === 0
    ? 'none'
    : ranges
        .map(
          range => `${range.priority} ${range.start_block}-${range.end_block}`,
        )
        .join(', ');
