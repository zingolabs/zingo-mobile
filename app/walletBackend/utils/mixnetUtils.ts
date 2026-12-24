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

/** Tells the wallet to read the device's interfaces again, which restarts Nym only when the network changed, since the supervisor restarts a lost client on the same network within 30 s. */
export async function reportNetworkChange(): Promise<void> {
  await RPCModule.osReportedChange();
}
