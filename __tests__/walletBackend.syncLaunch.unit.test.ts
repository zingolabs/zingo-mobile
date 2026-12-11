import { launchFailure } from '@app/walletBackend/utils/syncLaunch';

const rejection = (code: string) =>
  Object.assign(new Error('the launch ended'), { code });

test('Tests that a rejected launch is faulted when it carries the Panic code', () => {
  expect(launchFailure(rejection('Panic')).kind).toBe('faulted');
});

test('Tests that a rejected launch is failed when it carries another code', () => {
  expect(launchFailure(rejection('Sync')).kind).toBe('failed');
});

test('Tests that a rejected launch is failed when it carries no code', () => {
  expect(launchFailure(new Error('the launch ended')).kind).toBe('failed');
});
