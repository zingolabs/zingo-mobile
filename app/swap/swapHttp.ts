import { NymAnswer, nymGet } from '@app/walletBackend/utils/nymRequest';

export type SwapHttpResponse = {
  ok: boolean;
  status: number;
  text: string;
  /** The `Retry-After` header, when the response carried one. */
  retryAfter?: string | null;
};

/**
 * Hosts reached straight from the device. SwapKit needs its `x-api-key`
 * header and answers its quota with `Retry-After`, and zingolib's requests
 * over Nym carry no headers either way (zingolib#3481).
 */
const DIRECT_HOSTS: ReadonlySet<string> = new Set(['api.swapkit.dev']);

/** The largest answer read over Nym: Midgard's action pages are the biggest. */
const SWAP_MAX_BODY = 4 * 1024 * 1024;

type SwapHttpArgs = {
  url: string;
  method: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  timeoutMs: number;
};

const isDirect = (url: string): boolean => {
  try {
    return DIRECT_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
};

/** Sends a GET over Nym, failing as a network error when Nym gives no answer, and refuses a POST, which no host over Nym takes. */
async function overNym(args: SwapHttpArgs): Promise<SwapHttpResponse> {
  if (args.method === 'POST') {
    throw new Error(`swapHttp: ${args.url} takes no POST over Nym`);
  }
  const answer: NymAnswer = await nymGet(args.url, {
    timeoutMs: args.timeoutMs,
    maxBody: SWAP_MAX_BODY,
  });
  if (answer.kind === 'failed') {
    throw new Error(`${answer.error.code}: ${answer.error.message}`);
  }
  return {
    ok: answer.status >= 200 && answer.status <= 299,
    status: answer.status,
    text: answer.body.toString('utf8'),
  };
}

/** Sends the request from the device, with its headers and an `AbortController` deadline. */
async function direct(args: SwapHttpArgs): Promise<SwapHttpResponse> {
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), args.timeoutMs);
  try {
    const response = await fetch(args.url, {
      method: args.method,
      headers: args.headers,
      body: args.body,
      signal: controller.signal,
    });
    return {
      ok: response.ok,
      status: response.status,
      text: await response.text(),
      retryAfter: response.headers.get('retry-after'),
    };
  } finally {
    clearTimeout(deadline);
  }
}

/**
 * One HTTP request for the swap layer, over Nym unless its host needs headers.
 *
 * A provider that stops answering fails inside `timeoutMs` as a network error
 * instead of holding a quote open. Answers with the status, the body and, from
 * a direct host, `Retry-After`, which are the parts of a response the callers read.
 */
export async function swapHttpRequest(
  args: SwapHttpArgs,
): Promise<SwapHttpResponse> {
  return isDirect(args.url) ? direct(args) : overNym(args);
}
