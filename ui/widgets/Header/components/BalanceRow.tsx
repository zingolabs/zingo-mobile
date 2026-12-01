/* eslint-disable react-native/no-inline-styles */
import React, { useEffect, useRef, useState } from 'react';
import Pressable from '@ui/primitives/Pressable';
import { View } from 'react-native';
import { useOpeningFade } from '@app/hooks/useOpeningFade';
import Animated, {
  Easing,
  EntryExitAnimationFunction,
  FadeIn,
  useReducedMotion,
  withTiming,
} from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import { WalletNavigation } from '@app/types';
import {
  useTheme,
  slopFor,
  iconSizeMd,
  radiusSm,
  space4,
  space8,
  textVariants,
} from '@app/theme';
import { Route, ServerType, TranslateType } from '@app/AppState';
import { TotalBalanceClass } from '@app/wallet/classes';
import InfoType from '@app/AppState/types/InfoType';
import { fiatQuote } from '@app/price/fiatQuote';
import ZecPriceType from '@app/AppState/types/ZecPriceType';
import Utils from '@app/utils';
import { formatFiat } from '@app/utils/formatAmount';
import CurrencyAmount, { PriceTint } from '@ui/widgets/CurrencyAmount';
import { MASK } from '@ui/widgets/PrivateAmount';
import { useTimedReveal } from '@app/hooks/useTimedReveal';
import PriceFetcher, { usePriceRing } from '@ui/widgets/PriceFetcher';
import PricePill from '@ui/widgets/PricePill';
import CurrencySheet, { useLazySheet } from '@ui/widgets/CurrencySheet';
import { FiatCode } from '@app/price/fiatCurrencies';
import RegText from '@ui/primitives/RegText';
import Text from '@ui/primitives/Text';
import ZecAmount from '@ui/widgets/ZecAmount';
import PrivacyToggle from './PrivacyToggle';
import { poolsWorthALook } from './poolsWorthALook';
import { InfoIcon } from '@ui/primitives/Icons/InfoIcon';

const BALANCE_BOTTOM_GAP = 20;
const TINT_HOLD_MS = 900;

// Green or red for a moment after the price moves, by its direction.
const usePriceTint = (price: number): PriceTint => {
  const [tint, setTint] = useState<PriceTint>('none');
  const last = useRef(price);
  useEffect(() => {
    const before = last.current;
    last.current = price;
    if (before <= 0 || price <= 0 || price === before) {
      return;
    }
    setTint(price > before ? 'up' : 'down');
    const t = setTimeout(() => setTint('none'), TINT_HOLD_MS);
    return () => clearTimeout(t);
  }, [price]);
  return tint;
};
const REVEAL_MS = 220;
const REVEAL_EASE = Easing.bezier(0.23, 1, 0.32, 1);

// The fiat row settles into place from a slightly smaller, transparent copy.
const materialize: EntryExitAnimationFunction = () => {
  'worklet';
  const timing = { duration: REVEAL_MS, easing: REVEAL_EASE };
  return {
    initialValues: { opacity: 0, transform: [{ scale: 0.94 }] },
    animations: {
      opacity: withTiming(1, timing),
      transform: [{ scale: withTiming(1, timing) }],
    },
  };
};

type BalanceRowProps = {
  noBalance: boolean | undefined;
  noPrivacy: boolean | undefined;
  setPrivacyOption: ((value: boolean) => Promise<void>) | undefined;
  privacy: boolean;
  translate: (key: string) => TranslateType;
  totalBalance: TotalBalanceClass | null;
  info: InfoType;
  zecPrice: ZecPriceType;
  server: ServerType;
  receivedLegend: boolean | undefined;
  onUsdRowLayout?: (height: number) => void;
  onCurrencyChange?: (currency: FiatCode) => void;
};

/** The balance as the redesign sets it: 4 decimals, the unit after it. */

const BalanceRow: React.FC<BalanceRowProps> = React.memo(
  ({
    noBalance,
    noPrivacy,
    setPrivacyOption,
    privacy,
    translate,
    totalBalance,
    info,
    zecPrice,
    server,
    receivedLegend,
    onUsdRowLayout,
    onCurrencyChange,
  }) => {
    const navigation = useNavigation<WalletNavigation>();
    const { colors } = useTheme();
    const reducedMotion = useReducedMotion();
    const openingFade = useOpeningFade();
    const { visible: balanceVisible, reveal: revealBalance } =
      useTimedReveal(privacy);
    const balanceReveal = { hidden: !balanceVisible, reveal: revealBalance };
    const quote = fiatQuote(zecPrice, server, info.chainName);
    const showFiat = !noBalance && quote.kind === 'quote';
    const ring = usePriceRing();
    const {
      ref: sheetRef,
      mounted: sheetMounted,
      open: openSheet,
    } = useLazySheet();
    const amountStyle = {
      marginTop: 0,
      marginBottom: 0,
      fontSize: textVariants.bodyStrong.fontSize,
      lineHeight: textVariants.bodyStrong.lineHeight,
      fontWeight: textVariants.bodyStrong.fontWeight,
    };
    const tint = usePriceTint(quote.kind === 'quote' ? quote.price : 0);
    const fiatTotal = totalBalance
      ? totalBalance.totalIronwoodBalance +
        totalBalance.totalOrchardBalance +
        totalBalance.totalSaplingBalance +
        totalBalance.totalTransparentBalance
      : 0;
    const updatedAt =
      quote.kind === 'quote' && quote.date
        ? new Date(quote.date).toLocaleTimeString([], {
            hour: 'numeric',
            minute: '2-digit',
          })
        : '';
    const fiatLabel = [
      privacy || quote.kind !== 'quote'
        ? ''
        : formatFiat(quote.price * fiatTotal, quote.currency),
      translate(ring.labelKey) as string,
      updatedAt
        ? (translate('header.lastupdate') as string) + ' ' + updatedAt
        : '',
    ]
      .filter(part => !!part)
      .join('. ');

    return (
      <>
        {!noBalance && (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              columnGap: 8,
              height: 22,
              marginTop: 4,
            }}
          >
            <Text variant="caption" tone="muted" style={{ fontWeight: '500' }}>
              {translate('header.total-balance') as string}
            </Text>
            {!noPrivacy && setPrivacyOption && (
              <PrivacyToggle
                privacy={privacy}
                setPrivacyOption={setPrivacyOption}
                translate={translate}
              />
            )}
          </View>
        )}
        {!noBalance && (
          <Animated.View
            style={[
              {
                flexDirection: 'row',
                alignItems: 'baseline',
                justifyContent: 'center',
                columnGap: 8,
                marginTop: 4,
                // Without the fiat row the balance keeps the same air below as above.
                marginBottom: showFiat ? 0 : BALANCE_BOTTOM_GAP,
              },
              openingFade,
            ]}
          >
            <Pressable
              kind="link"
              accessibilityRole="button"
              disabled={!balanceReveal.hidden}
              onPress={balanceReveal.reveal}
            >
              <Text
                testID="header.balance"
                variant="balance"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {balanceReveal.hidden
                  ? MASK
                  : /** Cut to four decimals, never rounded up. */
                    Utils.splitZecAmountIntoBigSmall(fiatTotal).bigPart}
              </Text>
            </Pressable>
            <Text variant="subtitle" tone="muted">
              {info.currencyName}
            </Text>
            {totalBalance && poolsWorthALook(totalBalance) && (
              <Pressable
                kind="icon"
                hitSlop={slopFor(20)}
                onPress={() => {
                  navigation.navigate(Route.Pools);
                }}
              >
                <View
                  style={{
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: colors.bgCanvas,
                    borderRadius: radiusSm,
                    margin: 0,
                    marginLeft: 4,
                    padding: 0,
                    minWidth: 25,
                    minHeight: 25,
                  }}
                >
                  <InfoIcon size={iconSizeMd} color={colors.fgAccent} />
                </View>
              </Pressable>
            )}
          </Animated.View>
        )}

        {receivedLegend &&
          totalBalance &&
          totalBalance.totalIronwoodBalance +
            totalBalance.totalOrchardBalance +
            totalBalance.totalSaplingBalance >
            0 && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                margin: 0,
              }}
            >
              <RegText color={colors.fgAccent}>
                {translate('seed.youreceived') as string}
              </RegText>
              <ZecAmount
                currencyName={info.currencyName}
                color={colors.fgAccent}
                size={13}
                amtZec={
                  totalBalance.totalIronwoodBalance +
                  totalBalance.totalOrchardBalance +
                  totalBalance.totalSaplingBalance
                }
                privacy={privacy}
              />
              <RegText color={colors.fgAccent}>!!!</RegText>
            </View>
          )}

        {showFiat && (
          <Animated.View
            entering={reducedMotion ? FadeIn.duration(REVEAL_MS) : materialize}
            onLayout={e => onUsdRowLayout?.(e.nativeEvent.layout.height)}
            accessible
            accessibilityLabel={fiatLabel}
            style={[
              {
                flexDirection: 'row',
                alignItems: 'center',
                paddingTop: space8,
                paddingBottom: space4,
              },
              openingFade,
            ]}
          >
            {onCurrencyChange ? (
              <PricePill
                currency={zecPrice.currency}
                amountStyle={amountStyle}
                priceDate={quote.date}
                price={quote.price}
                amtZec={fiatTotal}
                privacy={privacy}
                tint={tint}
                accessibilityLabel={fiatLabel}
                accessibilityHint={
                  translate('settings.select-currency-placeholder') as string
                }
                onPress={openSheet}
              />
            ) : (
              <>
                <CurrencyAmount
                  currency={zecPrice.currency}
                  style={amountStyle}
                  priceDate={quote.date}
                  price={quote.price}
                  amtZec={fiatTotal}
                  privacy={privacy}
                  tint={tint}
                />
                <View style={{ marginLeft: 8 }}>
                  <PriceFetcher />
                </View>
              </>
            )}
          </Animated.View>
        )}
        {onCurrencyChange && sheetMounted && (
          <CurrencySheet
            ref={sheetRef}
            translate={translate}
            value={zecPrice.currency}
            onChange={onCurrencyChange}
          />
        )}
      </>
    );
  },
);

export default BalanceRow;
