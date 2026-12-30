import { SendJsonToTypeType, ServerType } from '@app/AppState';
import { WalletBackendConfig, isOffline } from './config/WalletBackendConfig';
import { DataService } from './modules/DataService';
import { MixnetCoordinator } from './modules/MixnetCoordinator';
import { SyncCoordinator } from './modules/SyncCoordinator';
import {
  SwapDepositArgs,
  TransactionService,
} from './modules/TransactionService';

// Wires the sub-services together and exposes one API to LoadedApp.
export default class WalletBackend {
  private config: WalletBackendConfig;
  private dataService: DataService;
  private syncCoordinator: SyncCoordinator;
  private transactionService: TransactionService;
  private mixnetCoordinator: MixnetCoordinator;
  private mixnetOnline: boolean = false;
  private networkDown: boolean = false;

  constructor(config: WalletBackendConfig) {
    this.config = config;
    this.dataService = new DataService(config);
    this.syncCoordinator = new SyncCoordinator(config, this.dataService);
    this.mixnetCoordinator = new MixnetCoordinator(config.onMixnetViewChanged);
    this.transactionService = new TransactionService(
      config,
      this.syncCoordinator,
    );
  }

  async configure() {
    if (this.config.mixnetSupported) {
      await this.followConnectivity();
    }
    return this.syncCoordinator.configure();
  }

  private async followConnectivity(): Promise<void> {
    if (!isOffline(this.config) && !this.networkDown) {
      if (!this.mixnetOnline) {
        this.mixnetOnline = true;
        this.mixnetCoordinator.ensureForConnectedSession();
      }
      return;
    }
    this.mixnetOnline = false;
    this.mixnetCoordinator.goOffline();
  }
  /** Stops the timers and drops the reads under way, whose answers may belong to the wallet being left. */
  async clearTimers() {
    this.dataService.retire();
    return this.syncCoordinator.clearTimers();
  }
  async stopSyncProcess(waitMs: number) {
    return this.syncCoordinator.stopSyncProcess(waitMs);
  }
  async refreshSync(fullRescan?: boolean) {
    return this.syncCoordinator.refreshSync(fullRescan);
  }

  async fetchInfoAndServerHeight() {
    return this.dataService.fetchInfoAndServerHeight();
  }
  async fetchTandZandOValueTransfers() {
    return this.dataService.fetchTandZandOValueTransfers();
  }
  async fetchTandZandOMessages() {
    return this.dataService.fetchTandZandOMessages();
  }

  async sendTransaction(
    sendJson: Array<SendJsonToTypeType>,
    sendAll: boolean = false,
  ): Promise<string> {
    return this.transactionService.sendTransaction(sendJson, sendAll);
  }

  async sendSwapDeposit(args: SwapDepositArgs) {
    return this.transactionService.sendSwapDeposit(args);
  }

  async resumeSwapDeposit() {
    return this.transactionService.resumeSwapDeposit();
  }

  /** Follows the device's network and reports its return, which restarts Nym when the network changed. */
  async networkChanged(connected: boolean) {
    const returned = connected && this.networkDown;
    this.networkDown = !connected;
    if (!this.config.mixnetSupported) {
      return;
    }
    if (returned && !isOffline(this.config)) {
      this.mixnetOnline = true;
      return this.mixnetCoordinator.reenable();
    }
    await this.followConnectivity();
  }

  async reenableMixnet() {
    if (isOffline(this.config) || this.networkDown) {
      return this.mixnetCoordinator.goOffline();
    }
    return this.mixnetCoordinator.reenable();
  }
  /** Polls the new client of a reopened wallet. */
  walletReopened() {
    if (this.config.mixnetSupported && this.mixnetOnline) {
      this.mixnetCoordinator.reenable();
    }
  }
  stopMixnetPolling() {
    this.mixnetCoordinator.stop();
  }

  async getWalletVersion() {
    return this.dataService.getWalletVersion();
  }

  setInSend(value: boolean) {
    this.transactionService.setInSend(value);
  }
  getInSend() {
    return this.transactionService.getInSend();
  }

  setReadOnly(value: boolean) {
    this.config.readOnly = value;
  }
  getReadOnly() {
    return this.config.readOnly;
  }

  // Mutates the shared config so every sub-service reads the new server.
  setServer(server: ServerType) {
    this.config.server = server;
  }
}
