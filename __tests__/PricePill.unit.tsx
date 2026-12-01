import 'react-native';
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import PricePill from '@ui/widgets/PricePill';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import { MASK } from '@ui/widgets/PrivateAmount';

const renderPill = (onPress: () => void, privacy: boolean) =>
  render(
    <ContextAppLoadedProvider
      value={{
        ...defaultAppContextLoaded,
        translate: (k: string) => k,
        zecPrice: {
          zecPrice: 40,
          date: Date.now(),
          currency: 'EUR',
          usd: 50,
        },
      }}
    >
      <PricePill
        price={40}
        currency="EUR"
        priceDate={Date.now()}
        amtZec={2}
        privacy={privacy}
        tint="none"
        amountStyle={{}}
        accessibilityLabel="80 EUR"
        accessibilityHint="settings.select-currency-placeholder"
        onPress={onPress}
      />
    </ContextAppLoadedProvider>,
  );

test('Tests that the price pill opens the currency picker when it is tapped', () => {
  const onPress = jest.fn();
  const view = renderPill(onPress, false);
  fireEvent.press(view.getByTestId('header.pricepill'));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('Tests that the price pill opens the picker and keeps the amount hidden when privacy is on', () => {
  const onPress = jest.fn();
  const view = renderPill(onPress, true);
  fireEvent.press(view.getByTestId('header.pricepill'));
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(
    view.getByText(new RegExp(MASK.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))),
  ).toBeTruthy();
});
