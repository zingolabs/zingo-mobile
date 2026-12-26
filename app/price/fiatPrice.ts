import { get } from 'lodash';
import { ErrorKeyed, errorKeyed } from '@app/AppState';
import { NYM_MAX_BODY, nymGet } from '@app/walletBackend/utils/nymRequest';
import { FiatCode } from './fiatCurrencies';

export type FiatPriceOutcome =
  { kind: 'fiatPrice'; price: number } | ErrorKeyed<'info.error-price-fetch'>;

/** Each source gets this long, inside the price store's own 30 s bound. */
const SOURCE_TIMEOUT_MS = 25_000;

type Source = {
  url: (currency: FiatCode) => string;
  read: (body: unknown, currency: FiatCode) => unknown;
};

const SOURCES: ReadonlyArray<Source> = [
  {
    url: currency =>
      `https://api.coingecko.com/api/v3/simple/price?ids=zcash&vs_currencies=${currency.toLowerCase()}`,
    read: (body, currency) => get(body, ['zcash', currency.toLowerCase()]),
  },
  {
    url: currency => `https://api.coinbase.com/v2/prices/ZEC-${currency}/spot`,
    read: (body, currency) =>
      get(body, ['data', 'currency']) === currency
        ? Number(get(body, ['data', 'amount']))
        : undefined,
  },
];

type SourceAnswer = { kind: 'price'; price: number } | { kind: 'none' };

const NONE: SourceAnswer = { kind: 'none' };

/** Reads one source's answer as a price when it is a positive, finite number. */
export function readFiatPrice(
  source: number,
  status: number,
  body: string,
  currency: FiatCode,
): SourceAnswer {
  if (status < 200 || status > 299) {
    return NONE;
  }
  try {
    const price = SOURCES[source].read(JSON.parse(body), currency);
    return typeof price === 'number' && Number.isFinite(price) && price > 0
      ? { kind: 'price', price }
      : NONE;
  } catch {
    return NONE;
  }
}

/** Asks one source for ZEC's price in `currency` over Nym. */
async function ask(source: number, currency: FiatCode): Promise<SourceAnswer> {
  const answer = await nymGet(SOURCES[source].url(currency), {
    timeoutMs: SOURCE_TIMEOUT_MS,
    maxBody: NYM_MAX_BODY,
  });
  return answer.kind === 'answered'
    ? readFiatPrice(
        source,
        answer.status,
        answer.body.toString('utf8'),
        currency,
      )
    : NONE;
}

/** Fetches ZEC's price in `currency` from CoinGecko and Coinbase over Nym, keeping the first valid answer. */
export function fetchFiatPrice(currency: FiatCode): Promise<FiatPriceOutcome> {
  return new Promise(resolve => {
    let pending = SOURCES.length;
    SOURCES.forEach((_source, index) => {
      ask(index, currency).then(answer => {
        pending -= 1;
        if (answer.kind === 'price') {
          resolve({ kind: 'fiatPrice', price: answer.price });
        } else if (pending === 0) {
          resolve(errorKeyed('info.error-price-fetch', currency));
        }
      });
    });
  });
}
