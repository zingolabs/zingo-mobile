/* eslint-disable react-native/no-inline-styles */
import React, {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { formatZecAmount } from '@app/utils/formatZecAmount';
import { formatUsd } from '@app/utils/formatAmount';
import { showsPastFiat } from '@app/price/fiatQuote';
import { inputUsd, outputUsd, settledFeesUsd } from '@app/swap/settledCost';
import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Linking, View } from 'react-native';
import Pressable from '@ui/primitives/Pressable';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { space12, space8, useTheme, iconSizeSm } from '@app/theme';
import { AppDrawerParamList } from '@app/types';
import {
  Route,
  SnackbarDurationEnum,
  ValueTransferKindEnum,
} from '@app/AppState';
import AddressBookFileImpl from '@app/services/AddressBookFileImpl';
import { ContextAppLoaded, useSwapRecords, useSwapService } from '@app/context';
import {
  SwapDirectionEnum,
  buildSwapKitTrackerUrl,
  canonicalChainAddress,
  canRemoveSwap,
  formatAmountForDisplay,
  isRealLegHash,
  isRefunding,
  isTerminalStatus,
  isThorchainFamily,
  lacksDelivery,
  prefillFromContact,
  prefillFromRecord,
  providerLongLabel,
  swapAddressOf,
} from '@app/swap';
import Utils from '@app/utils';
import Text from '@ui/primitives/Text';
import Button from '@ui/primitives/Button';
import ButtonStack from '@ui/primitives/ButtonStack';
import { SwapIcon } from '@ui/primitives/Icons/SwapIcon';
import { ChevronRight } from '@ui/primitives/Icons/Chevron';
import Banner from '@ui/widgets/Banner';
import FoldSection from './components/FoldSection';
import TrackSwap from './components/TrackSwap';
import SwapFlowScreen from '@screens/Swap/components/SwapFlowScreen';
import DepositSlip, {
  depositMemoOf,
} from '@screens/Swap/components/DepositSlip';
import { StatusPill } from '@screens/Swap/components/DetailHero';
import PairHero from '@screens/Swap/components/PairHero';
import DetailRows from '@screens/Swap/components/DetailRows';
import type { DetailRow } from '@screens/Swap/components/DetailRows';
import SaveContactSheet from '@screens/Swap/components/SaveContactSheet';
import SaveContactButton from '@ui/widgets/SaveContactButton';
import { useSwapRecord } from '@screens/Swap/useSwapRecord';
import { swapOutcome, swapStatePill } from '@screens/Swap/swapProgress';
import { useRemoveSwap } from '@screens/Swap/useRemoveSwap';
import { isMemoLeg, legName, legSlot, legsOf } from '@screens/Swap/swapLegs';
import { useNowMs } from '@app/hooks/useNowMs';

type SwapDetailProps = NativeStackScreenProps<
  AppDrawerParamList,
  typeof Route.SwapDetail
>;

/**
 * A swap's record. The top says what happened and what it got; the rows
 * say when, through whom, for how much and where; its Zcash transactions
 * fold under "Transactions", each opening its own detail. A deposit still
 * unpaid shows its slip first, the one thing left to do.
 */
const SwapDetail: React.FunctionComponent<SwapDetailProps> = ({
  navigation,
  route,
}) => {
  const { recordId } = route.params;
  const {
    translate,
    language,
    walletChainName,
    blockExplorer,
    valueTransfers,
    info,
    addressBook,
    setAddressBook,
    addLastSnackbar,
    readOnly,
    zecPrice,
    server,
  } = useContext(ContextAppLoaded);
  const saveSheetRef = useRef<BottomSheetModal>(null);
  const { colors } = useTheme();
  const swapService = useSwapService();
  const records = useSwapRecords();
  const record = useSwapRecord(recordId);
  const nowMs = useNowMs();
  const [legsOpen, setLegsOpen] = useState<boolean>(false);
  const t = (key: string) => (translate(key) as string).trim();

  // A finished swap is no longer polled, so one that finished before the
  // tracker kept some detail is asked about once, here.
  useEffect(() => {
    if (!swapService) {
      return;
    }
    swapService
      .backfillFinishedRecord(recordId)
      .catch(err =>
        console.log(`SwapDetail: backfill failed for ${recordId}: ${err}`),
      );
  }, [swapService, recordId]);

  const close = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  }, [navigation]);

  const removeSwap = useRemoveSwap(close);

  /** Not read yet: the screen stays clear, so the one under it shows until the panel rises. */
  if (!record) {
    return <></>;
  }

  const sell = record.direction === SwapDirectionEnum.Outbound;
  const outcome = swapOutcome(record.status);
  const done = outcome === 'completed';
  const expired = outcome === 'expired';
  const refunding = isRefunding(record);
  /** Paid to a vault every user shares, so its address says nothing of this swap. */
  const sharedVault = isThorchainFamily(record.provider);
  /** A purchase whose deposit we did not find, which is not to say it wasn't sent. */
  const unfoundPurchase = expired && sharedVault && !sell;
  const sellSym = record.sellAsset.ticker ?? record.sellAsset.symbol;
  const getSym = record.receiveAsset.ticker ?? record.receiveAsset.symbol;
  const got = record.actualReceiveAmount ?? record.expectedReceiveAmount;
  const back = record.refundInfo?.refundedAmountText;
  /** The swap's USD values, kept for USD only: today's rate would misstate them in another currency. */
  const pastFiat = showsPastFiat(zecPrice);
  const usd = (amount: string, unit: number) => {
    const v = parseFloat(amount) * unit;
    return pastFiat && unit > 0 && Number.isFinite(v)
      ? `≈ ${formatUsd(v)}`
      : '';
  };

  /** What was sent was worth this: at settlement once the swap completed, at the quote before. */
  const sentValue = inputUsd(record);
  const sentUsd = pastFiat && sentValue > 0 ? `≈ ${formatUsd(sentValue)}` : '';

  const title = t(done ? 'history.swapped-pair' : 'history.swap-pair')
    .replace('{from}', sellSym)
    .replace('{to}', getSym);
  const hero =
    outcome === 'refunded'
      ? {
          amount:
            back !== undefined
              ? `−${formatAmountForDisplay((parseFloat(record.sellAmountHumanDecimal) - parseFloat(back)).toFixed(8))}`
              : formatAmountForDisplay(record.sellAmountHumanDecimal),
          unit: sellSym,
          tone: 'default' as const,
          line:
            back !== undefined
              ? `${formatAmountForDisplay(back)} ${t('swap.detail-of')} ${formatAmountForDisplay(record.sellAmountHumanDecimal)} ${sellSym} ${t('swap.detail-came-back')}`
              : '',
        }
      : expired
        ? {
            amount: `+${formatAmountForDisplay(got)}`,
            unit: getSym,
            tone: 'muted' as const,
            line: unfoundPurchase
              ? `${formatAmountForDisplay(record.sellAmountHumanDecimal)} ${sellSym}`
              : t('history.swap-not-sent').replace(
                  '{amount}',
                  `${formatAmountForDisplay(record.sellAmountHumanDecimal)} ${sellSym}`,
                ),
          }
        : {
            amount: `${done ? '+' : '≈ '}${formatAmountForDisplay(got)}`,
            unit: getSym,
            tone: done
              ? ('positive' as const)
              : outcome === 'failed'
                ? ('muted' as const)
                : ('default' as const),
            line: `−${formatAmountForDisplay(record.sellAmountHumanDecimal)} ${sellSym}${sentUsd ? ` · ${sentUsd}` : ''}`,
          };
  const pill = swapStatePill(record.status, t);

  /** The fees charged once the swap completed; the quote's estimate before. */
  const feesUsd =
    pastFiat && done && record.settledCost
      ? formatUsd(settledFeesUsd(record, record.settledCost))
      : pastFiat &&
          record.totalFeesInReceiveAsset &&
          record.fiatValueBasis.receiveUsdUnitPrice > 0
        ? usd(
            record.totalFeesInReceiveAsset,
            record.fiatValueBasis.receiveUsdUnitPrice,
          ).replace('≈ ', '')
        : record.totalFeesInReceiveAsset
          ? `${formatAmountForDisplay(record.totalFeesInReceiveAsset)} ${getSym}`
          : '';
  const reason = record.refundInfo?.refundReason ?? record.failureReason;
  /** The swap's address outside the wallet: where a sale went, or a buy's refund. */
  const outside = sell
    ? { chain: record.receiveAsset.chain, address: record.destinationAddress }
    : { chain: record.sellAsset.chain, address: record.sourceAddress };
  const outsideAddress = outside.address
    ? canonicalChainAddress(outside.chain, outside.address)
    : '';
  /** That address's contact, when it is saved. */
  const contact = outsideAddress
    ? addressBook.find(
        c =>
          c.swapChain.toUpperCase() === outside.chain.toUpperCase() &&
          c.address === outsideAddress,
      )
    : undefined;
  const canSwap = !readOnly && server.kind === 'remote' && !!swapService;
  /** A new swap the same way with the same coin, to or from that contact; the amount is left to the user. */
  const swapMore = () =>
    navigation.navigate(
      Route.Home,
      {
        screen: Route.Swap,
        params: {
          prefill: prefillFromContact(
            record.direction,
            sell ? record.receiveAsset : record.sellAsset,
            outsideAddress,
            Date.now(),
          ),
        },
      },
      { pop: true },
    );
  /** The new unified address the swap used: where a purchase landed, or a sale's refund. */
  const shieldedAddress = swapAddressOf(record);
  const depositMemo = depositMemoOf(record);
  const rows: DetailRow[] = [
    {
      label: t('swap.detail-date'),
      value: Utils.formatDate(
        record.createdAtMs,
        'MMM d, yyyy · h:mm aaa',
        language,
      ),
    },
    ...(!sell && sharedVault && isRealLegHash(record.destinationTxHash)
      ? [
          {
            label: t('swap.delivery-tx'),
            value: Utils.trimToSmall(record.destinationTxHash, 6),
            mono: true,
            copy: record.destinationTxHash,
          },
        ]
      : []),
    ...(expired
      ? [
          {
            label: t('swap.result-reason'),
            value: t(
              unfoundPurchase ? 'swap.expired-why-vault' : 'swap.expired-why',
            ),
            wrap: true,
          },
          ...(unfoundPurchase
            ? [
                {
                  label: t('swap.your-address'),
                  value: Utils.trimToSmall(record.sourceAddress, 6),
                  mono: true,
                  copy: record.sourceAddress,
                },
              ]
            : []),
          {
            label: t('swap.deposit-address'),
            value: Utils.trimToSmall(record.depositAddress, 6),
            mono: true,
            copy: record.depositAddress,
          },
          ...(depositMemo
            ? [
                {
                  label: t('swap.memo'),
                  value: depositMemo,
                  mono: true,
                  wrap: true,
                  copy: depositMemo,
                },
              ]
            : []),
        ]
      : []),
    ...(feesUsd && !expired
      ? [{ label: t('swap.review-fees'), value: feesUsd }]
      : []),
    ...(done && sell
      ? [
          {
            label: t('swap.detail-sent-to'),
            value: contact
              ? contact.label
              : Utils.trimToSmall(record.destinationAddress, 6),
            mono: !contact,
            copy: record.destinationAddress,
          },
        ]
      : []),
    ...(shieldedAddress
      ? [
          {
            label: t(
              sell
                ? 'swap.refund-address'
                : done
                  ? 'swap.detail-received-at'
                  : 'swap.detail-receive-at',
            ),
            value: Utils.trimToSmall(shieldedAddress, 6),
            mono: true,
            copy: shieldedAddress,
          },
          ...(record.swapKitInternalId
            ? [
                {
                  label: t('swap.detail-swap-id'),
                  value: Utils.trimToSmall(record.swapKitInternalId, 6),
                  mono: true,
                  copy: record.swapKitInternalId,
                },
              ]
            : []),
        ]
      : []),
    ...(!done && !expired && reason
      ? [{ label: t('swap.result-reason'), value: reason, wrap: true }]
      : []),
  ];
  const sold = `${formatAmountForDisplay(record.sellAmountHumanDecimal)} ${sellSym}`;
  /** A payment that came after the quote expired, on its way back. */
  const view = refunding
    ? {
        hero: {
          amount: formatAmountForDisplay(record.sellAmountHumanDecimal),
          unit: sellSym,
          tone: 'default' as const,
          line: t('swap.going-back-line').replace('{amount}', sold),
        },
        pill: { text: t('history.state-refunding'), tone: 'warning' as const },
        rows: [
          rows[0],
          {
            label: t('swap.result-reason'),
            value: t('swap.late-why'),
            wrap: true,
          },
          {
            label: t('swap.goes-back-to'),
            value: Utils.trimToSmall(record.sourceAddress, 6),
            copy: record.sourceAddress,
          },
        ] as DetailRow[],
      }
    : { hero, pill, rows };
  /** What never reached the wallet: struck through, without its dollars. */
  const missed =
    expired || refunding || outcome === 'refunded' || outcome === 'failed';
  /** Under the pair: what came back or was never sent; the pair says the rest. */
  const heroLine =
    expired || refunding || outcome === 'refunded' ? view.hero.line : '';
  const receivedValue = outputUsd(record);
  const receivedUsd =
    pastFiat && receivedValue > 0 ? `≈ ${formatUsd(receivedValue)}` : '';

  const hasDepositEvidence =
    isRealLegHash(record.broadcast?.txId) ||
    isRealLegHash(record.observedDepositTxHash);
  const awaitingDeposit =
    !isTerminalStatus(record.status) && !hasDepositEvidence;
  const legs = legsOf(records, valueTransfers ?? [], recordId);

  /** Didn't finish well: the Track section lists every link, SwapKit's first. */
  const troubled =
    outcome === 'failed' || outcome === 'refunded' || expired || refunding;
  const swapKitUrl = troubled ? null : buildSwapKitTrackerUrl(record);

  return (
    <SwapFlowScreen
      testID="swap.detail"
      title={t('swap.detail-title')}
      onBack={close}
      footer={
        <ButtonStack>
          {/* The last child shows on top: explorer, new quote, Delete. */}
          {canRemoveSwap(record, nowMs) && (
            <Button
              testID="swap.detail.remove"
              variant="dangerText"
              title={t('swap.delete')}
              onPress={() => removeSwap(record)}
            />
          )}
          {(expired || outcome === 'failed') && (
            <Button
              testID="swap.detail.new-quote"
              variant="primary"
              title={t('swap.get-new-quote')}
              onPress={() =>
                navigation.navigate(
                  Route.Home,
                  {
                    screen: Route.Swap,
                    params: { prefill: prefillFromRecord(record, Date.now()) },
                  },
                  { pop: true },
                )
              }
            />
          )}
          {!!swapKitUrl && (
            <Button
              testID="swap.detail.explorer"
              variant="text"
              title={t('swap.detail-view-on').replace(
                '{name}',
                'SwapKit Explorer',
              )}
              onPress={() => Linking.openURL(swapKitUrl)}
            />
          )}
        </ButtonStack>
      }
    >
      <PairHero
        title={title}
        sent={{
          asset: record.sellAsset,
          label: t(done ? 'history.sent' : 'swap.you-send'),
          amount: formatAmountForDisplay(record.sellAmountHumanDecimal),
          unit: sellSym,
          fiat: sentUsd,
        }}
        received={{
          asset: record.receiveAsset,
          label: t(done ? 'history.received' : 'swap.you-receive'),
          amount: `${done ? '+' : '≈ '}${formatAmountForDisplay(got)}`,
          unit: getSym,
          fiat: missed ? '' : receivedUsd,
          tone: done ? 'positive' : missed ? 'muted' : 'default',
          strike: missed,
        }}
      >
        <View
          style={{ alignItems: 'center', rowGap: space8, marginTop: space12 }}
        >
          {!!heroLine && (
            <Text
              variant="bodySmall"
              tone="muted"
              style={{ textAlign: 'center' }}
            >
              {heroLine}
            </Text>
          )}
          <StatusPill
            text={`${view.pill.text} · ${providerLongLabel(record.provider)}`}
            tone={view.pill.tone}
          />
        </View>
      </PairHero>

      {awaitingDeposit && (
        <View style={{ marginVertical: space12, rowGap: space12 }}>
          <Text variant="bodyStrong">
            {t(sell ? 'swap.deposit-unsent-title' : 'swap.deposit-title')}
          </Text>
          {!(sell && sharedVault) && (
            <DepositSlip record={record} paid={sell} inDetail />
          )}
        </View>
      )}

      <View style={{ marginTop: 24 }}>
        <DetailRows rows={view.rows} />
      </View>

      {refunding && (
        <Text variant="bodySmall" tone="muted" style={{ marginTop: space12 }}>
          {t('swap.late-note').replace(
            '{provider}',
            providerLongLabel(record.provider),
          )}
        </Text>
      )}

      {expired && (
        <View style={{ marginTop: space12, rowGap: space12 }}>
          <Banner
            testID="swap.detail.late-deposit"
            tone="warning"
            title={t(
              sharedVault ? 'swap.late-deposit-vault' : 'swap.late-deposit',
            )}
          />
        </View>
      )}

      {!!outside.address &&
        (!contact ? (
          <SaveContactButton
            testID="swap.detail.save-contact"
            label={t('swap.save-contact')}
            onPress={() => saveSheetRef.current?.present()}
          />
        ) : (
          canSwap && (
            <SaveContactButton
              testID="swap.detail.swap-more"
              label={t('swap.swap-more')}
              icon={SwapIcon}
              onPress={swapMore}
            />
          )
        ))}

      {legs.length > 0 && (
        <View style={{ marginTop: space12 }}>
          <FoldSection
            testID="swap.detail.legs"
            title={t('swap.detail-transactions')}
            count={legs.length}
            open={legsOpen}
            onToggle={() => setLegsOpen(open => !open)}
          >
            {legs.map((leg, index) => {
              const received = leg.kind === ValueTransferKindEnum.Received;
              return (
                <Pressable
                  kind="row"
                  key={`${leg.txid}:${leg.kind}:${legSlot(legs, leg)}`}
                  testID={`swap.detail.leg.${index}`}
                  accessibilityRole="button"
                  onPress={() =>
                    navigation.navigate(Route.SwapTransaction, {
                      recordId,
                      txid: leg.txid,
                      kind: leg.kind,
                      slot: legSlot(legs, leg),
                    })
                  }
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    columnGap: space12,
                    minHeight: 44,
                    paddingVertical: 12,
                    paddingHorizontal: 16,
                    borderTopWidth: index === 0 ? 0 : 1,
                    borderTopColor: colors.borderSubtle,
                  }}
                >
                  <View style={{ flexShrink: 1 }}>
                    <Text variant="bodySmall" style={{ fontWeight: '700' }}>
                      {legName(leg, record, t)}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {Utils.formatDate(
                        leg.time * 1000,
                        'MMM d, h:mm aaa',
                        language,
                      )}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      columnGap: space8,
                    }}
                  >
                    {isMemoLeg(leg) ? (
                      <Text variant="caption" tone="muted">
                        {`${t('history.fee')} ${formatZecAmount(leg.fee ?? 0)} ${info.currencyName}`}
                      </Text>
                    ) : (
                      <Text
                        variant="bodyStrong"
                        style={{
                          color: received ? colors.fgAccent : colors.fgDefault,
                        }}
                      >
                        {`${received ? '+' : '−'}${formatZecAmount(leg.amount)} ${info.currencyName}`}
                      </Text>
                    )}
                    <ChevronRight size={iconSizeSm} color={colors.fgMuted} />
                  </View>
                </Pressable>
              );
            })}
          </FoldSection>
        </View>
      )}

      {troubled && (
        <TrackSwap
          record={record}
          zecChainName={walletChainName}
          zecBlockExplorer={blockExplorer}
        />
      )}

      {done && lacksDelivery(record) && (
        <View style={{ marginTop: space12 }}>
          <Banner
            testID="swap.detail.no-delivery"
            tone="warning"
            title={t('swap.no-delivery')}
          />
        </View>
      )}

      {!!outside.address && (
        <SaveContactSheet
          ref={saveSheetRef}
          address={outsideAddress}
          chain={outside.chain}
          book={addressBook}
          onSave={async name => {
            setAddressBook(
              await AddressBookFileImpl.saveChainContact(
                name,
                outside.address,
                outside.chain,
              ),
            );
            addLastSnackbar(
              t('addressbook.added').replace('{name}', name),
              SnackbarDurationEnum.short,
            );
          }}
        />
      )}
    </SwapFlowScreen>
  );
};

export default SwapDetail;
