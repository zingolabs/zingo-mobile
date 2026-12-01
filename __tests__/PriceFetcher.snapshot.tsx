/**
 * @format
 */
jest.mock('@app/walletBackend', () => ({
  __esModule: true,
  getZecPrice: jest.fn().mockResolvedValue({
    kind: 'error',
    errorKey: 'info.error-price-fetch',
    param: 'refused',
  }),
}));

import 'react-native';
import React from 'react';

import { render } from '@testing-library/react-native';
import PriceFetcher, { PriceTrafficDriver } from '@ui/widgets/PriceFetcher';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import { SelectServerEnum } from '@app/AppState';
import { mockTranslate } from '../__mocks__/dataMocks/mockTranslate';
import { mockInfo } from '../__mocks__/dataMocks/mockInfo';

describe('Component PriceFetcher - test', () => {
  const state = { ...defaultAppContextLoaded };
  state.translate = mockTranslate;
  state.info = mockInfo;
  state.selectServer = SelectServerEnum.auto;
  state.zecPrice = { zecPrice: 33.33, date: 1, currency: 'USD', usd: 33.33 };

  test('PriceFetcher - snapshot', () => {
    const price = render(
      <ContextAppLoadedProvider value={state}>
        <PriceTrafficDriver />
        <PriceFetcher />
      </ContextAppLoadedProvider>,
    );
    expect(price.toJSON()).toMatchSnapshot();
  });
});
