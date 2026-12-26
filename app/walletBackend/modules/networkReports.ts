import { DeviceEventEmitter } from 'react-native';
import { get } from 'lodash';
import { mixnetJournal } from './MixnetJournal';

/** The event Android's network callback sends when the wallet refuses its report. */
export const NETWORK_REPORT_REFUSED_EVENT = 'networkReportRefused';

/** The journal line of a refusal the Android network callback sent. */
export const refusalLine = (refusal: unknown): string =>
  `network report: ${String(get(refusal, 'code'))}: ${String(get(refusal, 'message'))}`;

/** Notes in the Mixnet Doctor's journal each network report from Android the wallet refused. */
export function journalRefusedNetworkReports(): () => void {
  const subscription = DeviceEventEmitter.addListener(
    NETWORK_REPORT_REFUSED_EVENT,
    (refusal: unknown) => mixnetJournal.note('refused', refusalLine(refusal)),
  );
  return () => subscription.remove();
}
