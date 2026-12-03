/* eslint-disable react-native/no-inline-styles */
import React, { useState, useEffect } from 'react';
import { Text, View, TextStyle } from 'react-native';
import { useTheme, fontScaleBody } from '@app/theme';
import Pressable from '@ui/primitives/Pressable';
import { getNumberFormatSettings } from 'react-native-localize';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';

import { formatFiat } from '@app/utils/formatAmount';
import { FiatCode, fiatFigure } from '@app/price/fiatCurrencies';
import { usePriceHealth } from './priceFetcherStore';
import { useTimedReveal } from '@app/hooks/useTimedReveal';
import { MASK } from '@ui/widgets/PrivateAmount';

/** The fiat beside a ZEC amount, at ZecAmount's default size. */
const AMOUNT_SIZE = 20;

type CurrencyAmountProps = {
  /** ZEC's price in `currency`. */
  price?: number;
  currency: FiatCode;
  amtZec?: number;
  style?: TextStyle;
  privacy?: boolean;
  selectable?: boolean;
  // The live price's date: a conversion older than the stale threshold
  // dims. Omit for historical conversions, which never dim.
  priceDate?: number;
  // Overrides the color the price's health gives, as a warning does.
  color?: string;
  // Tints the amount for the direction of the last price move.
  tint?: PriceTint;
  /** Whether a tap shows a hidden amount; off where the tap belongs to a container. */
  reveals?: boolean;
};

export type PriceTint = 'none' | 'up' | 'down';

const TINT_MS = 500;

// The amount eases to green or red for the direction of a price move.
const TintedText: React.FunctionComponent<{
  tint: PriceTint;
  base: string;
  style?: TextStyle;
  selectable?: boolean;
  children: string;
}> = ({ tint, base, style, selectable, children }) => {
  const { colors } = useTheme();
  const up = colors.fgPriceUp;
  const down = colors.fgPriceDown;
  const tinted = useAnimatedStyle(() => ({
    color: withTiming(tint === 'up' ? up : tint === 'down' ? down : base, {
      duration: TINT_MS,
      reduceMotion: ReduceMotion.Never,
    }),
  }));
  return (
    <Animated.Text
      maxFontSizeMultiplier={fontScaleBody}
      textBreakStrategy="simple"
      style={[
        {
          color: base,
          fontSize: AMOUNT_SIZE,
          fontWeight: '700',
          fontVariant: ['tabular-nums'],
          ...style,
        },
        tinted,
      ]}
      selectable={selectable}
    >
      {children}
    </Animated.Text>
  );
};

const CurrencyAmount: React.FunctionComponent<CurrencyAmountProps> = ({
  price,
  currency,
  style,
  amtZec,
  privacy,
  selectable,
  priceDate,
  color,
  tint,
  reveals = true,
}) => {
  const { visible, reveal } = useTimedReveal(!!privacy);
  const privacyHigh: boolean = !visible;
  const [currencyString, setCurrencyString] = useState<string>('');
  const { colors } = useTheme();
  const { decimalSeparator } = getNumberFormatSettings();
  // A live conversion whose price never arrived (priceDate 0) mutes like
  // a stale one, matching the ring beside it; historical conversions
  // omit priceDate and never dim.
  const health = usePriceHealth(priceDate);
  const baseColor =
    color ?? (health === 'live' ? colors.fgDefault : colors.fgMuted);

  useEffect(() => {
    var currencyStr;

    if (
      typeof price === 'undefined' ||
      typeof amtZec === 'undefined' ||
      price <= 0
    ) {
      currencyStr = fiatFigure(currency, '-' + decimalSeparator + '--');
    } else {
      currencyStr = formatFiat(price * amtZec, currency);
      if (currencyStr === formatFiat(0, currency) && amtZec > 0) {
        currencyStr = '< ' + formatFiat(0.01, currency);
      }
    }
    setCurrencyString(currencyStr);
  }, [amtZec, currency, decimalSeparator, price]);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
      <Pressable
        kind="link"
        disabled={!privacyHigh || !reveals}
        onPress={reveal}
      >
        <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
          {privacyHigh ? (
            <Text
              maxFontSizeMultiplier={fontScaleBody}
              textBreakStrategy="simple"
              style={{
                color: baseColor,
                fontSize: AMOUNT_SIZE,
                fontWeight: '700',
                ...style,
              }}
            >
              {fiatFigure(currency, MASK)}
            </Text>
          ) : tint ? (
            <TintedText
              tint={tint}
              base={baseColor}
              style={style}
              selectable={selectable}
            >
              {currencyString}
            </TintedText>
          ) : (
            <Text
              maxFontSizeMultiplier={fontScaleBody}
              textBreakStrategy="simple"
              style={{
                color: baseColor,
                fontSize: AMOUNT_SIZE,
                fontWeight: '700',
                ...style,
              }}
              selectable={selectable}
            >
              {currencyString}
            </Text>
          )}
        </View>
      </Pressable>
    </View>
  );
};

export default CurrencyAmount;
