import { AppStateStatus } from 'react-native';
import { LaunchingModeEnum } from './enums/LaunchingModeEnum';
import type { WalletType } from '@app/wallet/types';
import { GateFailure } from './types/GateFailure';
import type { WalletErrorInfo } from '@app/wallet/types';
import { ServerStatus } from './types/ServerStatus';
import type { RecoveryEntry } from '@app/services/recoveryWalletInfo';

/** The launch gate's outcome, carried whole so the locked screen renders the reason it was locked for. */
export type BiometricGateOutcome =
  { kind: 'passed' } | { kind: 'declined'; failure: GateFailure };

export default interface AppStateLoading {
  wallet: WalletType;
  // state
  appStateStatus: AppStateStatus;
  actionButtonsDisabled: boolean;
  walletExists: boolean;
  // One field for one outcome: `declined` and its failure travel together,
  // so a locked screen without a reason is unrepresentable.
  biometricGate: BiometricGateOutcome;
  startingApp: boolean;
  firstLaunchingMessage: LaunchingModeEnum;
  /** The card of a previous install's wallets, hidden until the next launch. */
  foundDismissed: boolean;
  /** Every wallet a previous install left in the Keychain, in their order. */
  recoveryEntries: RecoveryEntry[];
  walletError: WalletErrorInfo | null;
  retrying: boolean;
  errorShake: number;
  serverStatus: ServerStatus;
  serverBlockHeight: string;
  // The network Other servers lists.
  // A retry from the error screen worked: its badge shrinks before Home.
  errorResolved: boolean;
}
