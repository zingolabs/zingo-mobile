import { ErrorKeyed, errorKeyed } from '@app/AppState';
import RPCModule from '@app/RPCModule';
import { callFfi } from '@app/walletBackend/ffi';
import { RPCMixnetFetchType } from '@app/walletBackend/types/RPCMixnetFetchType';

export type MixnetFetchErrorKey =
  | 'mixnet.error-fetch'
  | 'mixnet.error-fetch-url'
  | 'mixnet.error-fetch-payload';

export type MixnetFetchOutcome =
  | { kind: 'fetched'; status: number; body: string }
  | ErrorKeyed<MixnetFetchErrorKey>;

/** Reads the native answer as a fetch when its status is an integer and its body a string. */
export function parseMixnetFetch(raw: string): MixnetFetchOutcome {
  let fetched: RPCMixnetFetchType;
  try {
    fetched = JSON.parse(raw);
  } catch (error: unknown) {
    return errorKeyed('mixnet.error-fetch-payload', String(error));
  }
  const { status, body } = fetched;
  return typeof status === 'number' &&
    Number.isInteger(status) &&
    typeof body === 'string'
    ? { kind: 'fetched', status, body }
    : errorKeyed('mixnet.error-fetch-payload', raw);
}

/** Sends a GET for one https URL on port 443 over the mixnet, with `timeoutMs` as the deadline of the whole call. */
export async function mixnetFetch(
  url: string,
  timeoutMs: number,
): Promise<MixnetFetchOutcome> {
  const answer = await callFfi(RPCModule.mixnetFetchInfo(url, timeoutMs));
  if (answer.ok) {
    return parseMixnetFetch(answer.value);
  }
  return errorKeyed(
    answer.error.code === 'InvalidInput'
      ? 'mixnet.error-fetch-url'
      : 'mixnet.error-fetch',
    answer.error.message,
  );
}
