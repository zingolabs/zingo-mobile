import { Buffer } from 'buffer';
import { get } from 'lodash';
import RPCModule from '@app/RPCModule';
import { FfiError, FfiResult, callFfi } from '@app/walletBackend/ffi';

/** The bounds of one request: the deadline of the whole call and the largest body accepted. */
export type NymLimits = { timeoutMs: number; maxBody: number };

/** A host's answer over Nym, or the typed reason there was none. */
export type NymAnswer =
  | { kind: 'answered'; status: number; body: Buffer }
  | { kind: 'failed'; error: FfiError };

/** The default largest body: 1 MiB, the bound zingolib puts on its own price fetch. */
export const NYM_MAX_BODY = 1024 * 1024;

const failed = (message: string): NymAnswer => ({
  kind: 'failed',
  error: { code: 'Unknown', message },
});

/** Reads the bridge's answer when its status is an integer and its body base64 text. */
export function parseNymAnswer(raw: string): NymAnswer {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error: unknown) {
    return failed(String(error));
  }
  const status: unknown = get(parsed, 'status');
  const body: unknown = get(parsed, 'body');
  return typeof status === 'number' &&
    Number.isInteger(status) &&
    typeof body === 'string'
    ? { kind: 'answered', status, body: Buffer.from(body, 'base64') }
    : failed(raw);
}

const answerOf = (result: FfiResult<string>): NymAnswer =>
  result.ok
    ? parseNymAnswer(result.value)
    : { kind: 'failed', error: result.error };

/** Sends a GET for one https URL over Nym, so the host never sees this device's IP. */
export async function nymGet(
  url: string,
  limits: NymLimits,
): Promise<NymAnswer> {
  return answerOf(
    await callFfi(
      RPCModule.nymHttpGet(
        url,
        String(limits.timeoutMs),
        String(limits.maxBody),
      ),
    ),
  );
}

/** Sends a POST of a UTF-8 body to one https URL over Nym. */
export async function nymPost(
  url: string,
  body: string,
  contentType: string,
  limits: NymLimits,
): Promise<NymAnswer> {
  return answerOf(
    await callFfi(
      RPCModule.nymHttpPost(
        url,
        body,
        contentType,
        String(limits.timeoutMs),
        String(limits.maxBody),
      ),
    ),
  );
}

/** Makes one unary lightwallet call to a server over Nym, request and answer in proto3 JSON. */
export async function nymGrpc(
  serverUri: string,
  method: string,
  requestJson: string,
  timeoutMs: number,
): Promise<FfiResult<string>> {
  return callFfi(
    RPCModule.nymGrpcCall(serverUri, method, requestJson, String(timeoutMs)),
  );
}
