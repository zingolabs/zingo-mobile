/* eslint-disable react-native/no-inline-styles */
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { maxBy } from 'lodash';
import { InfoIcon } from '@ui/primitives/Icons/InfoIcon';
import TitleBar from '@ui/widgets/TitleBar';
import { Platform, StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated from 'react-native-reanimated';
import Pressable from '@ui/primitives/Pressable';
import BottomSheet, { BottomSheetModal } from '@gorhom/bottom-sheet';
import {
  space12,
  space16,
  space4,
  space8,
  space20,
  useTheme,
  iconSizeMd,
  iconSizeSm,
  radiusPill,
} from '@app/theme';
import { GlobalConst, Route, SnackbarDurationEnum } from '@app/AppState';
import AddressBookFileImpl from '@app/services/AddressBookFileImpl';
import { HomeTabScreenProps } from '@app/types';
import { ContextAppLoaded, useSwapRecords, useSwapService } from '@app/context';
import {
  canonicalChainAddress,
  formatAmountForDisplay,
  isRefunding,
  isTerminalStatus,
  nearRefusesSmallRefunds,
  providerShortLabel,
  rateLimitedNotice,
  renderSwapText,
} from '@app/swap';
import { useNowMs } from '@app/hooks/useNowMs';
import type { SwapRecordType } from '@app/swap';
import { SwapKitProviderEnum } from '@app/swap/enums/SwapKitProviderEnum';
import {
  sendGateOpen,
  shownStatusKey,
} from '@app/walletBackend/transforms/mixnetView';
import {
  fiatQuote,
  formatFromUsd,
  toFiatText,
  toZecText,
  usdRate,
} from '@app/price/fiatQuote';
import { fiatFigure } from '@app/price/fiatCurrencies';
import { showConfirm } from '@app/services/showConfirm';
import { useDismissSheetsOnBlur } from '@app/hooks/useDismissSheetsOnBlur';
import { useNavigation } from '@react-navigation/native';
import { useResult } from '@app/navigation/results';
import { WalletNavigation } from '@app/types';
import { swapScreenFor } from './swapRoute';
import { pendingSwapLabel } from './pendingSwapLabel';
import { useNearSmallWarningHide } from '@app/hooks/useNearSmallWarningHide';
import DontShowAgain from './components/DontShowAgain';
import { useOptionsPanelSheetSlide } from '@app/hooks/useOptionsPanelSheetSlide';
import Utils from '@app/utils';
import {
  formatAmount,
  parseAmountInput,
  toAmountInput,
} from '@app/utils/formatAmount';
import Header from '@ui/widgets/Header';
import AppSheet from '@ui/primitives/AppSheet';
import Text from '@ui/primitives/Text';
import Button from '@ui/primitives/Button';
import Card from '@ui/widgets/Card';
import Banner from '@ui/widgets/Banner';
import TextInputAddress from '@ui/widgets/TextInputAddress';
import SaveContactSheet from './components/SaveContactSheet';
import { chainDisplayName } from '@ui/widgets/chainDisplayName';
import { SlidersIcon } from '@ui/primitives/Icons/SlidersIcon';
import { HistoryIcon } from '@ui/primitives/Icons/HistoryIcon';
import { CheckIcon } from '@ui/primitives/Icons/CheckIcon';
import InfoTooltip from '@ui/widgets/InfoTooltip';
import SwapKitLogo from './components/SwapKitLogo';
import { SheetPresence } from '@ui/primitives/SheetPresence';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
} from '@ui/primitives/Icons/Chevron';
import {
  DEFAULT_SLIPPAGE_BPS,
  QUOTE_REFRESH_MS,
  useSwapForm,
} from './useSwapForm';
import PairCards from './components/PairCards';
import AssetPickerSheet from './components/AssetPickerSheet';
import RoutesSheet from './components/RoutesSheet';
import { useShieldedRoutes } from './useShieldedRoutes';
import { ShieldIcon } from '@ui/primitives/Icons/ShieldIcon';
import SwapSettingsSheet from './components/SwapSettingsSheet';
import SwapHistorySheet, { swapPairLabel } from './components/SwapHistorySheet';
import { tokenToSwapAsset } from './swapAssets';
import { useCoinPrice } from './useCoinPrice';
import { routeFeeValue } from './routeFeeValue';
import { purchaseAddressTip } from './purchaseAddressTip';
import { onTabScroll } from '@app/navigation/tabBarScroll';
import { useScrollEdges } from '@ui/widgets/ScrollEdges';
import { PANEL_TOP } from '@ui/widgets/Header/Header';
import InsufficientFundsSheet from './components/InsufficientFundsSheet';
import { dismissOnDrag } from '@ui/primitives/keyboardDismiss';

type SwapProps = HomeTabScreenProps<'Swap'>;

/**
 * The swap tab: pick the other side, state an amount, and quote it. ZEC is
 * always one side. The sheet sits fixed under the header's icons; the review
 * and everything after it are screens of their own.
 */
/** Where Swap goes when it shows again: back to the history a swap was opened from. */
type ReturnTo = { kind: 'form' } | { kind: 'history'; prefillAt: number };

const Swap: React.FunctionComponent<SwapProps> = ({
  route,
  navigation: tab,
}) => {
  const { edges, fades } = useScrollEdges({
    sides: 'top',
    surface: 'surface',
  });
  const context = useContext(ContextAppLoaded);
  const {
    translate,
    info,
    totalBalance,
    zecPrice,
    server,
    walletChainName,
    mixnetView,
    setPrivacyOption,
    addLastSnackbar,
    addressBook,
    setAddressBook,
    setShieldingAmount,
    setBackgroundError,
  } = context;
  const { colors } = useTheme();
  const navigation = useNavigation<WalletNavigation>();
  const swapService = useSwapService();
  const records = useSwapRecords();
  const nearWarning = useNearSmallWarningHide();
  const sheetSlideStyle = useOptionsPanelSheetSlide();
  useDismissSheetsOnBlur();

  const spendable = totalBalance?.totalSpendableBalance ?? 0;
  /** Modal sheets open over the form; the quote countdown holds meanwhile. */
  const [sheetsOpen, setSheetsOpen] = useState<number>(0);
  const sheetPresence = useMemo(
    () => (open: boolean) =>
      setSheetsOpen(n => Math.max(0, n + (open ? 1 : -1))),
    [],
  );
  const [whyOpen, setWhyOpen] = useState<boolean>(false);
  const form = useSwapForm({
    swapService,
    spendable,
    zecChain: walletChainName,
    mixnetBlocked: !sendGateOpen(mixnetView),
    paused: sheetsOpen > 0,
    prefill: route.params?.prefill,
  });

  const [containerH, setContainerH] = useState<number>(0);
  const sheetRef = useRef<BottomSheet>(null);
  const assetSheetRef = useRef<BottomSheetModal>(null);
  const routesSheetRef = useRef<BottomSheetModal>(null);
  const settingsSheetRef = useRef<BottomSheetModal>(null);
  const historySheetRef = useRef<BottomSheetModal>(null);
  const insufficientSheetRef = useRef<BottomSheetModal>(null);
  const saveContactSheetRef = useRef<BottomSheetModal>(null);

  // Fixed under the header's icons: the form needs the height, and the
  // balance it would reveal is already on the card.
  const snapPoints = useMemo(
    () => [containerH > 0 ? containerH - PANEL_TOP : '93%'],
    [containerH],
  );

  // The amount can be typed in USD from the start; the swap is always quoted
  // and sent in the coin. Selling ZEC, the price is the wallet's ZEC price.
  // Buying, it is the coin's USD price: asked of SwapKit on its own as soon
  // as the coin is picked, else the last quote's. USD typed before any price
  // waits, and turns into the coin amount (and so a quote) once one comes.
  const quote = fiatQuote(zecPrice, server, walletChainName);
  const coinId = form.selectedToken
    ? tokenToSwapAsset(form.selectedToken).swapKitId
    : undefined;
  const sellCoinPrice = useCoinPrice(
    form.quoteContext?.quoteInput.sellAsset.swapKitId,
    form.quoteContext?.fiatValueBasis.sellUsdUnitPrice ?? 0,
    coinId,
  );
  const [askedPrices, setAskedPrices] = useState<Record<string, number>>({});
  useEffect(() => {
    if (
      form.isOutbound ||
      !coinId ||
      !swapService ||
      askedPrices[coinId] !== undefined
    ) {
      return;
    }
    let live = true;
    swapService
      .usdPrice(coinId)
      .then(found => {
        if (live) {
          setAskedPrices(known => ({ ...known, [coinId]: found ?? 0 }));
        }
      })
      .catch(() => {
        if (live) {
          setAskedPrices(known => ({ ...known, [coinId]: 0 }));
        }
      });
    return () => {
      live = false;
    };
  }, [form.isOutbound, coinId, swapService, askedPrices]);
  const rate = usdRate(zecPrice);
  /** The sold coin's price in the fiat on screen. */
  const price =
    (form.isOutbound
      ? quote.kind === 'quote' && info.currencyName === GlobalConst.zecSwapChain
        ? zecPrice.usd
        : 0
      : sellCoinPrice || (coinId ? (askedPrices[coinId] ?? 0) : 0)) *
    rate.perUsd;
  const [unit, setUnit] = useState<'coin' | 'fiat'>('coin');
  const [usdText, setUsdText] = useState<string>('');
  const usdMode = unit === 'fiat';
  /** What the amount is typed in, when not in USD. */
  const sellSymbol = form.isOutbound
    ? info.currencyName
    : form.selectedToken?.ticker || form.selectedToken?.symbol || '';
  const onChangeAmountText = (text: string) => {
    if (usdMode) {
      setUsdText(text);
      // Without a price the coin amount waits; the effect below fills it.
      form.setAmount(price > 0 ? toZecText(text, price) : '');
    } else {
      form.setAmount(text);
    }
  };
  /**
   * USD typed before the price was known becomes the coin amount once it is.
   * Only when the price changes: a form emptied after a swap stays empty.
   */
  const [pricedAt, setPricedAt] = useState<number>(price);
  if (pricedAt !== price) {
    setPricedAt(price);
    if (usdMode && price > 0 && usdText && !form.amount) {
      form.setAmount(toZecText(usdText, price));
    }
  }
  const toggleUnit = () => {
    if (usdMode) {
      setUnit('coin');
    } else {
      setUsdText(price > 0 ? toFiatText(form.amount, price) : '');
      if (price <= 0) {
        form.setAmount('');
      }
      setUnit('fiat');
    }
  };
  /** The line under the field: the other unit, there from the start. */
  const altText = usdMode
    ? price > 0
      ? `≈ ${formatAmount(parseAmountInput(form.amount))} ${sellSymbol}`
      : `≈ … ${sellSymbol}`
    : price > 0
      ? `≈ ${fiatFigure(rate.currency, toFiatText(form.amount || '0', price) || Utils.parseNumberFloatToStringLocale(0, 2))}`
      : form.amount
        ? `≈ ${fiatFigure(rate.currency, '…')}`
        : `≈ ${fiatFigure(rate.currency, Utils.parseNumberFloatToStringLocale(0, 2))}`;

  const counterpartyTicker =
    form.selectedToken?.ticker || form.selectedToken?.symbol || '';
  const shielded = useShieldedRoutes({
    direction: form.direction,
    providers: (form.routes ?? []).map(r => r.provider),
  });
  const receiveAsset = form.quoteContext?.quoteInput.receiveAsset;
  const receiveSymbol =
    receiveAsset?.ticker ??
    receiveAsset?.chain ??
    (form.isOutbound ? counterpartyTicker : info.currencyName);
  const receiveTip = () =>
    purchaseAddressTip(
      form.chosenRoute
        ? {
            kind: 'route',
            provider: form.chosenRoute.provider,
            shielded: shielded.isShielded(form.chosenRoute.provider),
          }
        : { kind: 'none' },
      key => translate(key) as string,
    );
  const receiveUsdUnitPrice =
    form.quoteContext?.fiatValueBasis.receiveUsdUnitPrice ?? 0;
  const receiveText = form.chosenRoute
    ? formatAmountForDisplay(form.chosenRoute.expectedReceiveAmount)
    : '';
  const receiveUsd =
    form.chosenRoute && receiveUsdUnitPrice > 0
      ? `≈ ${formatFromUsd(parseFloat(form.chosenRoute.expectedReceiveAmount) * receiveUsdUnitPrice, rate)}`
      : '';
  const feeValue =
    form.chosenRoute && form.quoteContext
      ? routeFeeValue({
          route: form.chosenRoute,
          quoteInput: form.quoteContext.quoteInput,
          fiatValueBasis: form.quoteContext.fiatValueBasis,
          isOutbound: form.isOutbound,
          rate,
        })
      : '';
  const providerRow = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    columnGap: space8,
    minHeight: 44,
    paddingHorizontal: 4,
  };

  // The newest swap in progress. A late payment on its way back is not one;
  // it has no card.
  const pending = maxBy(
    records.filter(r => !isTerminalStatus(r.status) && !isRefunding(r)),
    r => r.createdAtMs,
  );
  // The card turns to its warning half an hour after the payment address.
  const nowMs = useNowMs();
  const pendingState = pending
    ? pendingSwapLabel(pending, nowMs, key => translate(key) as string)
    : null;

  /** The address book's contact for the address in the field, on its chain. */
  const savedContact = addressBook.find(
    c =>
      c.swapChain.toUpperCase() === form.counterpartyChain.toUpperCase() &&
      c.address ===
        canonicalChainAddress(form.counterpartyChain, form.activeAddress),
  );

  /** "BTC", or "USDC on Base" for a coin away from its own chain. */
  const chainLabel = form.selectedToken
    ? form.selectedToken.chain === form.selectedToken.symbol
      ? counterpartyTicker
      : (translate('swap.asset-on') as string)
          .replace('{asset}', counterpartyTicker)
          .replace(
            '{network}',
            chainDisplayName(form.selectedToken.chain) ||
              form.selectedToken.chain,
          )
    : '';
  const networkLabel =
    chainDisplayName(form.counterpartyChain) || form.counterpartyChain;

  /** The button says what is missing; waiting on the mixnet it stays Continue, off. */
  const ctaLabel = translate(
    form.cta === 'noAddress'
      ? form.isOutbound
        ? 'swap.cta-noAddress-sell'
        : 'swap.cta-noAddress-buy'
      : form.cta === 'mixnetBlocked'
        ? 'swap.cta-ready'
        : `swap.cta-${form.cta}`,
  ) as string;
  const nymWaiting =
    form.isOutbound &&
    mixnetView.kind === 'transport' &&
    mixnetView.sendBlocked;
  const ctaEnabled = form.cta === 'ready';
  // The review answers under one request: cancelled, done, or a refusal
  // with its provider and reason, which takes the route off the list.
  useResult('swap.contact', address => form.setActiveAddress(address));

  useResult('swap.review', answer => {
    if (answer === 'done') {
      form.finish();
      return;
    }
    if (answer.startsWith('refused:')) {
      const [, provider, ...reason] = answer.split(':');
      form.refuseRoute(provider as SwapKitProviderEnum, reason.join(':'));
    }
    form.cancelReview();
  });
  const returnTo = useRef<ReturnTo>({ kind: 'form' });
  /**
   * Back from a swap opened from the history, the history opens again. A new
   * quote from that swap, or another tab, ends the way back.
   */
  useEffect(() => {
    const onFocus = tab.addListener('focus', () => {
      const back = returnTo.current;
      returnTo.current = { kind: 'form' };
      const prefillAt =
        tab.getState().routes.find(r => r.key === route.key)?.params?.prefill
          ?.requestedAtMs ?? 0;
      if (back.kind === 'history' && back.prefillAt === prefillAt) {
        historySheetRef.current?.present();
      }
    });
    const onTabs = tab.addListener('state', e => {
      const { index, routes } = e.data.state;
      if (routes[index].key !== route.key) {
        returnTo.current = { kind: 'form' };
      }
    });
    return () => {
      onFocus();
      onTabs();
    };
  }, [tab, route.key]);
  const openRecord = (record: SwapRecordType) =>
    navigation.navigate(swapScreenFor(record), { recordId: record.recordId });
  const onContinue = () => {
    const proceed = () => {
      const review = form.review();
      if (review) {
        navigation.navigate(Route.SwapReview, {
          review,
          direction: form.direction,
        });
      }
    };
    if (form.nearNeedsConfirm) {
      showConfirm({
        title: translate('swap.near-confirm-title') as string,
        message: `${translate('swap.near-confirm-body') as string} ${form.canonicalAddress}`,
        buttons: [
          { text: translate('swap.close') as string, style: 'cancel' },
          { text: translate('swap.cta-ready') as string, onPress: proceed },
        ],
      });
      return;
    }
    // Buying ZEC through NEAR under its no-refunds line: the warning comes
    // first, once, or until the user asks not to see it again.
    if (
      !nearWarning.hidden &&
      nearRefusesSmallRefunds({
        provider: form.chosenRoute?.provider,
        direction: form.direction,
        sellUsd:
          form.amountNumber *
          (form.quoteContext?.fiatValueBasis.sellUsdUnitPrice ?? 0),
      })
    ) {
      const dontShow = { current: false };
      showConfirm({
        title: translate('swap.near-small-title') as string,
        message: translate('swap.near-small-body') as string,
        content: (
          <DontShowAgain
            testID="swap.near-small.dont-show"
            label={translate('swap.dont-show-again') as string}
            onChange={checked => {
              dontShow.current = checked;
            }}
          />
        ),
        buttons: [
          {
            text: translate('swap.cta-ready') as string,
            onPress: () => {
              if (dontShow.current) {
                nearWarning.setHidden(true);
              }
              proceed();
            },
          },
          { text: translate('swap.cancel') as string, style: 'cancel' },
        ],
      });
      return;
    }
    proceed();
  };

  const noticeText = (): string => {
    const notice = form.quoteNotice;
    if (!notice) {
      return '';
    }
    const parts: string[] = [];
    if (notice.carriedProviders.length > 0) {
      parts.push(
        `${notice.carriedProviders.map(providerShortLabel).join(', ')}: ${translate('swap.notice-carried') as string}`,
      );
      if (notice.carriedUntilMs) {
        parts.push(
          `${translate('swap.notice-carried-until') as string} ${Utils.formatDate(notice.carriedUntilMs, 'h:mm aaa', context.language)}.`,
        );
      }
    }
    if (notice.droppedProvider) {
      parts.push(
        `${providerShortLabel(notice.droppedProvider)} ${translate('swap.notice-dropped') as string}`,
      );
    }
    return parts.join(' ');
  };

  const sheetHeader = (
    <TitleBar
      title={translate('swap.title') as string}
      left={{
        icon: SlidersIcon,
        testID: 'swap.settings',
        accessibilityLabel: translate('swap.settings-acc') as string,
        onPress: () => settingsSheetRef.current?.present(),
        badge:
          form.slippageBps !== DEFAULT_SLIPPAGE_BPS ? (
            <View
              style={{
                width: 8,
                height: 8,
                marginLeft: -3,
                marginTop: -8,
                borderRadius: radiusPill,
                backgroundColor: colors.bgAccent,
              }}
            />
          ) : undefined,
      }}
      right={{
        icon: HistoryIcon,
        testID: 'swap.history',
        accessibilityLabel: translate('swap.history-acc') as string,
        onPress: () => historySheetRef.current?.present(),
      }}
    />
  );

  return (
    <SheetPresence.Provider value={sheetPresence}>
      <View
        testID="swap.container"
        accessible={false}
        style={{ flex: 1 }}
        onLayout={e => setContainerH(e.nativeEvent.layout.height)}
      >
        {/* Only the top bar: the panel covers the rest, and nothing should show while it settles. */}
        <Header
          title={''}
          noBalance={true}
          noSyncingStatus={true}
          noPrivacy={true}
          setPrivacyOption={setPrivacyOption}
          addLastSnackbar={addLastSnackbar}
          setShieldingAmount={setShieldingAmount}
          setBackgroundError={setBackgroundError}
        />
        <Animated.View
          pointerEvents="box-none"
          style={[StyleSheet.absoluteFill, sheetSlideStyle]}
        >
          {/* Mounted once measured, at its snap: the tab is in place on its first frame. */}
          {containerH > 0 && (
            <AppSheet
              ref={sheetRef}
              snapPoints={snapPoints}
              header={sheetHeader}
              animateOnMount={false}
            >
              <KeyboardAwareScrollView
                onScroll={e => {
                  onTabScroll(e);
                  edges.onScroll(e);
                }}
                onLayout={edges.onLayout}
                scrollEventThrottle={16}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={dismissOnDrag}
                bottomOffset={space16}
                testID="swap.scroll-view"
                contentContainerStyle={{
                  paddingHorizontal: space20,
                  paddingTop: space8,
                  paddingBottom:
                    Platform.OS === GlobalConst.platformOSandroid ? 120 : 160,
                  rowGap: space12,
                }}
              >
                {!!pending && (
                  <Card
                    testID="swap.pending"
                    onPress={() => openRecord(pending)}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        columnGap: space12,
                      }}
                    >
                      <View
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: radiusPill,
                          backgroundColor: colors.fgWarning,
                        }}
                      />
                      <View style={{ flex: 1 }}>
                        <Text variant="bodyStrong">
                          {swapPairLabel(pending)}
                        </Text>
                        <Text
                          variant="bodySmall"
                          tone={pendingState?.warning ? 'warning' : 'muted'}
                        >
                          {pendingState?.text}
                        </Text>
                      </View>
                      <ChevronRight size={iconSizeMd} color={colors.fgMuted} />
                    </View>
                  </Card>
                )}

                {form.catalogUnreachable && (
                  <Banner
                    tone="warning"
                    title={translate('swap.service-down') as string}
                    actionBeside
                    action={
                      <Button
                        inline
                        size="small"
                        variant="text"
                        title={translate('swap.retry') as string}
                        busy={form.catalogRetrying}
                        onPress={form.loadCatalog}
                      />
                    }
                  />
                )}
                {form.catalogEdgeBlocked && (
                  <Banner
                    tone="warning"
                    title={translate('swap.edge-blocked-title') as string}
                  >
                    {translate('swap.edge-blocked-body') as string}
                  </Banner>
                )}
                {!!form.catalogError && (
                  <Banner tone="warning" title={form.catalogError} />
                )}

                <PairCards
                  isOutbound={form.isOutbound}
                  token={form.selectedToken}
                  amountText={usdMode ? usdText : form.amount}
                  onChangeAmountText={onChangeAmountText}
                  amountPlaceholder="0"
                  unit={usdMode ? 'fiat' : 'coin'}
                  fiat={rate.currency}
                  onToggleUnit={toggleUnit}
                  altText={altText}
                  availableText={
                    usdMode
                      ? fiatFigure(
                          rate.currency,
                          toFiatText(String(spendable), price) ||
                            Utils.parseNumberFloatToStringLocale(0, 2),
                        )
                      : `${formatAmountForDisplay(String(spendable))} ${info.currencyName}`
                  }
                  onUseMax={() =>
                    onChangeAmountText(
                      usdMode
                        ? toFiatText(
                            toAmountInput(form.maxSpendableForSwap),
                            price,
                          )
                        : toAmountInput(form.maxSpendableForSwap),
                    )
                  }
                  invalid={form.overBalance}
                  receiveText={receiveText}
                  receivePlaceholder="0"
                  receiveAltText={receiveUsd}
                  ring={
                    form.routes?.length || form.quoting
                      ? {
                          resetKey: form.refreshedAtMs,
                          durationMs: QUOTE_REFRESH_MS,
                          fetching: form.quoting,
                          disabled: form.refreshDisabled,
                          paused: sheetsOpen > 0,
                          onPress: form.refreshNow,
                        }
                      : undefined
                  }
                  onFlip={form.flip}
                  onPickAsset={() => assetSheetRef.current?.present()}
                  texts={{
                    done: {
                      confirm: translate('confirm') as string,
                      hide: translate('hide-keyboard') as string,
                    },
                    youSend: translate('swap.you-send') as string,
                    youReceive: translate('swap.you-receive') as string,
                    receiveInZingo: translate(
                      'swap.receive-in-zingo',
                    ) as string,
                    receiveTip: receiveTip(),
                    fromOtherWallet: translate(
                      'swap.from-other-wallet',
                    ) as string,
                    available: translate('swap.available') as string,
                    pickAsset: translate('swap.pick-asset-acc') as string,
                    flip: translate('swap.flip-acc') as string,
                    useMax: translate('swap.use-max-acc') as string,
                    switchUnit: translate('swap.switch-unit-acc') as string,
                    refreshNow: translate('swap.refresh') as string,
                  }}
                />

                {form.overBalance && (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      columnGap: 8,
                    }}
                  >
                    <InfoIcon size={iconSizeSm} color={colors.fgDanger} />
                    <Text
                      variant="bodySmall"
                      tone="danger"
                      style={{ flexShrink: 1 }}
                    >
                      {translate('swap.over-balance') as string}
                    </Text>
                  </View>
                )}

                {/* The button says what is missing and stays off; the why
                  (the fee on top of the amount, and what would fit) waits
                  behind a link, in its sheet. */}
                {form.cta === 'insufficient' && (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      columnGap: 8,
                    }}
                  >
                    <InfoIcon size={iconSizeSm} color={colors.fgDanger} />
                    <Text
                      variant="bodySmall"
                      tone="danger"
                      style={{ flexShrink: 1 }}
                    >
                      {translate('swap.insufficient-title') as string}
                    </Text>
                    <Pressable
                      kind="link"
                      testID="swap.insufficient-why"
                      accessibilityRole="button"
                      hitSlop={space8}
                      onPress={() => insufficientSheetRef.current?.present()}
                      style={{ marginLeft: 'auto' }}
                    >
                      <Text
                        variant="caption"
                        tone="danger"
                        style={{
                          fontWeight: '700',
                          textDecorationLine: 'underline',
                        }}
                      >
                        {translate('swap.see-why') as string}
                      </Text>
                    </Pressable>
                  </View>
                )}

                {!!form.selectedToken &&
                  (form.chosenRoute ? (
                    /** One block, so the scroll's gap does not open between the rows. */
                    <View>
                      <Pressable
                        kind="row"
                        testID="swap.change-route"
                        accessibilityRole="button"
                        accessibilityLabel={
                          translate('swap.change-route-acc') as string
                        }
                        onPress={() => routesSheetRef.current?.present()}
                        style={providerRow}
                      >
                        <Text
                          variant="bodySmall"
                          tone="muted"
                          style={{ flex: 1, fontWeight: '600' }}
                        >
                          {translate('swap.provider') as string}
                        </Text>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            columnGap: 4,
                          }}
                        >
                          <Text
                            variant="bodySmall"
                            style={{ fontWeight: '600' }}
                          >
                            {providerShortLabel(form.chosenRoute.provider)}
                          </Text>
                          {shielded.isShielded(form.chosenRoute.provider) && (
                            <View testID="swap.provider.shielded">
                              <ShieldIcon
                                size={iconSizeSm}
                                color={colors.fgAccent}
                              />
                            </View>
                          )}
                          {!!form.chosenRoute.estimatedTimeText && (
                            <Text variant="caption" tone="muted">
                              {form.chosenRoute.estimatedTimeText}
                            </Text>
                          )}
                          <ChevronRight
                            size={iconSizeSm}
                            color={colors.fgMuted}
                          />
                        </View>
                      </Pressable>
                      {!!feeValue && (
                        <View style={[providerRow, { minHeight: 24 }]}>
                          <View
                            style={{
                              flex: 1,
                              flexDirection: 'row',
                              alignItems: 'center',
                              columnGap: 4,
                            }}
                          >
                            <Text
                              variant="bodySmall"
                              tone="muted"
                              style={{ fontWeight: '600' }}
                            >
                              {translate('swap.review-fees') as string}
                            </Text>
                            <InfoTooltip
                              testID="swap.fees-info"
                              label={translate('swap.review-fees') as string}
                              text={translate('swap.tip-fees') as string}
                            >
                              <></>
                            </InfoTooltip>
                          </View>
                          <Text
                            variant="bodySmall"
                            testID="swap.fees"
                            style={{ fontVariant: ['tabular-nums'] }}
                          >
                            {feeValue}
                          </Text>
                        </View>
                      )}
                    </View>
                  ) : (
                    <View style={providerRow}>
                      <Text
                        variant="bodySmall"
                        tone="muted"
                        style={{ flex: 1, fontWeight: '600' }}
                      >
                        {translate('swap.provider') as string}
                      </Text>
                      <Text variant="caption" tone="muted">
                        {
                          translate(
                            form.quoting
                              ? 'swap.cta-quoting'
                              : form.cta === 'noRoutes'
                                ? 'swap.provider-none'
                                : 'swap.provider-pending',
                          ) as string
                        }
                      </Text>
                    </View>
                  ))}
                {form.rateLimited && (
                  <Banner
                    tone="warning"
                    title={renderSwapText(
                      rateLimitedNotice(form.rateLimitedUntilMs - form.nowMs),
                      key => (translate(key) as string).trim(),
                    )}
                  />
                )}
                {!!form.quoteNotice && (
                  <Banner tone="warning" title={noticeText()} />
                )}

                {!!form.selectedToken && (
                  <View>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        columnGap: space8,
                        marginBottom: space8,
                        paddingHorizontal: 4,
                      }}
                    >
                      <Text
                        variant="caption"
                        tone="muted"
                        style={{ fontWeight: '600' }}
                      >
                        {
                          translate(
                            form.isOutbound
                              ? 'swap.dest-address'
                              : 'swap.refund-address',
                          ) as string
                        }
                      </Text>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          columnGap: 4,
                          flexShrink: 1,
                        }}
                      >
                        <Text variant="caption" tone="muted" numberOfLines={1}>
                          {chainLabel}
                        </Text>
                        {!form.isOutbound && (
                          <InfoTooltip
                            testID="swap.refund-info"
                            label={translate('swap.refund-address') as string}
                            text={translate('swap.tip-refund') as string}
                          >
                            <></>
                          </InfoTooltip>
                        )}
                      </View>
                    </View>
                    <TextInputAddress
                      address={form.activeAddress}
                      setAddress={form.setActiveAddress}
                      setError={() => {}}
                      disabled={false}
                      showLabel={false}
                      swapChain={form.counterpartyChain}
                      scanRequest="swap.address"
                      pasteLabel={translate('paste') as string}
                      onPickContact={() =>
                        navigation.navigate(Route.AddressBook, {
                          pick: 'swap.contact',
                          chain: form.counterpartyChain,
                        })
                      }
                      pickContactLabel={
                        translate('addressbook.pick-title') as string
                      }
                      placeholder={(
                        translate('swap.address-placeholder') as string
                      ).replace('{chain}', counterpartyTicker)}
                    />
                    {form.addressShowError ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          columnGap: 8,
                          marginTop: 8,
                          paddingHorizontal: 4,
                        }}
                      >
                        <InfoIcon size={iconSizeSm} color={colors.fgDanger} />
                        <Text
                          variant="bodySmall"
                          tone="danger"
                          style={{ flexShrink: 1 }}
                        >
                          {form.addressIsZcash
                            ? (translate('swap.address-zcash') as string)
                            : (translate('swap.address-bad') as string).replace(
                                '{network}',
                                networkLabel,
                              )}
                        </Text>
                      </View>
                    ) : form.activeAddress.trim().length > 0 &&
                      form.addressValid ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          columnGap: 8,
                          marginTop: 8,
                          paddingHorizontal: 4,
                        }}
                      >
                        <CheckIcon size={iconSizeSm} color={colors.fgAccent} />
                        {savedContact ? (
                          <Text
                            testID="swap.address.contact"
                            variant="caption"
                            tone="muted"
                            numberOfLines={1}
                            style={{ flexShrink: 1 }}
                          >
                            <Text
                              variant="caption"
                              style={{ fontWeight: '700' }}
                            >
                              {savedContact.label}
                            </Text>
                            {` · ${translate('swap.address-in-book') as string}`}
                          </Text>
                        ) : (
                          <>
                            <Text
                              variant="caption"
                              tone="muted"
                              numberOfLines={1}
                              style={{ flexShrink: 1 }}
                            >
                              {(
                                translate('swap.address-valid') as string
                              ).replace('{asset}', chainLabel)}
                            </Text>
                            <View style={{ marginLeft: 'auto' }}>
                              <Button
                                testID="swap.save-contact"
                                variant="text"
                                size="small"
                                inline
                                title={translate('swap.save-contact') as string}
                                onPress={() =>
                                  saveContactSheetRef.current?.present()
                                }
                              />
                            </View>
                          </>
                        )}
                      </View>
                    ) : null}
                  </View>
                )}

                {form.cta === 'noRoutes' && (
                  <Banner
                    tone="warning"
                    title={translate('swap.no-route-now') as string}
                  >
                    {form.unavailable.length > 0 && (
                      <View style={{ rowGap: space4 }}>
                        <Pressable
                          kind="link"
                          testID="swap.see-why"
                          accessibilityRole="button"
                          accessibilityState={{ expanded: whyOpen }}
                          onPress={() => setWhyOpen(open => !open)}
                          hitSlop={space8}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            columnGap: space4,
                          }}
                        >
                          <Text
                            variant="caption"
                            tone="warning"
                            style={{
                              fontWeight: '700',
                              textDecorationLine: 'underline',
                            }}
                          >
                            {translate('swap.see-why') as string}
                          </Text>
                          {whyOpen ? (
                            <ChevronUp
                              size={iconSizeSm}
                              color={colors.fgWarning}
                            />
                          ) : (
                            <ChevronDown
                              size={iconSizeSm}
                              color={colors.fgWarning}
                            />
                          )}
                        </Pressable>
                        {whyOpen &&
                          form.unavailable.map(row => (
                            <Text
                              key={row.provider}
                              variant="caption"
                              tone="muted"
                            >
                              {`${providerShortLabel(row.provider)} · ${renderSwapText(
                                row.reason,
                                key => (translate(key) as string).trim(),
                              )}`}
                            </Text>
                          ))}
                      </View>
                    )}
                  </Banner>
                )}
                {form.cta !== 'noRoutes' &&
                  !!form.quoteError &&
                  !form.routes?.length && (
                    <Banner
                      tone="warning"
                      title={form.quoteError}
                      action={
                        /** The refresh ring lives beside routes, so a quote that found none needs its own retry. */
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            columnGap: space8,
                          }}
                        >
                          <Button
                            testID="swap.quote-retry"
                            variant="secondary"
                            size="small"
                            inline
                            disabled={form.refreshDisabled}
                            title={
                              translate(
                                form.quoting
                                  ? 'swap.quoting'
                                  : 'swap.result-try-again',
                              ) as string
                            }
                            onPress={form.refreshNow}
                          />
                          {!form.quoting &&
                            !form.rateLimited &&
                            form.retryWaitSeconds > 0 && (
                              <Text
                                testID="swap.quote-retry-wait"
                                variant="caption"
                                tone="muted"
                                style={{ fontVariant: ['tabular-nums'] }}
                              >
                                {(
                                  translate('swap.retry-wait') as string
                                ).replace(
                                  '{seconds}',
                                  String(form.retryWaitSeconds),
                                )}
                              </Text>
                            )}
                        </View>
                      }
                    />
                  )}

                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    columnGap: space4,
                    marginTop: space4,
                  }}
                >
                  {/* The service's credit, in English in every language. */}
                  <Text variant="caption" tone="muted">
                    Powered by
                  </Text>
                  <SwapKitLogo />
                  <Text
                    variant="caption"
                    color={colors.fgDefault}
                    style={{ fontWeight: '600' }}
                  >
                    SwapKit
                  </Text>
                  <InfoTooltip
                    testID="swap.privacy-info"
                    label="Powered by SwapKit"
                    text={translate('swap.tip-privacy') as string}
                  >
                    <></>
                  </InfoTooltip>
                </View>

                {nymWaiting && (
                  <View style={{ alignItems: 'center', rowGap: space4 }}>
                    <Text
                      variant="bodySmall"
                      tone="muted"
                      style={{ textAlign: 'center' }}
                    >
                      {translate('swap.nym-wait') as string}
                    </Text>
                    <Text
                      variant="body"
                      style={{ textAlign: 'center', fontWeight: '500' }}
                    >
                      {translate(shownStatusKey(mixnetView)) as string}
                    </Text>
                  </View>
                )}

                <View style={{ marginTop: space4 }}>
                  <Button
                    testID="swap.continue"
                    variant="primary"
                    title={ctaLabel}
                    disabled={!ctaEnabled}
                    onPress={onContinue}
                  />
                </View>
              </KeyboardAwareScrollView>
              {fades}
            </AppSheet>
          )}
        </Animated.View>

        <AssetPickerSheet
          ref={assetSheetRef}
          tokens={form.tokens ?? []}
          selected={form.selectedToken}
          onSelect={form.setSelectedToken}
        />
        <RoutesSheet
          ref={routesSheetRef}
          routes={form.routes ?? []}
          unavailable={form.unavailable}
          selectedRouteId={form.chosenRouteId}
          receiveSymbol={receiveSymbol}
          receiveUsdUnitPrice={receiveUsdUnitPrice}
          onSelect={form.pickRoute}
          isShielded={shielded.isShielded}
          shieldedNote={shielded.note}
          paidFromOutside={!form.isOutbound}
        />
        <SaveContactSheet
          ref={saveContactSheetRef}
          address={canonicalChainAddress(
            form.counterpartyChain,
            form.activeAddress,
          )}
          chain={form.counterpartyChain}
          book={addressBook}
          onSave={async name => {
            setAddressBook(
              await AddressBookFileImpl.saveChainContact(
                name,
                form.activeAddress,
                form.counterpartyChain,
              ),
            );
            addLastSnackbar(
              (translate('addressbook.added') as string).replace(
                '{name}',
                name,
              ),
              SnackbarDurationEnum.short,
            );
          }}
        />
        <SwapSettingsSheet
          ref={settingsSheetRef}
          slippageBps={form.slippageBps}
          onChange={form.setSlippageBps}
        />
        <SwapHistorySheet
          ref={historySheetRef}
          records={records}
          nowMs={nowMs}
          onOpen={record => {
            returnTo.current = {
              kind: 'history',
              prefillAt: route.params?.prefill?.requestedAtMs ?? 0,
            };
            historySheetRef.current?.dismiss();
            openRecord(record);
          }}
        />
        <InsufficientFundsSheet
          ref={insufficientSheetRef}
          spendable={spendable}
          maxSpendableForSwap={form.maxSpendableForSwap}
          onReduce={form.setAmount}
        />
      </View>
    </SheetPresence.Provider>
  );
};

export default Swap;
