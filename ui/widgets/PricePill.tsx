/* eslint-disable react-native/no-inline-styles */
import React from 'react';
import { TextStyle, View } from 'react-native';
import { useTheme, iconSizeSm, radiusPill, space4, space12 } from '@app/theme';
import { FiatCode } from '@app/price/fiatCurrencies';
import Pressable from '@ui/primitives/Pressable';
import QuoteRefreshOutline from '@ui/primitives/QuoteRefreshOutline';
import { ChevronDown } from '@ui/primitives/Icons/Chevron';
import CurrencyAmount, { PriceTint } from '@ui/widgets/CurrencyAmount';
import { usePriceRing } from '@ui/widgets/PriceFetcher';

type PricePillProps = {
  price: number;
  currency: FiatCode;
  priceDate: number;
  amtZec: number;
  privacy: boolean;
  tint: PriceTint;
  amountStyle: TextStyle;
  accessibilityLabel: string;
  accessibilityHint: string;
  onPress: () => void;
};

/** The fiat value in a pill whose edge counts down to the next price; a tap opens the currency picker. */
const PricePill: React.FunctionComponent<PricePillProps> = ({
  price,
  currency,
  priceDate,
  amtZec,
  privacy,
  tint,
  amountStyle,
  accessibilityLabel,
  accessibilityHint,
  onPress,
}) => {
  const { colors } = useTheme();
  const ring = usePriceRing();
  const edge =
    tint === 'up'
      ? colors.fgPriceUp
      : tint === 'down'
        ? colors.fgPriceDown
        : ring.muted
          ? colors.borderMuted
          : colors.fgMuted;

  return (
    <Pressable
      kind="button"
      testID="header.pricepill"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
    >
      <QuoteRefreshOutline
        testID="pricefetcher.ring"
        color={edge}
        fetchColor={tint === 'none' ? colors.fgAccent : edge}
        trackColor={colors.bgMutedSubtle}
        durationMs={ring.cadenceMs}
        resetKey={ring.resetKey}
        startProgress={ring.elapsedFraction}
        fetching={ring.fetching}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space4,
            paddingHorizontal: space12,
            paddingVertical: space4,
            borderRadius: radiusPill,
            backgroundColor: colors.bgSurface,
          }}
        >
          <CurrencyAmount
            currency={currency}
            style={amountStyle}
            priceDate={priceDate}
            price={price}
            amtZec={amtZec}
            privacy={privacy}
            tint={tint}
            reveals={false}
          />
          <ChevronDown size={iconSizeSm} color={colors.fgMuted} />
        </View>
      </QuoteRefreshOutline>
    </Pressable>
  );
};

export default PricePill;
