import RPCModule from '@app/RPCModule';
import { callFfi } from '@app/walletBackend/ffi';
import { RPCSyncStatusType } from '@app/walletBackend/types/RPCSyncStatusType';
import { RPCSyncScanRangePriorityStatusEnum } from '@app/walletBackend/enums/RPCSyncScanRangePriorityStatusEnum';

/** Whether a sync status still holds blocks to scan, which leave the notes below them possibly spent. */
export const rangesPending = (ss: RPCSyncStatusType): boolean =>
  !!ss.scan_ranges?.some(
    range => range.priority !== RPCSyncScanRangePriorityStatusEnum.Scanned,
  );

/** Asks zingolib whether its sync has blocks left to scan; a status it cannot give reads as none. */
export async function scanPending(): Promise<boolean> {
  const status = await callFfi(RPCModule.statusSyncInfo());
  if (!status.ok) {
    return false;
  }
  try {
    return rangesPending(JSON.parse(status.value) as RPCSyncStatusType);
  } catch {
    return false;
  }
}
