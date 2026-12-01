import { FiatCode } from '@app/price/fiatCurrencies';

export default interface ZecPriceType {
  /** ZEC's price in `currency`. */
  zecPrice: number;
  date: number;
  currency: FiatCode;
  /** ZEC's price in USD, which the swaps read; 0 until one arrives. */
  usd: number;
}
