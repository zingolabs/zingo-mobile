import { refusalLine } from '@app/walletBackend/modules/networkReports';

test('Tests that a refusal reads as its code and message when Android sends one', () => {
  expect(
    refusalLine({ code: 'LightclientLockPoisoned', message: 'lock poisoned' }),
  ).toBe('network report: LightclientLockPoisoned: lock poisoned');
});
