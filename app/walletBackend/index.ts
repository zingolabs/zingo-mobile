/**
 * Public API for the wallet backend layer.
 *
 * Import WalletBackend (default) to drive the wallet from a component.
 * Import the named utility functions for one-off operations that don't need
 * a running WalletBackend instance (price fetching, shielding, seed display).
 */
import WalletBackend from './WalletBackend';

export type { FfiError, FfiErrorCode, FfiResult } from './ffi';
export type { SwapDepositArgs } from './modules/TransactionService';
export { scanInProgress } from './utils/syncProgress';
export {
  cancelIronwoodMigration,
  cancelOldPrivateMigration,
  changeServer,
  checkMyAddress,
  createNewTransparentAddress,
  createNewUnifiedAddress,
  createNewWallet,
  doSave,
  drainOrchard,
  drainStatus,
  fetchWallet,
  getBalanceInfo,
  getLatestBlockServerInfo,
  probeServer,
  nymGrpcCall,
  getServerInfo,
  getSpendableBalanceWithAddress,
  getTotalMemobytesToAddress,
  getTotalSpendsToAddress,
  getTotalValueToAddress,
  getVersionInfo,
  getWalletKind,
  readWalletKind,
  getZecPrice,
  isWalletAddress,
  loadExistingWallet,
  migrationStatus,
  parseAddress,
  checkUfvk,
  planOrchardDrain,
  reconcileMigration,
  removeTransaction,
  reserveRefundAddress,
  deriveRefundAddress,
  resolvedTrue,
  restoreWalletFromSeed,
  restoreWalletFromUfvk,
  sendAllPreview,
  sendPreview,
  setConfigWalletToProd,
  shieldConfirm,
  shieldPreview,
  shieldPropose,
  walletExists,
  readWalletChain,
} from './utils/walletUtils';
export type {
  ProbeTarget,
  ServerProbe,
  UfvkCheck,
  ZecPriceOutcome,
} from './utils/walletUtils';
export {
  activeWalletEntry,
  claimClient,
  deleteWallet,
  diskSpace,
  hasRoomForWallet,
  loadWallet,
  MIN_FREE_BYTES,
  readOpenWalletId,
  recordActiveOpened,
  recordOpenFailed,
  recordWalletKind,
  updateWalletMeta,
  walletsOnDevice,
} from './utils/walletStore';
export type {
  ActiveWallet,
  AddressTag,
  AddressTags,
  DiskSpace,
  WalletEntry,
  WalletKind,
  WalletMeta,
  WalletMetaPatch,
  WalletsOnDevice,
} from './utils/walletStore';
export {
  hasRepairableWalletFile,
  repairDoubleWrappedWallet,
  repairSucceeded,
  walletFileDiagnosis,
  walletSeedSalvage,
  WALLET_FILE_NAME,
} from './utils/walletFileRepair';
export type {
  WalletFileDiagnosis,
  WalletFileDiagnosisReport,
  WalletFileRepairOutcome,
  WalletFileState,
  WalletSeedSalvage,
} from './utils/walletFileRepair';
export default WalletBackend;
