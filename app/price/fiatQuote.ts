import { ChainNameEnum, ServerType, ZecPriceType } from '@app/AppState';
import Utils from '@app/utils';
import { formatFiat } from '@app/utils/formatAmount';
import { getNumberFormatSettings } from 'react-native-localize';
import { FiatCode, fiatFigure } from './fiatCurrencies';

/** How many units of `currency` one US dollar buys. */
export type UsdRate = { currency: FiatCode; perUsd: number };

const IN_USD: UsdRate = { currency: 'USD', perUsd: 1 };

/** The rate a live USD value is shown at: the ratio of the two current ZEC prices, 0 while either is missing. */
export const usdRate = (zecPrice: ZecPriceType): UsdRate =>
  zecPrice.currency === 'USD'
    ? IN_USD
    : {
        currency: zecPrice.currency,
        perUsd:
          zecPrice.zecPrice > 0 && zecPrice.usd > 0
            ? zecPrice.zecPrice / zecPrice.usd
            : 0,
      };

/** A live USD value written in the rate's currency, or its dashes while the rate is missing. */
export const formatFromUsd = (usd: number, rate: UsdRate): string =>
  rate.perUsd > 0
    ? formatFiat(usd * rate.perUsd, rate.currency)
    : fiatFigure(
        rate.currency,
        '-' + getNumberFormatSettings().decimalSeparator + '--',
      );

/** Tells whether past transactions show fiat: zingolib keeps their price in USD only. */
export const showsPastFiat = (zecPrice: ZecPriceType): boolean =>
  zecPrice.currency === 'USD';

export type FiatQuote =
  | { kind: 'quote'; price: number; date: number; currency: FiatCode }
  | { kind: 'none' };

/** Reports whether a remote server on the main chain admits a fiat price. */
export const fiatEligible = (
  server: ServerType,
  chainName: ChainNameEnum,
): boolean =>
  server.kind === 'remote' && chainName === ChainNameEnum.mainChainName;

/** Resolves the fetched price the UI converts with, or none when no conversion applies. */
export const fiatQuote = (
  zecPrice: ZecPriceType,
  server: ServerType,
  chainName: ChainNameEnum,
): FiatQuote =>
  fiatEligible(server, chainName) && zecPrice.zecPrice > 0 && zecPrice.date > 0
    ? {
        kind: 'quote',
        price: zecPrice.zecPrice,
        date: zecPrice.date,
        currency: zecPrice.currency,
      }
    : { kind: 'none' };

const convert = (
  text: string,
  price: number,
  rate: (amount: number, price: number) => number,
  decimals: number,
): string => {
  const amount = Utils.parseStringLocaleToNumberFloat(text);
  return text && !isNaN(amount) && price > 0
    ? Utils.parseNumberFloatToStringLocale(rate(amount, price), decimals)
    : '';
};

/** Converts a locale ZEC amount to locale fiat text at two decimals, or '' when either input is unusable. */
export const toFiatText = (zecText: string, price: number): string =>
  convert(zecText, price, (zec, usd) => zec * usd, 2);

/** Converts a locale fiat amount to locale ZEC text at eight decimals, or '' when either input is unusable. */
export const toZecText = (fiatText: string, price: number): string =>
  convert(fiatText, price, (fiat, usd) => fiat / usd, 8);
