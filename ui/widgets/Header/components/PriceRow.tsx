/* geometry-gap: DESIGN.md known gap */
/* eslint-disable react-native/no-inline-styles */
import React from 'react';
import { Image, View, ViewStyle } from 'react-native';
import { radiusMd, useTheme } from '@app/theme';

import { ServerType, TranslateType } from '@app/AppState';
import { fiatQuote } from '@app/price/fiatQuote';
import InfoType from '@app/AppState/types/InfoType';
import ZecPriceType from '@app/AppState/types/ZecPriceType';
import BoldText from '@ui/primitives/BoldText';
import CurrencyAmount from '@ui/widgets/CurrencyAmount';
import FadeText from '@ui/primitives/FadeText';

const zcashLogo = require('../../../../assets/img/zcash-yellow.png');

type PriceCardProps = {
  translate: (key: string) => TranslateType;
  zecPrice: ZecPriceType;
  info: InfoType;
  server: ServerType;
  style?: ViewStyle;
  onLayout?: (height: number) => void;
};

type PriceRowProps = Omit<PriceCardProps, 'style'>;

// Vertical margins on the card. Reported back via onLayout so the parent
// can size its bottom-sheet snap points to cover the whole price block
// (margins included), not just the card itself.
export const CARD_MARGIN_TOP = 10;
const CARD_MARGIN_BOTTOM = 12;
const CARD_VERTICAL_MARGINS = CARD_MARGIN_TOP + CARD_MARGIN_BOTTOM;

const formatLastUpdate = (date: number): string => {
  if (!date) {
    return '';
  }
  return new Date(date).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
};

// The ZEC price with its last update time, or nothing without a quote.
export const PriceCard: React.FC<PriceCardProps> = React.memo(
  ({ translate, zecPrice, info, server, style, onLayout }) => {
    const { colors } = useTheme();

    const quote = fiatQuote(zecPrice, server, info.chainName);
    if (quote.kind === 'none') {
      return null;
    }

    const lastUpdate = formatLastUpdate(quote.date);

    return (
      <View
        onLayout={e => onLayout?.(e.nativeEvent.layout.height)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 12,
          paddingVertical: 6,
          borderRadius: radiusMd,
          backgroundColor: colors.bgSurface,
          borderWidth: 1,
          borderColor: colors.bottomSheetBorder,
          gap: 12,
          ...style,
        }}
      >
        <Image
          source={zcashLogo}
          style={{ width: 32, height: 32, resizeMode: 'contain' }}
        />
        <View style={{ flex: 1 }}>
          <BoldText style={{ color: colors.fgDefault, fontSize: 15 }}>
            Zcash
          </BoldText>
          <FadeText style={{ fontSize: 12 }}>ZEC</FadeText>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <CurrencyAmount
            currency={zecPrice.currency}
            style={{ fontSize: 15 }}
            priceDate={quote.date}
            price={quote.price}
            amtZec={1}
            privacy={false}
          />
          {!!lastUpdate && (
            <FadeText style={{ fontSize: 12 }}>
              {(translate('header.lastupdate') as string) + ' ' + lastUpdate}
            </FadeText>
          )}
        </View>
      </View>
    );
  },
);

const PriceRow: React.FC<PriceRowProps> = React.memo(
  ({ onLayout, ...card }) => (
    <PriceCard
      {...card}
      onLayout={h => onLayout?.(h + CARD_VERTICAL_MARGINS)}
      style={{
        marginHorizontal: 20,
        marginTop: CARD_MARGIN_TOP,
        marginBottom: CARD_MARGIN_BOTTOM,
      }}
    />
  ),
);

export default PriceRow;
