import { uniq } from 'lodash';

/** The currencies the ZEC price can be shown in: the ECB reference set, RUB and ARS. */
export const FIAT_CODES = [
  'USD',
  'EUR',
  'GBP',
  'JPY',
  'CHF',
  'AUD',
  'CAD',
  'NZD',
  'CNY',
  'HKD',
  'SGD',
  'INR',
  'KRW',
  'IDR',
  'MYR',
  'PHP',
  'THB',
  'ILS',
  'TRY',
  'ZAR',
  'BRL',
  'MXN',
  'ARS',
  'RUB',
  'PLN',
  'CZK',
  'HUF',
  'RON',
  'SEK',
  'NOK',
  'DKK',
  'ISK',
] as const;

export type FiatCode = (typeof FIAT_CODES)[number];

export const DEFAULT_FIAT: FiatCode = 'USD';

/** The listed currencies of the device's region, in its order, then every other listed one. */
export const fiatsFor = (
  deviceCurrencies: ReadonlyArray<string>,
): { recommended: FiatCode[]; rest: FiatCode[] } => {
  const recommended = uniq(deviceCurrencies).filter(isFiatCode);
  return {
    recommended,
    rest: FIAT_CODES.filter(code => !recommended.includes(code)),
  };
};

/** Tells whether a stored value names one of the listed currencies. */
export const isFiatCode = (code: unknown): code is FiatCode =>
  FIAT_CODES.some(listed => listed === code);

/** The sign written before a figure, for the currencies whose sign no other listed currency shares. */
const SIGNS: Partial<Record<FiatCode, string>> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  INR: '₹',
  KRW: '₩',
  ILS: '₪',
  TRY: '₺',
  RUB: '₽',
  THB: '฿',
  PHP: '₱',
  BRL: 'R$',
};

/** The sign written before a figure in `currency`, or '' when it is written with its code. */
export const fiatSign = (currency: FiatCode): string => SIGNS[currency] ?? '';

/** Writes a figure in `currency`: its sign before it, or its code after it when the sign is shared. */
export const fiatFigure = (currency: FiatCode, figure: string): string => {
  const sign = SIGNS[currency];
  return sign ? `${sign}${figure}` : `${figure} ${currency}`;
};

/** The label a picker shows for `currency`, with its sign when it has one. */
export const fiatLabel = (currency: FiatCode, name: string): string => {
  const sign = SIGNS[currency];
  return sign ? `${currency} — ${name} (${sign})` : `${currency} — ${name}`;
};
