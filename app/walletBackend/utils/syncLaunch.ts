import { SyncLaunch } from '@app/services/serverHealth';
import { toFfiError } from '@app/walletBackend/ffi';

/** Classifies a rejected sync launch as the wallet's fault or the server's failure. */
export const launchFailure = (rejection: unknown): SyncLaunch => ({
  kind: toFfiError(rejection).code === 'Panic' ? 'faulted' : 'failed',
  error: String(rejection),
});
