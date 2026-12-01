jest.mock('@app/walletBackend', () => ({
  __esModule: true,
  getZecPrice: jest.fn(),
}));
jest.mock('@app/price/fiatPrice', () => ({
  fetchFiatPrice: jest.fn(),
}));

import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import { PriceTrafficDriver } from '@ui/widgets/PriceFetcher';
import { priceFetcherStore } from '@ui/widgets/priceFetcherStore';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import { SelectServerEnum } from '@app/AppState';
import { mockInfo } from '../__mocks__/dataMocks/mockInfo';
import { getZecPrice } from '@app/walletBackend';
import { fetchFiatPrice } from '@app/price/fiatPrice';
import { FiatCode } from '@app/price/fiatCurrencies';
import { mockZecQuote } from '../__mocks__/dataMocks/mockZecPriceOutcome';
import { MixnetTransportView } from '@app/walletBackend/transforms/mixnetView';

const usd = getZecPrice as jest.MockedFunction<typeof getZecPrice>;
const fiat = fetchFiatPrice as jest.MockedFunction<typeof fetchFiatPrice>;

const READY_VIEW: MixnetTransportView = {
  kind: 'transport',
  statusKey: 'mixnet.status.ready',
  socks5Addr: '127.0.0.1:1080',
  narration: null,
  sendBlocked: false,
  recovery: 'none',
  reconnecting: false,
};

const driver = (
  fiatCurrency: FiatCode,
  setZecPrice: (p: number, d: number, u: number) => void,
) => (
  <ContextAppLoadedProvider
    value={{
      ...defaultAppContextLoaded,
      translate: (k: string) => k,
      info: mockInfo,
      selectServer: SelectServerEnum.auto,
      mixnetView: READY_VIEW,
      fiatCurrency,
      setZecPrice,
    }}
  >
    <PriceTrafficDriver />
  </ContextAppLoadedProvider>
);

beforeEach(() => {
  usd.mockReset();
  fiat.mockReset();
  priceFetcherStore.resetForTests();
});

test('Tests that the price comes from the mixnet sources with the USD price beside it when the currency is not USD', async () => {
  usd.mockResolvedValue(mockZecQuote);
  fiat.mockResolvedValue({ kind: 'fiatPrice', price: 31 });
  const setZecPrice = jest.fn();

  render(driver('EUR', setZecPrice));

  await waitFor(() =>
    expect(setZecPrice).toHaveBeenCalledWith(31, expect.any(Number), 42),
  );
  expect(fiat).toHaveBeenCalledWith('EUR');
});

test('Tests that only zingolib is asked when the currency is USD', async () => {
  usd.mockResolvedValue(mockZecQuote);
  const setZecPrice = jest.fn();

  render(driver('USD', setZecPrice));

  await waitFor(() =>
    expect(setZecPrice).toHaveBeenCalledWith(42, expect.any(Number), 42),
  );
  expect(fiat).not.toHaveBeenCalled();
});

test('Tests that the new currency is fetched at once when the user changes it', async () => {
  usd.mockResolvedValue(mockZecQuote);
  fiat.mockResolvedValue({ kind: 'fiatPrice', price: 31 });
  const setZecPrice = jest.fn();

  const view = render(driver('EUR', setZecPrice));
  await waitFor(() => expect(fiat).toHaveBeenCalledWith('EUR'));

  fiat.mockResolvedValue({ kind: 'fiatPrice', price: 27 });
  view.rerender(driver('GBP', setZecPrice));

  await waitFor(() =>
    expect(setZecPrice).toHaveBeenCalledWith(27, expect.any(Number), 42),
  );
  expect(fiat).toHaveBeenLastCalledWith('GBP');
});

test('Tests that the attempt fails when the mixnet sources give no price', async () => {
  usd.mockResolvedValue(mockZecQuote);
  fiat.mockResolvedValue({
    kind: 'error',
    errorKey: 'info.error-price-fetch',
    param: 'EUR',
  });
  const setZecPrice = jest.fn();

  render(driver('EUR', setZecPrice));

  await waitFor(() => expect(fiat).toHaveBeenCalledTimes(2));
  expect(setZecPrice).not.toHaveBeenCalled();
});
