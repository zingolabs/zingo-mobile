jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import { rangesPending } from '@app/walletBackend/utils/scanPending';
import { RPCSyncScanRangePriorityStatusEnum } from '@app/walletBackend/enums/RPCSyncScanRangePriorityStatusEnum';

const range = (priority: RPCSyncScanRangePriorityStatusEnum) => ({
  priority,
  start_block: 1,
  end_block: 2,
});

test('Tests that a sync status has blocks to scan when any range is not scanned yet', () => {
  expect(
    rangesPending({
      scan_ranges: [
        range(RPCSyncScanRangePriorityStatusEnum.Scanned),
        range(RPCSyncScanRangePriorityStatusEnum.ChainTip),
      ],
    }),
  ).toBe(true);
});

test('Tests that a sync status has nothing to scan when every range is scanned or no range is known', () => {
  expect(
    rangesPending({
      scan_ranges: [range(RPCSyncScanRangePriorityStatusEnum.Scanned)],
    }),
  ).toBe(false);
  expect(rangesPending({})).toBe(false);
});
