/* eslint-disable react-native/no-inline-styles */
import React, { forwardRef, useCallback, useContext, useMemo } from 'react';
import { View } from 'react-native';
import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { space8, space20 } from '@app/theme';
import { ContextAppLoaded } from '@app/context';
import {
  formatAmountForDisplay,
  providerRequiresMemo,
  providerShortLabel,
  renderSwapText,
} from '@app/swap';
import type { SwapTextType } from '@app/swap';
import { formatFromUsd, usdRate } from '@app/price/fiatQuote';
import type {
  RouteOptionType,
  SwapKitProviderEnum,
  UnavailableProviderType,
} from '@app/swap';
import AppSheetModal, { SheetScrollView } from '@ui/primitives/AppSheetModal';
import Text from '@ui/primitives/Text';
import ListRow from '@ui/primitives/ListRow';
import Tag from '@ui/widgets/Tag';
import Banner from '@ui/widgets/Banner';
import type { ShieldedNoteType } from '@screens/Swap/useShieldedRoutes';
import RadioRow, { RadioList } from '@ui/widgets/RadioRow';
import SheetTitle from './SheetTitle';

type RoutesSheetProps = {
  routes: RouteOptionType[];
  unavailable: UnavailableProviderType[];
  selectedRouteId: string;
  /** The symbol the routes deliver, from the quote they came from. */
  receiveSymbol: string;
  /** USD per unit of the delivered asset at quote time; 0 when unpriced. */
  receiveUsdUnitPrice: number;
  onSelect: (routeId: string) => void;
  /** Whether a route through this provider lands the ZEC shielded. */
  isShielded: (provider: SwapKitProviderEnum) => boolean;
  /** The note under the list about shielded routes, if any. */
  shieldedNote: ShieldedNoteType;
  /** The coin a purchase is paid with, for the note that none is shielded. */
  payCoin: string;
  /** Buying ZEC: the deposit is paid from another wallet, which may not add a memo. */
  paidFromOutside: boolean;
};

/**
 * The routes a quote returned, best price first: what arrives, what it is
 * worth, how long it takes and through whom. The providers that answered but
 * cannot be used are listed under them, inert, with their reason.
 */
const RoutesSheet = forwardRef<BottomSheetModal, RoutesSheetProps>(
  (
    {
      routes,
      unavailable,
      selectedRouteId,
      receiveSymbol,
      receiveUsdUnitPrice,
      onSelect,
      isShielded,
      shieldedNote,
      payCoin,
      paidFromOutside,
    },
    ref,
  ) => {
    const { translate } = useContext(ContextAppLoaded);
    const say = (text: SwapTextType) =>
      renderSwapText(text, key => (translate(key) as string).trim());
    const dismiss = useCallback(() => {
      (ref as React.RefObject<BottomSheetModal>)?.current?.dismiss();
    }, [ref]);

    /** Best price first, whatever order the providers answered in. */
    const sorted = useMemo(
      () =>
        [...routes].sort(
          (a, b) =>
            parseFloat(b.expectedReceiveAmount) -
            parseFloat(a.expectedReceiveAmount),
        ),
      [routes],
    );

    const rate = usdRate(useContext(ContextAppLoaded).zecPrice);
    const usd = (amount: string): string => {
      const value = parseFloat(amount) * receiveUsdUnitPrice;
      return Number.isFinite(value) && receiveUsdUnitPrice > 0
        ? `≈ ${formatFromUsd(value, rate)}`
        : '';
    };

    return (
      <AppSheetModal
        ownScroll
        ref={ref}
        header={
          <SheetTitle
            title={translate('swap.routes-title') as string}
            onClose={dismiss}
            closeLabel={translate('swap.close') as string}
          />
        }
      >
        <SheetScrollView>
          <Text
            variant="caption"
            tone="muted"
            style={{ marginBottom: space8, marginHorizontal: space20 }}
          >
            {translate('swap.routes-sub') as string}
          </Text>
          <View style={{ marginHorizontal: space20 }}>
            <RadioList testID="swap.routes">
              {sorted.map((route, index) => {
                const selected = route.routeId === selectedRouteId;
                const best = index === 0;
                const needsMemo =
                  paidFromOutside && providerRequiresMemo(route.provider);
                const details = [
                  usd(route.expectedReceiveAmount),
                  route.estimatedTimeText ?? '',
                  providerShortLabel(route.provider),
                  paidFromOutside && !needsMemo
                    ? (translate('swap.pay-address-only') as string)
                    : '',
                ]
                  .filter(Boolean)
                  .join(' · ');
                const warning = [
                  route.warningsText ?? '',
                  needsMemo
                    ? (translate('swap.routes-needs-memo') as string)
                    : '',
                ]
                  .filter(Boolean)
                  .join('\n');
                return (
                  <RadioRow
                    key={route.routeId}
                    testID={`swap.route.${route.provider}`}
                    first={index === 0}
                    title={`${formatAmountForDisplay(route.expectedReceiveAmount)} ${receiveSymbol}`}
                    pills={[
                      ...(best
                        ? [
                            {
                              text: translate('swap.routes-best') as string,
                              tone: 'accent' as const,
                            },
                          ]
                        : []),
                      ...(isShielded(route.provider)
                        ? [
                            {
                              text: translate('swap.routes-shielded') as string,
                              tone: 'accent' as const,
                            },
                          ]
                        : []),
                    ]}
                    sub={
                      warning ? (
                        <>
                          {details}
                          {'\n'}
                          <Text variant="bodySmall" tone="warning">
                            {warning}
                          </Text>
                        </>
                      ) : (
                        details
                      )
                    }
                    selected={selected}
                    onPress={() => {
                      onSelect(route.routeId);
                      dismiss();
                    }}
                  />
                );
              })}
            </RadioList>
          </View>
          {unavailable.map(entry => (
            <ListRow
              key={entry.provider}
              testID={`swap.route.${entry.provider}.unavailable`}
              title={
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    columnGap: space8,
                  }}
                >
                  <Text variant="bodyStrong" tone="muted">
                    {providerShortLabel(entry.provider)}
                  </Text>
                  <Tag tone="neutral">
                    {translate('swap.routes-unavailable') as string}
                  </Tag>
                </View>
              }
              subtitle={say(entry.reason)}
            />
          ))}
          {!!shieldedNote && (
            <View style={{ marginTop: space8, marginHorizontal: space20 }}>
              <Banner
                testID="swap.routes.shielded-note"
                tone="info"
                title={
                  shieldedNote === 'none'
                    ? (translate('swap.routes-no-shielded') as string).replace(
                        '{coin}',
                        payCoin,
                      )
                    : (
                        translate(
                          shieldedNote === 'refund'
                            ? 'swap.routes-shielded-refund-note'
                            : 'swap.routes-shielded-note',
                        ) as string
                      ).replace(
                        '{tag}',
                        translate('swap.routes-shielded') as string,
                      )
                }
              />
            </View>
          )}
        </SheetScrollView>
      </AppSheetModal>
    );
  },
);

export default RoutesSheet;
