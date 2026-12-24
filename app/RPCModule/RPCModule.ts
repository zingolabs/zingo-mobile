import { get } from 'lodash';
import { NativeModules } from 'react-native';

// One-to-one mirror of the @ReactMethod functions exposed by the native
// modules (Android: org.ZingoLabs.Zingo.RPCModule; iOS: RPCModule.swift).
// Every method returns a Promise<string>: either a JSON payload from zingolib
// or the literal "error: ..." prefix that callers check before parsing.
// Parameter names here are documentation only — the bridge uses positional
// arguments — but they're kept close to the native side so cross-platform
// diffs are easy to spot.
interface RPCModuleAPI {
  // Wallet lifecycle
  walletExists(): Promise<string>;
  claimClient(): Promise<string>;
  createNewWallet(
    serverUri: string,
    birthday: string,
    chainHint: string,
    performanceLevel: string,
    minConfirmations: string,
  ): Promise<string>;
  restoreWalletFromSeed(
    seed: string,
    birthday: string,
    serverUri: string,
    chainHint: string,
    performanceLevel: string,
    minConfirmations: string,
  ): Promise<string>;
  restoreWalletFromUfvk(
    ufvk: string,
    birthday: string,
    serverUri: string,
    chainHint: string,
    performanceLevel: string,
    minConfirmations: string,
  ): Promise<string>;
  loadExistingWallet(
    serverUri: string,
    chainHint: string,
    performanceLevel: string,
    minConfirmations: string,
  ): Promise<string>;
  // The wallets by id. walletsInfo resolves {active, wallets: [{id, hasFile,
  // meta}]}; a meta patch sets its fields, removes the null ones and
  // resolves the meta written; a load makes the wallet the active one only
  // when it opens. Android resolves deleteWalletProcess as a boolean, iOS
  // as "true"/"false".
  walletsInfo(): Promise<string>;
  updateWalletMetaProcess(walletId: string, patch: string): Promise<string>;
  loadWalletProcess(
    walletId: string,
    serverUri: string,
    chainHint: string,
    performanceLevel: string,
    minConfirmations: string,
  ): Promise<string>;
  deleteWalletProcess(walletId: string): Promise<string | boolean>;
  // {free, largest} in bytes: the storage left and the largest wallet file.
  diskSpaceInfo(): Promise<string>;
  // Android only (2.0.21 double-wrap incident): per-file classification of
  // the wallet files, and the unwrap repair. Absent on iOS.
  walletFileDiagnosisInfo(): Promise<string>;
  repairDoubleWrappedWalletProcess(): Promise<string>;
  walletFileRecoveryInfo(): Promise<string>;
  walletChainInfo(): Promise<string>;
  // The app's own JSON files in its private folder; see appFiles.
  appFileExists(name: string): Promise<boolean>;
  readAppFile(name: string): Promise<string>;
  writeAppFile(name: string, text: string): Promise<boolean>;
  // The save results are trimodal across the bridges: Android resolves a
  // boolean, iOS resolves "true"/"false", and both resolve "Error: ..."
  // prose from their catch blocks (zingo-mobile#1151). Classify with
  // nativeSaveSucceeded, never by inspecting content ad hoc.
  doSave(): Promise<boolean | string>;

  // Server / network
  getLatestBlockServerInfo(serverUri: string): Promise<string>;
  probeServerInfo(serverUri: string): Promise<string>;
  getLatestBlockWalletInfo(): Promise<string>;
  changeServerProcess(serverUri: string): Promise<string>;
  infoServerInfo(): Promise<string>;

  // Sync
  pollSyncInfo(): Promise<string>;
  runSyncProcess(): Promise<string>;
  pauseSyncProcess(): Promise<string>;
  stopSyncProcess(): Promise<string>;
  syncCaughtUpInfo(): Promise<string>;
  statusSyncInfo(): Promise<string>;
  runRescanProcess(): Promise<string>;

  // Addresses
  getDonationAddress(): Promise<string>;
  getZenniesDonationAddress(): Promise<string>;
  getUnifiedAddressesInfo(): Promise<string>;
  getTransparentAddressesInfo(): Promise<string>;
  createNewUnifiedAddressProcess(receivers: string): Promise<string>;
  createNewTransparentAddressProcess(): Promise<string>;
  checkMyAddressInfo(address: string): Promise<string>;
  parseAddressInfo(address: string): Promise<string>;
  parseUfvkInfo(ufvk: string): Promise<string>;

  // Wallet identity / metadata
  walletKindInfo(): Promise<string>;
  getSeedInfo(): Promise<string>;
  getUfvkInfo(): Promise<string>;
  getVersionInfo(): Promise<string>;
  getWalletVersionInfo(): Promise<string>;
  getWalletSaveRequiredInfo(): Promise<string>;

  // Balances
  getBalanceInfo(): Promise<string>;
  getSpendableBalanceWithAddressInfo(address: string): Promise<string>;
  getSpendableBalanceTotalInfo(): Promise<string>;
  getTotalValueToAddressInfo(): Promise<string>;
  getTotalMemobytesToAddressInfo(): Promise<string>;
  getTotalSpendsToAddressInfo(): Promise<string>;
  zecPriceInfo(): Promise<string>;

  // Value transfers / messages
  getValueTransfersList(): Promise<string>;
  getMessagesInfo(address: string): Promise<string>;
  removeTransactionProcess(txid: string): Promise<string>;

  // Send / shield / confirm
  sendProcess(sendJson: string): Promise<string>;
  sendAllProcess(address: string, memo: string): Promise<string>;
  shieldProcess(): Promise<string>;
  confirmProcess(): Promise<string>;
  // The same answers as the propose calls above, storing no proposal and
  // pausing no sync: for a fee shown while the user is still deciding.
  previewSendProcess(sendJson: string): Promise<string>;
  previewSendAllProcess(address: string, memo: string): Promise<string>;
  previewShieldProcess(): Promise<string>;
  // Drops a stored proposal without sending it; sync resumes.
  declineProcess(): Promise<string>;

  // Swap deposits. The amount crosses the bridge as a string of zatoshis.
  sendSwapDepositProcess(
    vaultAddress: string,
    amount: string,
    memoHex: string,
  ): Promise<string>;
  reserveRefundAddressProcess(): Promise<string>;
  deriveRefundAddressProcess(): Promise<string>;

  // Ironwood migration (Orchard -> Ironwood drain)
  planOrchardDrainProcess(): Promise<string>;
  drainOrchardProcess(): Promise<string>;
  // Live progress of the in-flight drain; safe to poll concurrently with
  // drainOrchardProcess (reads a native side channel, not the lightclient lock).
  drainStatusProcess(): Promise<string>;

  // An old private migration (ZIP 318), left by builds that offered it:
  // launch reads it, records what confirmed and cancels the rest.
  migrationStatusProcess(): Promise<string>;
  reconcileMigrationProcess(): Promise<string>;
  cancelIronwoodMigrationProcess(): Promise<string>;

  // Wallet options / configuration
  getOptionWalletInfo(): Promise<string>;
  setOptionWalletProcess(): Promise<string>;
  getConfigWalletPerformanceInfo(): Promise<string>;
  setConfigWalletToProdProcess(
    performanceLevel: string,
    minConfirmations: string,
  ): Promise<string>;

  networkStatusInfo(): Promise<string>;
  osReportedChange(): Promise<void>;

  // Requests to other servers over Nym, numbers as decimal strings
  nymHttpGet(url: string, timeoutMs: string, maxBody: string): Promise<string>;
  nymHttpPost(
    url: string,
    body: string,
    contentType: string,
    timeoutMs: string,
    maxBody: string,
  ): Promise<string>;
  nymGrpcCall(
    serverUri: string,
    method: string,
    requestJson: string,
    timeoutMs: string,
  ): Promise<string>;
}

/** Read with `get`, so a test that loads it before react-native is mocked gets no throw. */
const RPCModule: RPCModuleAPI = get(NativeModules, 'RPCModule');

export default RPCModule;
