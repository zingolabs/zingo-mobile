import { RPCMixnetIndicatorEnum } from '@app/walletBackend/enums/RPCMixnetIndicatorEnum';
import { MixnetStatusReport } from '@app/walletBackend/transforms/mixnetTransform';
import {
  MixnetTransportView,
  deriveMixnetView,
} from '@app/walletBackend/transforms/mixnetView';
import {
  getMixnetStatus,
  reportNetworkChange,
} from '@app/walletBackend/utils/mixnetUtils';
import { failureCause } from '@app/walletBackend/transforms/mixnetDoctorReport';
import { mixnetJournal } from './MixnetJournal';

export type ReadMixnetStatus = () => Promise<MixnetStatusReport>;

export type ReportNetworkChange = () => Promise<void>;

export const BOOTSTRAP_POLL_MILLIS = 2_000;

export const STEADY_POLL_MILLIS = 10_000;

const OFF_REPORT: MixnetStatusReport = {
  kind: 'status',
  indicator: RPCMixnetIndicatorEnum.off,
  detail: null,
  reconnecting: false,
  indexer: null,
};

type CoordinatorPhase = 'online' | 'offline' | 'stopped';

function isReady(status: MixnetStatusReport): boolean {
  return (
    status.kind === 'status' &&
    status.indicator === RPCMixnetIndicatorEnum.ready
  );
}

/** Polls the wallet's Nym client while the session is connected and publishes each status as a view. */
export class MixnetCoordinator {
  private readonly onChange: (view: MixnetTransportView) => void;
  private readonly readStatus: ReadMixnetStatus;
  private readonly reportChange: ReportNetworkChange;

  private phase: CoordinatorPhase = 'offline';
  private epoch: number = 0;
  private timerID?: ReturnType<typeof setTimeout>;
  private notedStatus: string = '';

  constructor(
    onChange: (view: MixnetTransportView) => void,
    readStatus: ReadMixnetStatus = getMixnetStatus,
    reportChange: ReportNetworkChange = reportNetworkChange,
  ) {
    this.onChange = onChange;
    this.readStatus = readStatus;
    this.reportChange = reportChange;
  }

  /** Starts polling the Nym status for a connected session. */
  async ensureForConnectedSession(): Promise<void> {
    if (this.phase === 'stopped') {
      return;
    }
    this.phase = 'online';
    await this.poll(this.supersede());
  }

  /** Tells the wallet to read the device's interfaces again, which restarts Nym only when the network changed, then polls again. */
  async reenable(): Promise<void> {
    if (this.phase === 'stopped') {
      return;
    }
    mixnetJournal.note('restart', 'network change reported');
    await this.reportChange().catch((thrown: unknown) => {
      mixnetJournal.note('refused', String(thrown));
    });
    await this.ensureForConnectedSession();
  }

  /** Stops polling and publishes the off view of an Offline session. */
  async goOffline(): Promise<void> {
    if (this.phase === 'stopped') {
      return;
    }
    this.phase = 'offline';
    this.supersede();
    mixnetJournal.note('offline', 'the session went offline');
    this.publish(OFF_REPORT);
  }

  stop(): void {
    this.phase = 'stopped';
    this.supersede();
  }

  private supersede(): number {
    if (this.timerID !== undefined) {
      clearTimeout(this.timerID);
      this.timerID = undefined;
    }
    this.epoch += 1;
    return this.epoch;
  }

  private async poll(epoch: number): Promise<void> {
    const status = await this.readStatus();
    if (epoch !== this.epoch || this.phase !== 'online') {
      return;
    }
    this.publish(status);
    this.timerID = setTimeout(
      () => {
        this.timerID = undefined;
        this.poll(epoch);
      },
      isReady(status) ? STEADY_POLL_MILLIS : BOOTSTRAP_POLL_MILLIS,
    );
  }

  private publish(status: MixnetStatusReport): void {
    const text =
      status.kind === 'failure'
        ? failureCause(status.failure)
        : [status.indicator, status.detail].filter(Boolean).join(' ');
    if (text !== this.notedStatus) {
      this.notedStatus = text;
      mixnetJournal.note(
        status.kind === 'status' && status.reconnecting ? 'retry' : 'status',
        text,
      );
    }
    this.onChange(deriveMixnetView(status));
  }
}
