import { ValueTransferKindEnum } from '@app/AppState';
import type { ValueTransferType } from '@app/AppState';
import { RPCValueTransfersStatusEnum } from '@app/walletBackend/enums/RPCValueTransfersStatusEnum';
import {
  SwapDirectionEnum,
  SwapStatusEnum,
  formatAmountForDisplay,
  isRefunding,
  providerShortLabel,
} from '@app/swap';
import type { SwapRecordType } from '@app/swap';
import { formatAmount } from '@app/utils/formatAmount';
import { isMemoLeg } from '@screens/Swap/swapLegs';
import { transferStatus } from '@app/utils/transferStatus';
import { poolTitleKey } from '@screens/Pools/poolTitleKey';

type Translate = (key: string) => string;

/** How a row's figures are coloured: arriving value in green, failure muted. */
export type RowTone = 'default' | 'positive' | 'muted';
/** A state word before the date: in flight, refunded in amber, failed in red, expired in grey. */
export type RowState = {
  text: string;
  tone: 'default' | 'warning' | 'danger' | 'muted';
};

export type RowText = {
  title: string;
  /** The title is an address, drawn in mono. */
  titleMono: boolean;
  /** What the title names, which privacy masks: a contact or an address. */
  titleHides?: 'name' | 'address';
  state?: RowState;
  line: string;
  /** An amount after the line, masked with the figures. */
  lineAmount?: string;
  top: string;
  topTone: RowTone;
  /** The top amount struck through: what an expired swap would have got. */
  topStrike?: boolean;
  bottom: string;
};

const MINUTE_MS = 60_000;

/** "Just now", "12 min ago" within the hour, the day after that. */
export function shortWhen(
  timeMs: number,
  nowMs: number,
  t: Translate,
  formatDay: (ms: number) => string,
): string {
  const minutes = Math.round((nowMs - timeMs) / MINUTE_MS);
  if (minutes < 1) {
    return t('history.just-now');
  }
  if (minutes < 60) {
    return `${minutes} ${t('history.min-ago')}`;
  }
  return formatDay(timeMs);
}

/** A row names an address by its first and last 6 characters, as the prototype. */
const shortAddress = (address: string): string =>
  address.length > 15 ? `${address.slice(0, 6)}…${address.slice(-6)}` : address;

/**
 * A transfer's row: what it was, when, and the ZEC with its dollars. A
 * transfer that failed, whatever its kind (a send, a shield, a send to
 * oneself), or was rejected, reads its amount struck through in grey. Until
 * it is confirmed, or once it failed, the state word its detail shows comes
 * before the time and stands for the rest of the line.
 */
export function transferRowText(
  args: Parameters<typeof transferRowTextOf>[0],
): RowText {
  const text = transferRowTextOf(args);
  const status = transferStatus(args.vt, args.t);
  const stated: RowText =
    status.tone === 'accent'
      ? text
      : {
          ...text,
          state: {
            text: status.text,
            tone: status.tone === 'danger' ? 'danger' : 'warning',
          },
          line: args.when,
        };
  return args.vt.status === RPCValueTransfersStatusEnum.failed ||
    args.vt.kind === ValueTransferKindEnum.Rejection
    ? { ...stated, topTone: 'muted', topStrike: true }
    : stated;
}

function transferRowTextOf(args: {
  vt: ValueTransferType;
  when: string;
  currency: string;
  usd: string;
  t: Translate;
  /** The contact the address belongs to, which names the row instead of the address. */
  contactName?: string;
}): RowText {
  const { vt, when, currency, usd, t, contactName } = args;
  const failed = vt.status === RPCValueTransfersStatusEnum.failed;
  const amount = `${formatAmount(vt.amount)} ${currency}`;
  const base = { bottom: usd, titleMono: false };
  switch (vt.kind) {
    case ValueTransferKindEnum.Sent:
      return {
        ...base,
        title: contactName
          ? contactName
          : vt.address
            ? shortAddress(vt.address)
            : t('history.sent'),
        titleMono: !contactName && !!vt.address,
        titleHides: contactName ? 'name' : vt.address ? 'address' : undefined,
        line: `${t('history.sent')} · ${when}`,
        top: `−${amount}`,
        topTone: failed ? 'muted' : 'default',
      };
    case ValueTransferKindEnum.Received:
      return {
        ...base,
        title: t('history.received'),
        line: when,
        top: `+${amount}`,
        topTone: failed ? 'muted' : 'positive',
      };
    case ValueTransferKindEnum.Shield:
      return {
        ...base,
        title: t('history.shield'),
        /** The pool the funds went to, as the detail shows it: Ironwood now, Orchard before NU6.3. */
        line: vt.poolType
          ? `${t('history.shield-line').replace('{pool}', t(poolTitleKey(vt.poolType)))} · ${when}`
          : when,
        top: amount,
        topTone: failed ? 'muted' : 'default',
      };
    default:
      return {
        ...base,
        title: t(
          vt.kind === ValueTransferKindEnum.SendToSelf
            ? 'history.sendtoself'
            : vt.kind === ValueTransferKindEnum.MemoToSelf
              ? 'history.memotoself'
              : vt.kind === ValueTransferKindEnum.Migration
                ? 'history.migration'
                : vt.kind === ValueTransferKindEnum.Rejection
                  ? 'history.rejection'
                  : vt.kind === ValueTransferKindEnum.TexDeshield
                    ? 'history.texdeshield'
                    : 'history.swap',
        ).trim(),
        line: when,
        top: amount,
        topTone: failed ? 'muted' : 'default',
      };
  }
}

const tickerOf = (asset: SwapRecordType['sellAsset']): string =>
  asset.ticker ?? asset.symbol;

/**
 * A swap's row: what it got on top, what left under it. A refund shows what
 * it cost and what came back; a swap still moving says where it stands. A
 * sale that reached a saved contact is titled with the contact's name.
 */
export function swapRowText(args: {
  record: SwapRecordType;
  when: string;
  t: Translate;
  /** The address book's name for where a finished sale went. */
  contactName?: string;
}): RowText {
  const { record, when, t, contactName } = args;
  const sell = record.direction === SwapDirectionEnum.Outbound;
  const sellSym = tickerOf(record.sellAsset);
  const getSym = tickerOf(record.receiveAsset);
  const other = sell ? getSym : sellSym;
  const sold = `${formatAmountForDisplay(record.sellAmountHumanDecimal)} ${sellSym}`;
  const got = formatAmountForDisplay(
    record.actualReceiveAmount ?? record.expectedReceiveAmount,
  );
  const line = `${providerShortLabel(record.provider)} · ${when}`;
  /** Both coins in the swap's order, what goes out → what comes in. */
  const pair = (key: string) =>
    t(key).replace('{from}', sellSym).replace('{to}', getSym);
  const toward = pair('history.swap-pair');
  const base = { titleMono: false, line };

  switch (record.status) {
    case SwapStatusEnum.Completed:
      return {
        ...base,
        ...(sell && contactName
          ? {
              title: contactName,
              titleHides: 'name',
              line: `${t('history.swapped-to')} ${other} · ${line}`,
            }
          : {
              title: pair('history.swapped-pair'),
            }),
        top: `+${got} ${getSym}`,
        topTone: 'positive',
        bottom: `−${sold}`,
      };
    case SwapStatusEnum.Refunded: {
      const back = record.refundInfo?.refundedAmountText;
      const cost =
        back !== undefined
          ? parseFloat(record.sellAmountHumanDecimal) - parseFloat(back)
          : NaN;
      return {
        ...base,
        title: toward,
        state: { text: t('history.state-refunded'), tone: 'warning' },
        top: Number.isFinite(cost) ? `−${formatAmount(cost)} ${sellSym}` : sold,
        topTone: 'default',
        bottom:
          back !== undefined
            ? `${t('history.refund-back')} ${formatAmountForDisplay(back)} ${sellSym}`
            : '',
      };
    }
    case SwapStatusEnum.Expired:
      return {
        ...base,
        title: toward,
        state: { text: t('history.state-expired'), tone: 'muted' },
        top: `+${got} ${getSym}`,
        topTone: 'muted',
        topStrike: true,
        bottom: t('history.swap-not-sent').replace('{amount}', sold),
      };
    case SwapStatusEnum.Failed:
      return {
        ...base,
        title: toward,
        state: { text: t('history.state-failed'), tone: 'danger' },
        top: sold,
        topTone: 'muted',
        topStrike: true,
        bottom: '',
      };
    default:
      if (isRefunding(record)) {
        return {
          ...base,
          title: toward,
          state: { text: t('history.state-refunding'), tone: 'warning' },
          top: sold,
          topTone: 'default',
          bottom: t('history.going-back'),
        };
      }
      return {
        ...base,
        title: toward,
        state: {
          text: t(
            record.status === SwapStatusEnum.AwaitingExternalDeposit ||
              record.status === SwapStatusEnum.PendingDeposit
              ? 'history.state-awaiting-deposit'
              : !sell && record.status === SwapStatusEnum.Pending
                ? 'history.state-payment-detected'
                : 'history.state-swapping',
          ),
          tone: 'warning',
        },
        top: `≈ ${got} ${getSym}`,
        topTone: 'default',
        bottom: `−${sold}`,
      };
  }
}

/** Whether a swap row's icon is the clock of a swap still moving. */
export function swapInFlight(record: SwapRecordType): boolean {
  return (
    record.status !== SwapStatusEnum.Completed &&
    record.status !== SwapStatusEnum.Refunded &&
    record.status !== SwapStatusEnum.Failed &&
    record.status !== SwapStatusEnum.Expired
  );
}

/** A swap's Zcash transaction as it reads folded under the swap. */
export function legRowText(args: {
  vt: ValueTransferType;
  time: string;
  currency: string;
  usd: string;
  t: Translate;
}): RowText {
  const { vt, time, currency, usd, t } = args;
  const received = vt.kind === ValueTransferKindEnum.Received;
  const fee =
    vt.fee && vt.fee > 0
      ? ` · ${t('history.fee')} ${formatAmount(vt.fee)} ${currency}`
      : '';
  if (isMemoLeg(vt)) {
    return {
      title: t('history.memo-sent'),
      titleMono: false,
      line: time,
      lineAmount: fee,
      top: `${formatAmount(vt.amount)} ${currency}`,
      topTone: 'muted',
      bottom: '',
    };
  }
  return {
    title: t(received ? 'history.received' : 'history.sent').trim(),
    titleMono: false,
    line: time,
    lineAmount: fee,
    top: `${received ? '+' : '−'}${formatAmount(vt.amount)} ${currency}`,
    topTone: received ? 'positive' : 'default',
    bottom: usd,
  };
}
