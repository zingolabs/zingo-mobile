jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import RPCModule from '@app/RPCModule';
import { DataService } from '@app/walletBackend/modules/DataService';
import { mockOfflineServer } from '../__mocks__/dataMocks/mockServer';
import { mockWalletBackendConfig } from '../__mocks__/dataMocks/mockWalletBackendConfig';

const bridge = RPCModule as unknown as Record<string, jest.Mock>;

const BALANCE = JSON.stringify({ total_orchard_balance: 100000000 });

/** Holds the next balance read until the test lets it answer, and says when it was asked. */
const holdBalance = () => {
  const held: { answer: (value: string) => void } = { answer: () => {} };
  bridge.getSpendableBalanceTotalInfo.mockResolvedValueOnce(
    JSON.stringify({ spendable_balance: 0 }),
  );
  const asked = new Promise<void>(askedNow => {
    bridge.getBalanceInfo.mockImplementationOnce(
      () =>
        new Promise<string>(resolve => {
          held.answer = resolve;
          askedNow();
        }),
    );
  });
  return { held, asked };
};

test('Tests that a balance read begun before the wallet switch never lands when it answers after the switch', async () => {
  const onBalanceChanged = jest.fn();
  const service = new DataService(
    mockWalletBackendConfig({ onBalanceChanged, server: mockOfflineServer }),
  );
  const { held, asked } = holdBalance();

  const reading = service.fetchTotalBalance();
  await asked;
  service.retire();
  held.answer(BALANCE);
  await reading;

  expect(onBalanceChanged).not.toHaveBeenCalled();
});

test('Tests that a balance read lands when no switch came while it ran', async () => {
  const onBalanceChanged = jest.fn();
  const service = new DataService(
    mockWalletBackendConfig({ onBalanceChanged, server: mockOfflineServer }),
  );
  const { held, asked } = holdBalance();

  const reading = service.fetchTotalBalance();
  await asked;
  held.answer(BALANCE);
  await reading;

  expect(onBalanceChanged).toHaveBeenCalledWith(
    expect.objectContaining({ totalOrchardBalance: 1 }),
  );
});

test('Tests that a transfers read begun before the wallet switch never lands when it answers after the switch', async () => {
  const onValueTransfersChanged = jest.fn();
  const service = new DataService(
    mockWalletBackendConfig({
      onValueTransfersChanged,
      server: mockOfflineServer,
    }),
  );
  const held: { answer: (value: string) => void } = { answer: () => {} };
  bridge.getValueTransfersList.mockImplementationOnce(
    () =>
      new Promise<string>(resolve => {
        held.answer = resolve;
      }),
  );

  const reading = service.fetchTandZandOValueTransfers();
  await Promise.resolve();
  service.retire();
  held.answer(JSON.stringify({ value_transfers: [] }));
  await reading;

  expect(onValueTransfersChanged).not.toHaveBeenCalled();
});
