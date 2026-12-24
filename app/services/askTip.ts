import { nymGrpcCall } from '@app/walletBackend';
import { TipAnswer } from './chainTip';

const ANSWER_TIMEOUT_MS = 90_000;

const GET_LIGHTD_INFO =
  '/cash.z.wallet.sdk.rpc.CompactTxStreamer/GetLightdInfo';

/** Asks `uri` for its tip over the Nym client, unanswered for every failure. */
export const askTip = async (uri: string): Promise<TipAnswer> => {
  const info = await nymGrpcCall(uri, GET_LIGHTD_INFO, '{}', ANSWER_TIMEOUT_MS);
  if (!info.ok) {
    return { kind: 'unanswered', uri };
  }
  const height = Number(JSON.parse(info.value).blockHeight);
  if (!Number.isSafeInteger(height) || height <= 0) {
    return { kind: 'unanswered', uri };
  }
  return { kind: 'answered', uri, height };
};
