/**
 * Fetches all wallet state from RPCModule and pushes updates via config callbacks.
 *
 * Each public method is guarded by a boolean lock (e.g. fetchTotalBalanceLock)
 * so that concurrent calls from the SyncCoordinator timer loop are safely
 * dropped rather than queued. SyncCoordinator reads these lock flags to decide
 * whether to skip a polling cycle entirely.
 *
 * A failed fetch reports through onError and is not retried here: the next
 * tick asks again. Retrying on the spot looped without pause on an error that
 * persists.
 */
import {
  TotalBalanceClass,
  InfoType,
  ChainNameEnum,
  CurrencyNameEnum,
  AddressKindEnum,
  GlobalConst,
  ValueTransferType,
  UnifiedAddressClass,
  TransparentAddressClass,
  foldBlockSpacing,
} from '@app/AppState';
import {
  noteHeights,
  resetFreshness,
} from '@app/walletBackend/utils/syncFreshness';
import {
  describeRanges,
  pendingRanges,
} from '@app/walletBackend/utils/scanPending';
import RPCModule from '@app/RPCModule';
import { RPCUnifiedAddressType } from '@app/walletBackend/types/RPCUnifiedAddressType';
import { RPCBalancesType } from '@app/walletBackend/types/RPCBalancesType';
import { RPCInfoType } from '@app/walletBackend/types/RPCInfoType';
import { RPCWalletHeight } from '@app/walletBackend/types/RPCWalletHeightType';
import { RPCValueTransfersType } from '@app/walletBackend/types/RPCValueTransfersType';
import { RPCValueTransferType } from '@app/walletBackend/types/RPCValueTransferType';
import { RPCTransparentAddressType } from '@app/walletBackend/types/RPCTransparentAddressType';
import { RPCSpendablebalanceType } from '@app/walletBackend/types/RPCSpendablebalanceType';
import { RPCWalletSaveRequiredType } from '@app/walletBackend/types/RPCWalletSaveRequiredType';
import { RPCConfigWalletPerformanceType } from '@app/walletBackend/types/RPCConfigWalletPerformanceType';
import { RPCPerformanceLevelEnum } from '@app/walletBackend/enums/RPCPerformanceLevelEnum';
import { RPCWalletVersionType } from '@app/walletBackend/types/RPCWalletVersionType';
import {
  WalletBackendConfig,
  isOffline,
} from '@app/walletBackend/config/WalletBackendConfig';
import { transformValueTransfer } from '@app/walletBackend/transforms/valueTransferTransform';
import { fetchWallet } from '@app/walletBackend/utils/walletUtils';
import { knownTip } from '@app/walletBackend/utils/knownTip';

// The info a session publishes when no server answered.
function emptyInfo(): InfoType {
  return {
    latestBlock: 0,
    serverUri: '',
    version: '',
  } as InfoType;
}

export class DataService {
  config: WalletBackendConfig;

  lastWalletBlockHeight: number = 0;
  lastServerBlockHeight: number = 0;
  /** The tip the published lists counted their confirmations at. */
  listTip: { kind: 'none' } | { kind: 'at'; tip: number } = { kind: 'none' };
  /** The last spendable balance zingolib gave above 0, or with nothing left to scan. */
  spendableAtTip: { kind: 'none' } | { kind: 'read'; zats: number } = {
    kind: 'none',
  };
  walletBirthday: number = 0;

  // Block-spacing observation: the last (height, wall-clock) pair a server
  // reading moved from, and the EMA the samples fold into. Null until two
  // readings at different heights land.
  blockTimeBaseHeight: number = 0;
  blockTimeBaseMs: number = 0;
  secondsPerBlock: number | null = null;

  fetchWalletHeightLock: boolean = false;
  fetchWalletBirthdaySeedUfvkLock: boolean = false;
  /** The raised-birthday notice shows once per wallet open, however often configure runs. */
  birthdayAdjustedNoticed: boolean = false;
  fetchInfoAndServerHeightLock: boolean = false;
  fetchTandZandOValueTransfersLock: boolean = false;
  /**
   * A fetch asked for while one ran. That one may have read the list before
   * the change it is asked for (a send that just went out), so another
   * follows it instead of the ask being dropped.
   */
  fetchTandZandOValueTransfersAgain: boolean = false;
  fetchTandZandOMessagesLock: boolean = false;
  fetchTotalBalanceLock: boolean = false;
  fetchAddressesLock: boolean = false;
  fetchZingolibVersionLock: boolean = false;
  getWalletSaveRequiredLock: boolean = false;
  /** Moves on each time the timers stop: a read begun before drops its answer, which may be another wallet's. */
  private epoch: number = 0;

  constructor(config: WalletBackendConfig) {
    this.config = config;
    // The freshness store is module state: a new wallet starts from nothing.
    resetFreshness();
  }

  /** Drops the answers of every read already under way. */
  retire(): void {
    this.epoch += 1;
  }

  async fetchTotalBalance() {
    if (this.fetchTotalBalanceLock) {
      return;
    }
    this.fetchTotalBalanceLock = true;
    const epoch = this.epoch;
    try {
      const start = Date.now();
      const spendableStr: string =
        await RPCModule.getSpendableBalanceTotalInfo();
      const pending = await pendingRanges();
      if (Date.now() - start > 4000) {
        console.log(
          '=========================================== > spendable balance - ',
          Date.now() - start,
        );
      }
      let spendableJSON: RPCSpendablebalanceType =
        {} as RPCSpendablebalanceType;
      if (spendableStr) {
        spendableJSON = await JSON.parse(spendableStr);
      } else {
        console.log('Internal Error spendable balance');
      }

      const start2 = Date.now();
      const balanceStr: string = await RPCModule.getBalanceInfo();
      if (Date.now() - start2 > 4000) {
        console.log(
          '=========================================== > balance - ',
          Date.now() - start2,
        );
      }
      if (!balanceStr) {
        console.log('Internal Error balance');
        return;
      }
      const balanceJSON: RPCBalancesType = await JSON.parse(balanceStr);
      if (epoch !== this.epoch) {
        return;
      }
      const readZats: number = spendableJSON.spendable_balance || 0;
      const shownZats: number = this.spendableShown(
        readZats,
        pending.length > 0,
      );
      console.log(
        'SPENDABLE',
        `wallet ${this.lastWalletBlockHeight} server ${this.lastServerBlockHeight}`,
        `left ${describeRanges(pending)}`,
        readZats > 0 ? 'read above 0' : shownZats > 0 ? '0 held' : '0 shown',
      );

      const balance: TotalBalanceClass = {
        totalOrchardBalance: (balanceJSON.total_orchard_balance || 0) / 10 ** 8,
        totalIronwoodBalance:
          (balanceJSON.total_ironwood_balance || 0) / 10 ** 8,
        totalSaplingBalance: (balanceJSON.total_sapling_balance || 0) / 10 ** 8,
        totalTransparentBalance:
          (balanceJSON.total_transparent_balance || 0) / 10 ** 8,
        confirmedOrchardBalance:
          (balanceJSON.confirmed_orchard_balance || 0) / 10 ** 8,
        confirmedIronwoodBalance:
          (balanceJSON.confirmed_ironwood_balance || 0) / 10 ** 8,
        confirmedSaplingBalance:
          (balanceJSON.confirmed_sapling_balance || 0) / 10 ** 8,
        confirmedTransparentBalance:
          (balanceJSON.confirmed_transparent_balance || 0) / 10 ** 8,
        totalSpendableBalance: shownZats / 10 ** 8,
      };
      this.config.onBalanceChanged(balance);
    } catch (error) {
      console.log(`Critical Error balances ${error}`);
      this.config.onError(`Error balance: ${error}`);
    } finally {
      this.fetchTotalBalanceLock = false;
    }
  }

  async fetchAddresses() {
    if (this.fetchAddressesLock) {
      return;
    }
    this.fetchAddressesLock = true;
    const epoch = this.epoch;
    try {
      const start = Date.now();
      const unifiedAddressesStr: string =
        await RPCModule.getUnifiedAddressesInfo();
      if (Date.now() - start > 4000) {
        console.log(
          '=========================================== > addresses unified - ',
          Date.now() - start,
        );
      }
      // The routed getters reject on failure, so error handling lives in
      // the owning catch; a resolved value is data, never inspected for
      // an error sentinel (zingo-mobile#1151).
      if (!unifiedAddressesStr) {
        console.log('Internal Error addresses');
        return;
      }
      const unifiedAddressesJSON: RPCUnifiedAddressType[] =
        (await JSON.parse(unifiedAddressesStr)) || [];

      const start2 = Date.now();
      const transparentAddressStr: string =
        await RPCModule.getTransparentAddressesInfo();
      if (Date.now() - start2 > 4000) {
        console.log(
          '=========================================== > addresses transparent - ',
          Date.now() - start2,
        );
      }
      if (!transparentAddressStr) {
        console.log('Internal Error addresses');
        return;
      }
      const transparentAddressesJSON: RPCTransparentAddressType[] =
        (await JSON.parse(transparentAddressStr)) || [];
      if (epoch !== this.epoch) {
        return;
      }

      const allAddresses: (UnifiedAddressClass | TransparentAddressClass)[] =
        [];

      unifiedAddressesJSON &&
        unifiedAddressesJSON.forEach((u: RPCUnifiedAddressType) => {
          allAddresses.push(
            new UnifiedAddressClass(
              u.address_index,
              u.encoded_address,
              AddressKindEnum.u,
              u.has_orchard,
              u.has_sapling,
              u.has_transparent,
            ),
          );
        });

      transparentAddressesJSON &&
        transparentAddressesJSON.forEach((u: RPCTransparentAddressType) => {
          allAddresses.push(
            new TransparentAddressClass(
              u.address_index,
              u.encoded_address,
              AddressKindEnum.t,
              u.scope,
            ),
          );
        });

      this.config.onAddressesChanged(allAddresses);
    } catch (error) {
      console.log(`Critical Error addresses ${error}`);
      this.config.onError(`Error addresses: ${error}`);
    } finally {
      this.fetchAddressesLock = false;
    }
  }

  async fetchWalletHeight(): Promise<void> {
    if (this.fetchWalletHeightLock) {
      return;
    }
    this.fetchWalletHeightLock = true;
    const epoch = this.epoch;
    try {
      const start = Date.now();
      const heightStr: string = await RPCModule.getLatestBlockWalletInfo();
      if (Date.now() - start > 4000) {
        console.log(
          '=========================================== > wallet height - ',
          Date.now() - start,
        );
      }
      if (!heightStr) {
        console.log('Internal Error wallet height');
        return;
      }
      const heightJSON: RPCWalletHeight = await JSON.parse(heightStr);
      if (epoch !== this.epoch) {
        return;
      }
      this.lastWalletBlockHeight = heightJSON.height;
      noteHeights(
        this.lastWalletBlockHeight,
        this.lastServerBlockHeight,
        Date.now(),
      );
    } catch (error) {
      console.log(`Critical Error wallet height ${error}`);
      this.config.onError(`Error wallet height: ${error}`);
    } finally {
      this.fetchWalletHeightLock = false;
    }
    await this.followTip();
  }

  /**
   * The spendable balance to show: the one just read, unless it is a 0 read
   * while zingolib still has blocks to scan, whose notes count as possibly spent
   * until the scan ends; that 0 shows the last reading instead.
   */
  private spendableShown(zats: number, pending: boolean): number {
    const scanning =
      pending ||
      (this.lastWalletBlockHeight > 0 &&
        this.lastServerBlockHeight > this.lastWalletBlockHeight);
    if (zats > 0 || !scanning) {
      this.spendableAtTip = { kind: 'read', zats };
      return zats;
    }
    return this.spendableAtTip.kind === 'read' ? this.spendableAtTip.zats : 0;
  }

  /** Counts the lists again once the known tip moved from the one they were counted at. */
  private async followTip(): Promise<void> {
    if (
      this.listTip.kind === 'none' ||
      this.listTip.tip ===
        knownTip(this.lastServerBlockHeight, this.lastWalletBlockHeight)
    ) {
      return;
    }
    await this.fetchTandZandOValueTransfers();
    await this.fetchTandZandOMessages();
  }

  private publishNoServerInfo(): void {
    this.config.onInfoChanged(emptyInfo());
    this.lastServerBlockHeight = 0;
  }

  async fetchInfoAndServerHeight(): Promise<void> {
    if (this.fetchInfoAndServerHeightLock) {
      return;
    }
    this.fetchInfoAndServerHeightLock = true;
    const epoch = this.epoch;
    try {
      // No server, no info. The empty shape is what an unreadable answer
      // already publishes; rejecting instead would reach the catch and report
      // an error on every tick.
      if (isOffline(this.config)) {
        this.publishNoServerInfo();
        return;
      }
      const start = Date.now();
      const infoStr: string = await RPCModule.infoServerInfo();
      if (Date.now() - start > 4000) {
        console.log(
          '=========================================== > info - ',
          Date.now() - start,
        );
      }
      // infoServerInfo rejects on failure (typed FFI errors); the catch owns
      // the error path, so a resolved value is data. Only an empty resolution
      // — a programming error — is classified here.
      if (!infoStr) {
        console.log('Internal Error info & server block height');
        this.publishNoServerInfo();
        return;
      }

      const infoJSON: RPCInfoType = await JSON.parse(infoStr);
      if (epoch !== this.epoch) {
        return;
      }

      const info: InfoType = {
        chainName: infoJSON.chain_name,
        latestBlock: infoJSON.latest_block_height,
        serverUri: infoJSON.server_uri || '',
        version: `${infoJSON.vendor}/${infoJSON.git_commit ? infoJSON.git_commit.substring(0, 6) : ''}/${
          infoJSON.version
        }`,
        currencyName:
          infoJSON.chain_name === ChainNameEnum.mainChainName
            ? CurrencyNameEnum.ZEC
            : CurrencyNameEnum.TAZ,
        // `?? null` collapses both "no activation scheduled" (null) and "older
        // native lib that doesn't report it" (undefined) into the same
        // not-yet-active answer.
        ironwoodActivationHeight: infoJSON.ironwood_activation_height ?? null,
      };

      this.observeBlockSpacing(info.latestBlock, Date.now());
      if (this.secondsPerBlock !== null) {
        info.secondsPerBlock = this.secondsPerBlock;
      }

      this.config.onInfoChanged(info);
      this.lastServerBlockHeight = info.latestBlock;
      noteHeights(
        this.lastWalletBlockHeight,
        this.lastServerBlockHeight,
        Date.now(),
      );
    } catch (error) {
      console.log(`Critical Error info & server block height ${error}`);
      this.config.onError(`Error info: ${error}`);
    } finally {
      this.fetchInfoAndServerHeightLock = false;
    }
    await this.followTip();
  }

  // One sample per height change: the wall-clock gap since the last reading
  // that moved, divided by how many blocks it moved. A rewound tip (server
  // restart) just re-bases; foldBlockSpacing rejects artifact samples (staged
  // jumps, paused miners) but the base advances regardless, so one artifact
  // never pollutes the next sample.
  private observeBlockSpacing(height: number, nowMs: number): void {
    if (height <= 0) {
      return;
    }
    if (this.blockTimeBaseHeight === 0 || height < this.blockTimeBaseHeight) {
      this.blockTimeBaseHeight = height;
      this.blockTimeBaseMs = nowMs;
      return;
    }
    if (height === this.blockTimeBaseHeight) {
      return;
    }
    const sample =
      (nowMs - this.blockTimeBaseMs) /
      1000 /
      (height - this.blockTimeBaseHeight);
    this.blockTimeBaseHeight = height;
    this.blockTimeBaseMs = nowMs;
    this.secondsPerBlock = foldBlockSpacing(this.secondsPerBlock, sample);
  }

  async fetchZingolibVersion(): Promise<void> {
    if (this.fetchZingolibVersionLock) {
      return;
    }
    this.fetchZingolibVersionLock = true;
    try {
      const start = Date.now();
      let zingolibStr: string = await RPCModule.getVersionInfo();
      if (Date.now() - start > 4000) {
        console.log(
          '=========================================== > zingolib version - ',
          Date.now() - start,
        );
      }
      if (!zingolibStr) {
        console.log('Internal Error zingolib version');
        zingolibStr = GlobalConst.zingolibNone;
      }

      this.config.onZingolibVersionChanged(zingolibStr);
    } catch (error) {
      console.log(`Critical Error zingolib version ${error}`);
      this.config.onError(`Error zingolib version: ${error}`);
      // The version display still needs a value when the FFI rejects.
      this.config.onZingolibVersionChanged(GlobalConst.zingolibError);
    } finally {
      this.fetchZingolibVersionLock = false;
    }
  }

  async fetchWalletBirthdaySeedUfvk(): Promise<void> {
    if (this.fetchWalletBirthdaySeedUfvkLock) {
      return;
    }
    this.fetchWalletBirthdaySeedUfvkLock = true;
    const epoch = this.epoch;
    try {
      const wallet = await fetchWallet(this.config.readOnly);

      if (wallet && epoch === this.epoch) {
        this.walletBirthday = wallet.birthday;
        this.config.onBirthdayChanged(wallet.birthday || 0);
        if (wallet.birthdayAdjustedFrom && !this.birthdayAdjustedNoticed) {
          this.birthdayAdjustedNoticed = true;
          this.config.onBirthdayAdjusted(wallet.birthday);
        }
      }
    } catch (error) {
      console.log(`Critical Error wallet birthday ${error}`);
      this.config.onError(`Error wallet birthday: ${error}`);
    } finally {
      this.fetchWalletBirthdaySeedUfvkLock = false;
    }
  }

  // History waits for the first value-transfer publication, and the list is
  // a wallet-local read. A failed height request keeps the last known height
  // and lets the list publish. The transform falls back to the wallet height.
  private async fetchServerHeight() {
    const { server } = this.config;
    if (server.kind === 'offline') {
      this.lastServerBlockHeight = 0;
      return;
    }
    try {
      const start = Date.now();
      const heightStr: string = await RPCModule.getLatestBlockServerInfo(
        server.uri,
      );
      if (Date.now() - start > 4000) {
        console.log(
          '=========================================== > server height - ',
          Date.now() - start,
        );
      }
      if (heightStr) {
        this.lastServerBlockHeight = Number(heightStr);
        this.config.onServerAnswer?.(server.uri, {
          kind: 'answered',
          latencyMs: Date.now() - start,
          height: Number(heightStr),
        });
      } else {
        console.log('Internal Error server height');
      }
    } catch (error) {
      this.config.onError(`Error server height: ${error}`);
      this.config.onServerAnswer?.(server.uri, {
        kind: 'failed',
        error: String(error),
      });
    }
  }

  async fetchTandZandOValueTransfers(): Promise<void> {
    if (this.fetchTandZandOValueTransfersLock) {
      this.fetchTandZandOValueTransfersAgain = true;
      return;
    }
    this.fetchTandZandOValueTransfersLock = true;
    const epoch = this.epoch;
    try {
      await this.fetchServerHeight();

      const start2 = Date.now();
      const valueTransfersStr: string = await RPCModule.getValueTransfersList();
      if (Date.now() - start2 > 4000) {
        console.log(
          '=========================================== > value transfers - ',
          Date.now() - start2,
        );
      }
      if (!valueTransfersStr) {
        console.log('Internal Error value transfers');
        return;
      }
      const valueTransfersJSON: RPCValueTransfersType =
        await JSON.parse(valueTransfersStr);
      if (epoch !== this.epoch) {
        return;
      }

      const vtList: ValueTransferType[] =
        valueTransfersJSON?.value_transfers?.map((vt: RPCValueTransferType) => {
          const result = transformValueTransfer(
            vt,
            this.lastServerBlockHeight,
            this.lastWalletBlockHeight,
          );
          if (vt.txid.startsWith('xxxxxxxxx')) {
            console.log('server', this.lastServerBlockHeight);
            console.log('wallet', this.lastWalletBlockHeight);
            console.log('valuetransfer zingolib: ', vt);
            console.log('valuetransfer zingo', result);
            console.log('--------------------------------------------------');
          }
          return result;
        }) ?? [];

      this.listTip = {
        kind: 'at',
        tip: knownTip(this.lastServerBlockHeight, this.lastWalletBlockHeight),
      };
      this.config.onValueTransfersChanged(vtList, vtList.length);
    } catch (error) {
      console.log(`Critical Error value transfers ${error}`);
      this.config.onError(`Error value transfers: ${error}`);
    } finally {
      this.fetchTandZandOValueTransfersLock = false;
    }
    if (this.fetchTandZandOValueTransfersAgain) {
      this.fetchTandZandOValueTransfersAgain = false;
      await this.fetchTandZandOValueTransfers();
    }
  }

  async fetchTandZandOMessages() {
    if (this.fetchTandZandOMessagesLock) {
      return;
    }
    this.fetchTandZandOMessagesLock = true;
    const epoch = this.epoch;
    try {
      const start = Date.now();
      const messagesStr: string = await RPCModule.getMessagesInfo('');
      if (Date.now() - start > 4000) {
        console.log(
          '=========================================== > messages - ',
          Date.now() - start,
        );
      }
      if (!messagesStr) {
        console.log('Internal Error value transfers messages');
        return;
      }
      const messagesJSON: RPCValueTransfersType = await JSON.parse(messagesStr);
      if (epoch !== this.epoch) {
        return;
      }

      const mList: ValueTransferType[] =
        messagesJSON?.value_transfers?.map((m: RPCValueTransferType) => {
          const result = transformValueTransfer(
            m,
            this.lastServerBlockHeight,
            this.lastWalletBlockHeight,
          );
          if (m.txid.startsWith('xxxxxxxxx')) {
            console.log('valuetransfer messages zingolib: ', m);
            console.log('valuetransfer messages zingo', result);
            console.log('--------------------------------------------------');
          }
          return result;
        }) ?? [];

      this.config.onMessagesChanged(mList, mList.length);
    } catch (error) {
      console.log(`Critical Error value transfers messages ${error}`);
      this.config.onError(`Error value transfers messages: ${error}`);
    } finally {
      this.fetchTandZandOMessagesLock = false;
    }
  }

  async getWalletSaveRequired(): Promise<boolean> {
    if (this.getWalletSaveRequiredLock) {
      return false;
    }
    this.getWalletSaveRequiredLock = true;
    try {
      const start = Date.now();
      const walletSaveRequiredStr: string =
        await RPCModule.getWalletSaveRequiredInfo();
      if (Date.now() - start > 4000) {
        console.log(
          '=========================================== > wallet save required - ',
          Date.now() - start,
        );
      }
      if (!walletSaveRequiredStr) {
        console.log('Internal Error wallet save required');
        return false;
      }
      const walletSaveRequiredJSON: RPCWalletSaveRequiredType =
        await JSON.parse(walletSaveRequiredStr);

      return walletSaveRequiredJSON.save_required;
    } catch (error) {
      console.log(`Critical Error wallet save required ${error}`);
      this.config.onError(`Error wallet save required: ${error}`);
      return false;
    } finally {
      this.getWalletSaveRequiredLock = false;
    }
  }

  async getConfigWalletPerformance(): Promise<
    RPCPerformanceLevelEnum | undefined
  > {
    try {
      const start = Date.now();
      const configWalletPerformanceStr: string =
        await RPCModule.getConfigWalletPerformanceInfo();
      if (Date.now() - start > 4000) {
        console.log(
          '=========================================== > wallet config performance - ',
          Date.now() - start,
        );
      }
      if (!configWalletPerformanceStr) {
        console.log('Internal Error wallet config performance');
        return;
      }
      const configWalletPerformanceJSON: RPCConfigWalletPerformanceType =
        await JSON.parse(configWalletPerformanceStr);

      return configWalletPerformanceJSON.performance_level;
    } catch (error) {
      console.log(`Critical Error wallet config performance ${error}`);
      this.config.onError(`Error wallet config performance: ${error}`);
      return;
    }
  }

  async getWalletVersion(): Promise<number | undefined> {
    try {
      const start = Date.now();
      const walletVersionStr: string = await RPCModule.getWalletVersionInfo();
      if (Date.now() - start > 4000) {
        console.log(
          '=========================================== > wallet version - ',
          Date.now() - start,
        );
      }
      if (!walletVersionStr) {
        console.log('Internal Error wallet version');
        return;
      }
      const walletVersionJSON: RPCWalletVersionType =
        await JSON.parse(walletVersionStr);

      return walletVersionJSON.read_version;
    } catch (error) {
      console.log(`Critical Error wallet version ${error}`);
      this.config.onError(`Error wallet version: ${error}`);
      return;
    }
  }
}
