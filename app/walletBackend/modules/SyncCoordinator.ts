/**
 * Drives the wallet sync lifecycle.
 *
 * A single 5 s setInterval (updateTimerID) calls runTaskPromises() which:
 *   1. Adjusts performance level if it drifted from config.
 *   2. Calls fetchSyncPoll() to check whether a sync task is running, and
 *      launches one when none is. The engine runs continuously: it stays at
 *      the chain tip and ends only when stopped or on a failure.
 *   3. If save_required, also fetches all wallet state and persists to disk.
 *
 * Lock flags on this class (refreshSyncLock, fetchSyncStatusLock,
 * fetchSyncPollLock) and on DataService are checked before scheduling
 * new work so no operation is enqueued twice.
 *
 * To add a new periodic task, push it into taskPromises inside runTaskPromises.
 */
import { TotalBalanceClass, GlobalConst } from '@app/AppState';
import RPCModule from '@app/RPCModule';
import { RPCSyncStatusType } from '@app/walletBackend/types/RPCSyncStatusType';
import { RPCSyncPollType } from '@app/walletBackend/types/RPCSyncPollType';
import { scanInProgress } from '@app/walletBackend/utils/syncProgress';
import { launchFailure } from '@app/walletBackend/utils/syncLaunch';
import { RPCPerformanceLevelEnum } from '@app/walletBackend/enums/RPCPerformanceLevelEnum';
import {
  WalletBackendConfig,
  isOffline,
} from '@app/walletBackend/config/WalletBackendConfig';
import { DataService } from './DataService';
import { changeServer, doSave } from '@app/walletBackend/utils/walletUtils';
import { toFfiError } from '@app/walletBackend/ffi';
import {
  spendInFlight,
  stopSyncAndWait,
} from '@app/walletBackend/utils/syncBracket';

/** Whether a sync launch rejection reports a wallet with no indexer. */
export const lacksIndexer = (rejection: unknown): boolean =>
  toFfiError(rejection).code === 'Offline';

/** Whether a poll rejection reports a sync session that ended in failure. */
export const sessionFailed = (rejection: unknown): boolean =>
  ['Sync', 'Panic'].includes(toFfiError(rejection).code);

export class SyncCoordinator {
  config: WalletBackendConfig;
  dataService: DataService;

  updateTimerID?: NodeJS.Timeout;
  timers: NodeJS.Timeout[] = [];

  refreshSyncLock: boolean = false;
  fetchSyncStatusLock: boolean = false;
  fetchSyncPollLock: boolean = false;

  walletConfigPerformanceLevel: RPCPerformanceLevelEnum | undefined;

  constructor(config: WalletBackendConfig, dataService: DataService) {
    this.config = config;
    this.dataService = dataService;
  }

  async configure(): Promise<void> {
    await this.dataService.fetchWalletHeight();
    await this.fetchSyncStatus();
    await this.dataService.fetchTandZandOValueTransfers();
    await this.dataService.fetchAddresses();
    await this.dataService.fetchTotalBalance();
    await this.dataService.fetchInfoAndServerHeight();
    await this.dataService.fetchZingolibVersion();
    await this.dataService.fetchTandZandOMessages();
    await this.dataService.fetchWalletBirthdaySeedUfvk();

    if (!this.updateTimerID) {
      this.updateTimerID = setInterval(() => this.runTaskPromises(), 5 * 1000);
      this.timers.push(this.updateTimerID);
    }

    await this.sanitizeTimers();
  }

  async runTaskPromises(): Promise<void> {
    this.sanitizeTimers();

    if (this.walletConfigPerformanceLevel !== this.config.performanceLevel) {
      const performance = await this.dataService.getConfigWalletPerformance();
      this.walletConfigPerformanceLevel = performance;
      console.log(
        '^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ PERFORMANCE LEVEL',
        performance,
      );
      if (performance !== this.config.performanceLevel) {
        // setConfigWalletToProdProcess rejects on failure (typed FFI errors);
        // the catch owns the error path, and this tick's caller is a
        // setInterval with no rejection handler, so the rejection must be
        // contained here.
        try {
          const setConfigWallet = await RPCModule.setConfigWalletToProdProcess(
            this.config.performanceLevel,
            GlobalConst.minConfirmations.toString(),
          );
          console.log(
            '^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ SET CONFIG WALLET',
            setConfigWallet,
          );
        } catch (error) {
          this.config.onError(`Set wallet to prod error: ${error}`);
        }
        // The seam classifies the trimodal native resolution and contains
        // a rejection as false; this tick has no rejection handler of its
        // own (audit Issue P).
        await doSave();
        const performanceChanged =
          await this.dataService.getConfigWalletPerformance();
        this.walletConfigPerformanceLevel = performanceChanged;
        console.log(
          '^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ PERFORMANCE LEVEL CHANGED',
          performanceChanged,
        );
      }
    }

    const taskPromises: Promise<void>[] = [];

    if (!(await this.dataService.getWalletSaveRequired())) {
      console.log('***************** NOT SAVE REQUIRED: No fetching data');
      taskPromises.push(this.fetchSyncPoll());
    } else {
      if (
        this.dataService.getWalletSaveRequiredLock ||
        this.dataService.fetchWalletHeightLock ||
        this.dataService.fetchInfoAndServerHeightLock ||
        this.dataService.fetchAddressesLock ||
        this.dataService.fetchTotalBalanceLock ||
        this.dataService.fetchTandZandOValueTransfersLock ||
        this.dataService.fetchTandZandOMessagesLock ||
        this.fetchSyncStatusLock ||
        this.fetchSyncPollLock ||
        this.dataService.fetchZingolibVersionLock ||
        this.refreshSyncLock
      ) {
        console.log('***************** LONG TASKS: No fetching data');
        taskPromises.push(this.fetchSyncPoll());
      } else {
        taskPromises.push(this.fetchSyncPoll());
        taskPromises.push(this.dataService.fetchWalletHeight());
        taskPromises.push(this.dataService.fetchInfoAndServerHeight());
        taskPromises.push(this.dataService.fetchAddresses());
        taskPromises.push(this.dataService.fetchTotalBalance());
        taskPromises.push(
          (async () => {
            const start = Date.now();
            await doSave();
            if (Date.now() - start > 4000) {
              console.log(
                '=========================================== > save wallet - ',
                Date.now() - start,
              );
            }
          })(),
        );
        taskPromises.push(this.dataService.fetchTandZandOValueTransfers());
        taskPromises.push(this.dataService.fetchTandZandOMessages());
      }
    }

    await Promise.allSettled(taskPromises);
  }

  /**
   * Stops the engine and waits up to `waitMs` for it to end. Nothing
   * relaunches it until the tick runs again.
   */
  async stopSyncProcess(waitMs: number): Promise<void> {
    await stopSyncAndWait(waitMs, error => {
      console.log(`Critical Error stop sync ${error}`);
      this.config.onError(`Error sync stop: ${error}`);
    });
  }

  async clearTimers(): Promise<void> {
    if (this.updateTimerID) {
      clearInterval(this.updateTimerID);
      this.updateTimerID = undefined;
    }

    while (this.timers.length > 0) {
      const inter = this.timers.pop();
      clearInterval(inter);
    }
  }

  async sanitizeTimers(): Promise<void> {
    const deleted: number[] = [];
    for (let i = 0; i < this.timers.length; i++) {
      if (this.updateTimerID && this.timers[i] === this.updateTimerID) {
        // keep
      } else {
        clearInterval(this.timers[i]);
        deleted.push(i);
      }
    }
    for (let i = 0; i < deleted.length; i++) {
      this.timers.splice(deleted[i], 1);
    }
  }

  async refreshSync(fullRescan?: boolean) {
    // Launching a sync without an indexer is not a blip to retry: zingolib
    // refuses it with `Offline: no indexer configured`, and the 5 s tick
    // turned that refusal into a standing error — 120 of them in ten minutes
    // of field logs (2026-09-24) — plus a persistent-failure signal for a
    // server the user deliberately did not pick.
    if (isOffline(this.config)) {
      return;
    }
    if (this.refreshSyncLock && !fullRescan) {
      return;
    }
    if (spendInFlight() && !fullRescan) {
      return;
    }
    this.refreshSyncLock = true;
    try {
      this.config.keepAwake(true);

      if (fullRescan) {
        this.config.onSyncSession?.({ kind: 'restarted' });
        await this.clearTimers();
        this.config.onValueTransfersChanged([], 0);
        this.config.onMessagesChanged([], 0);
        this.config.onBalanceChanged({
          totalOrchardBalance: 0,
          totalIronwoodBalance: 0,
          totalSaplingBalance: 0,
          totalTransparentBalance: 0,
          confirmedTransparentBalance: 0,
          confirmedOrchardBalance: 0,
          confirmedIronwoodBalance: 0,
          confirmedSaplingBalance: 0,
          totalSpendableBalance: 0,
        } as TotalBalanceClass);
        this.config.onSyncStatusChanged({} as RPCSyncStatusType);

        const start = Date.now();
        const rescanStr: string = await RPCModule.runRescanProcess();
        if (Date.now() - start > 4000) {
          console.log(
            '=========================================== > rescan run command - ',
            Date.now() - start,
          );
        }
        console.log('rescan RUN', rescanStr);
        await this.configure();
      } else {
        const start = Date.now();
        const syncStr: string = await RPCModule.runSyncProcess();
        if (Date.now() - start > 4000) {
          console.log(
            '=========================================== > sync run command - ',
            Date.now() - start,
          );
        }
        console.log('sync RUN', syncStr);
        this.config.onSyncLaunch?.({ kind: 'launched' });
      }
    } catch (error) {
      // runSyncProcess and runRescanProcess reject on failure (typed FFI
      // errors); this catch owns the error path for both.
      const { server } = this.config;
      if (lacksIndexer(error) && server.kind === 'remote') {
        // The wallet opened without an indexer because its server did not
        // answer then (leaving Offline mode on a network that was still
        // coming up). Attach the server again; the next tick syncs. Not an
        // error to record, but it still counts toward a dead server.
        console.log(`sync: no indexer, attaching ${server.uri} again`);
        await changeServer(server.uri);
      } else {
        console.log(`Critical Error sync/rescan run ${error}`);
        this.config.onError(`Error sync/rescan run: ${error}`);
      }
      if (!fullRescan) {
        this.config.onSyncLaunch?.(launchFailure(error));
      }
    } finally {
      this.refreshSyncLock = false;
    }
  }

  async fetchSyncStatus(): Promise<void> {
    if (this.fetchSyncStatusLock) {
      return;
    }
    this.fetchSyncStatusLock = true;
    try {
      const start = Date.now();
      const returnStatus: string = await RPCModule.statusSyncInfo();
      if (Date.now() - start > 4000) {
        console.log(
          '=========================================== > sync status command - ',
          Date.now() - start,
        );
      }
      // statusSyncInfo rejects on failure (typed FFI errors); the catch owns
      // the error path, and the JSON parse below is the structural check.
      let ss = {} as RPCSyncStatusType;
      try {
        ss = await JSON.parse(returnStatus);
      } catch (error) {
        console.log('SYNC STATUS ERROR - PARSE JSON', returnStatus, error);
        this.config.onError(
          `Error sync status parse: ${error} value: ${returnStatus}`,
        );
        return;
      }

      console.log(
        'SYNC STATUS',
        ss.scan_ranges?.length,
        ss.percentage_total_outputs_scanned,
        ss.percentage_total_blocks_scanned,
      );

      // avoiding 0.00, minimum 0.01, maximun 100
      ss.percentage_total_outputs_scanned =
        ss.percentage_total_outputs_scanned &&
        ss.percentage_total_outputs_scanned < 0.01
          ? 0.01
          : ss.percentage_total_outputs_scanned &&
              ss.percentage_total_outputs_scanned > 99.99 &&
              ss.percentage_total_outputs_scanned < 100
            ? 99.99
            : Number(ss.percentage_total_outputs_scanned?.toFixed(2));

      ss.percentage_total_blocks_scanned =
        ss.percentage_total_blocks_scanned &&
        ss.percentage_total_blocks_scanned < 0.01
          ? 0.01
          : ss.percentage_total_blocks_scanned &&
              ss.percentage_total_blocks_scanned > 99.99 &&
              ss.percentage_total_blocks_scanned < 100
            ? 99.99
            : Number(ss.percentage_total_blocks_scanned?.toFixed(2));

      // Close the poll timer if the sync finished(checked via promise above).
      // A status read with no session running leaves the screen as it is.
      if (ss.total_blocks) {
        this.config.keepAwake(scanInProgress(ss));
      }

      this.config.onSyncSession?.({
        kind: 'scanned',
        blocks: ss.total_blocks_scanned ?? 0,
      });
      // store SyncStatus object for a new screen
      this.config.onSyncStatusChanged(ss as RPCSyncStatusType);
    } catch (error) {
      console.log(`Critical Error sync status ${error}`);
      this.config.onError(`Error sync status: ${error}`);
    } finally {
      this.fetchSyncStatusLock = false;
    }
  }

  async fetchSyncPoll(): Promise<void> {
    // Nothing to poll: an Offline session never launched a sync, and the
    // poll's own answer is what asks for one.
    if (isOffline(this.config)) {
      return;
    }
    if (this.fetchSyncPollLock) {
      console.log('***************** SYNC POLL - locked');
      return;
    }
    this.fetchSyncPollLock = true;
    try {
      const start = Date.now();
      const returnPoll: string = await RPCModule.pollSyncInfo();
      if (Date.now() - start > 4000) {
        console.log(
          '=========================================== > sync poll command - ',
          Date.now() - start,
        );
      }
      // pollSyncInfo rejects on failure (typed FFI errors); the catch owns
      // the error path. The remaining checks distinguish the data channel's
      // status prose from its JSON payload, not success from failure.
      if (
        returnPoll.toLowerCase().startsWith('sync task has not been launched')
      ) {
        if (this.config.syncStopped?.()) {
          return;
        }
        console.log('SYNC POLL -> RUN SYNC', returnPoll);
        setTimeout(async () => {
          await this.refreshSync();
        }, 0);
        return;
      }

      // A running engine answers this for its whole continuous session.
      if (returnPoll.toLowerCase().startsWith('sync task is not complete')) {
        console.log('SYNC POLL -> FETCH STATUS', returnPoll);
        setTimeout(async () => {
          await this.fetchSyncStatus();
        }, 0);
        return;
      }

      let sp = {} as RPCSyncPollType;
      try {
        sp = await JSON.parse(returnPoll);
      } catch (error) {
        console.log('SYNC POLL ERROR - PARSE JSON', returnPoll, error);
        this.config.onError(
          `Error sync poll parse: ${error} value: ${returnPoll}`,
        );
        return;
      }

      sp.sync_complete.percentage_total_outputs_scanned =
        sp.sync_complete.percentage_total_outputs_scanned &&
        sp.sync_complete.percentage_total_outputs_scanned < 0.01
          ? 0.01
          : sp.sync_complete.percentage_total_outputs_scanned &&
              sp.sync_complete.percentage_total_outputs_scanned > 99.99 &&
              sp.sync_complete.percentage_total_outputs_scanned < 100
            ? 99.99
            : Number(
                sp.sync_complete.percentage_total_outputs_scanned?.toFixed(2),
              );

      const inR: boolean =
        (sp.sync_complete.percentage_total_outputs_scanned ?? 0) < 100;
      if (!inR) {
        this.config.keepAwake(false);
      } else {
        this.config.keepAwake(true);
      }

      this.config.onSyncSession?.({ kind: 'completed' });
      console.log('SYNC POLL', sp);

      console.log('SYNC POLL -> FETCH STATUS');
      setTimeout(async () => {
        await this.fetchSyncStatus();
      }, 0);
    } catch (error) {
      console.log(`Critical Error sync poll ${error}`);
      this.config.onError(`Error sync poll: ${error}`);
      if (sessionFailed(error)) {
        this.config.onSyncSession?.({
          kind: 'failed',
          error: String(error),
          at: Date.now(),
        });
      }
    } finally {
      this.fetchSyncPollLock = false;
    }
  }
}
