import ZecPriceType from './types/ZecPriceType';
import BackgroundType from './types/BackgroundType';
import { TranslateType } from './types/TranslateType';
import NetInfoType from './types/NetInfoType';
import BackgroundErrorType from './types/BackgroundErrorType';
import ServerType from './types/ServerType';

import { LanguageEnum } from './enums/LanguageEnum';
import { SelectServerEnum } from './enums/SelectServerEnum';
import { SnackbarDurationEnum } from './enums/SnackbarDurationEnum';
import { BlockExplorerEnum } from './enums/BlockExplorerEnum';
import { ChainNameEnum } from './enums/ChainNameEnum';
import { FiatCode } from '@app/price/fiatCurrencies';
import type { WalletErrorInfo } from '@app/wallet/types';
import { ServerStatus } from './types/ServerStatus';
import ServerUrisType from './types/ServerUrisType';
import type { RecoveryEntry } from '@app/services/recoveryWalletInfo';
import type { BiometricGateOutcome } from './AppStateLoading';

// Asks the Server screen whether leaving it needs a confirmation first.
export type BackGuard = { current: (() => boolean) | null };

export default interface AppContextLoading extends OnboardingContext {
  // context
  netInfo: NetInfoType;
  zecPrice: ZecPriceType;
  translate: (key: string) => TranslateType;
  backgroundSyncInfo: BackgroundType;
  backgroundError: BackgroundErrorType;
  setBackgroundError: (title: string, error: string) => void;
  readOnly: boolean;
  orchardPool: boolean;
  saplingPool: boolean;
  transparentPool: boolean;
  addLastSnackbar: (message: string, duration?: SnackbarDurationEnum) => void;
  zingolibVersion: string;
  setPrivacyOption: (value: boolean) => Promise<void>;
  setFiatCurrencyOption: (value: FiatCode) => Promise<void>;

  // context settings
  server: ServerType;
  language: LanguageEnum;
  privacy: boolean;
  fiatCurrency: FiatCode;
  biometrics: boolean;
  selectServer: SelectServerEnum;
  blockExplorer: BlockExplorerEnum;
}

// The onboarding stage: what its screens show and what they run. The
// provider owns the wallet backend and the stage's navigation.
export interface OnboardingContext {
  // The boot gate's outcome; the lock screen shows why it was locked.
  biometricGate: BiometricGateOutcome;
  retryGate: () => void;
  // A wallet that exists is being opened by a new version of the app.
  updating: boolean;
  busy: boolean;
  walletExists: boolean;
  recoveryEntries: RecoveryEntry[];
  /** Imports the chosen wallets of a previous install and opens the first. */
  importAllRecovery: (entries: RecoveryEntry[]) => void;
  /** The card of a previous install's wallets, hidden until the next launch. */
  foundDismissed: boolean;
  dismissFound: () => void;
  // The saved phrase outlived an uninstall.
  freshInstall: boolean;
  walletError: WalletErrorInfo | null;
  /** From the error screen: opens another wallet on the device, on the Wallets sheet. */
  openOtherWallet: () => void;
  // A retry worked: the error badge shrinks before the wallet opens.
  errorResolved: boolean;
  retrying: boolean;
  // Changes on every failed retry; the error icon shakes once per change.
  errorShake: number;
  serverStatus: ServerStatus;
  serverBlockHeight: string;
  // uri → latency in ms, null when the server did not answer the probe.
  serverLatencies: Record<string, number | null>;
  /** The block each probed server gave, 0 when it gave none. */
  serverHeights: Record<string, number>;
  // chain → servers under Other servers; absent until its list has loaded.
  serverLists: Record<string, ServerUrisType[]>;
  serverBackGuard: BackGuard;
  // `origin` is the screen the import started from; a failure returns there.
  openServer: (chain?: ChainNameEnum) => void;
  closeServer: () => void;
  /** What back does on the onboarding step in front: Android's back, iOS's edge swipe. */
  stepBack: () => boolean;
  openCurrentWallet: () => void;
  createNewWallet: () => void;
  getwalletToRestore: () => void;
  retryOpenWallet: () => void;
  /** Creates the named wallet again from the server error screen. */
  retryCreateWallet: (name: string) => void;
  // The hold-to-delete sheet, then the import or the create.
  switchToWalletChain: (chain: ChainNameEnum) => void;
  chooseAutomatic: (chain: ChainNameEnum) => Promise<void>;
  pickServer: (server: ServerUrisType) => Promise<void>;
  saveCustomServer: (chain: ChainNameEnum, uri: string) => Promise<boolean>;
  setOffline: (on: boolean, chain: ChainNameEnum) => Promise<void>;
  probeServers: (chain: ChainNameEnum) => Promise<void>;
  listServers: (chain: ChainNameEnum) => Promise<void>;
  serverUnreachable: () => void;
  serversFor: (chain: ChainNameEnum) => ServerUrisType[];
  doRestore: (seedUfvk: string, birthday: number) => Promise<void>;
  /** The name step's go: the first wallet made, or imported, with its name. */
  nameNewWallet: (from: 'create' | 'seed' | 'key', name: string) => void;
}
