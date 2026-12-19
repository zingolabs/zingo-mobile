import RPCModule from '@app/RPCModule';
import {
  MixnetStatusReport,
  describeRejection,
  transformNetworkStatus,
} from '@app/walletBackend/transforms/mixnetTransform';

/** Reads the wallet's Nym client and indexer link; a rejection becomes the failure arm. */
export async function getMixnetStatus(): Promise<MixnetStatusReport> {
  try {
    return transformNetworkStatus(await RPCModule.networkStatusInfo());
  } catch (thrown: unknown) {
    return { kind: 'failure', failure: describeRejection(thrown) };
  }
}

/** Tells the wallet that the device's network changed, which restarts a lost Nym client. */
export async function reportNetworkChange(): Promise<void> {
  await RPCModule.osReportedChange();
}
