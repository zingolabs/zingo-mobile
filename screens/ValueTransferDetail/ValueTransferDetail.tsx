/* eslint-disable react-native/no-inline-styles */
import React, { useContext } from 'react';
import {
  formatAmount,
  formatInteger,
  formatUsd,
  toAmountInput,
} from '@app/utils/formatAmount';
import Tag from '@ui/widgets/Tag';
import { showsPastFiat } from '@app/price/fiatQuote';
import { Linking, View } from 'react-native';
import { useAmountReveal } from '@ui/widgets/PrivateAmount';
import { maskName } from '@app/utils/reveal';
import Clipboard from '@react-native-clipboard/clipboard';
import { useNavigation } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { radiusMd, space8, useTheme, iconSizeSm } from '@app/theme';
import Pressable from '@ui/primitives/Pressable';
import {
  BlockExplorerEnum,
  ChainNameEnum,
  GlobalConst,
  Route,
  SendPageStateClass,
  SnackbarDurationEnum,
  ToAddrClass,
  TransactionActionEnum,
  ValueTransferKindEnum,
  ValueTransferType,
} from '@app/AppState';
import Utils from '@app/utils';
import { AppDrawerParamList, WalletNavigation } from '@app/types';
import { ContextAppLoaded } from '@app/context';
import { RPCValueTransfersStatusEnum } from '@app/walletBackend/enums/RPCValueTransfersStatusEnum';
import { transferStatus } from '@app/utils/transferStatus';
import { removeTransaction } from '@app/walletBackend';
import { createAlert } from '@app/services/createAlert';
import { showConfirm } from '@app/services/showConfirm';
import Text from '@ui/primitives/Text';
import Button from '@ui/primitives/Button';
import FullPanel from '@ui/widgets/FullPanel';
import { TriangleAlert } from '@ui/primitives/Icons/TriangleAlert';
import SaveContactButton from '@ui/widgets/SaveContactButton';
import { PlaneIcon } from '@ui/primitives/Icons/PlaneIcon';
import DetailRows from '@screens/Swap/components/DetailRows';
import type { DetailRow } from '@screens/Swap/components/DetailRows';
import { transferIcon } from '@screens/History/transferIcon';
import Avatar, { avatarCategoryOf } from '@ui/widgets/Avatar';
import { poolTitleKey } from '@screens/Pools/poolTitleKey';
import { ADDRESS_KIND_KEY, useAddressKind } from '@app/hooks/useAddressKind';
import { otherWalletOf } from '@app/services/savedAddress';

type ValueTransferDetailProps = NativeStackScreenProps<
  AppDrawerParamList,
  'ValueTransferDetail'
>;

/**
 * A transaction, opened from History in the static full panel: its avatar,
 * what happened, the amount at 36, today's dollars and its status, then a
 * card with the date, where it went, the pool, the fee, confirmations, the
 * transaction ID and the memo. A failed send offers to try again.
 */
const ValueTransferDetail: React.FunctionComponent<
  ValueTransferDetailProps
> = ({ route }) => {
  const navigation = useNavigation<WalletNavigation>();
  /** A tap on any amount shows them all. */
  const amounts = useAmountReveal();
  const {
    info,
    translate,
    language,
    addLastSnackbar,
    server,
    addressBook,
    addresses,
    setBackgroundError,
    netInfo,
    blockExplorer,
    setSendPageState,
    launchAddTagModal,
    readOnly,
    zecPrice,
    wallets,
    walletId,
    walletChainName,
  } = useContext(ContextAppLoaded);
  const { colors } = useTheme();
  const t = (key: string) => (translate(key) as string).trim();

  const vt: ValueTransferType = route.params?.vt ?? ({} as ValueTransferType);
  const { memo, memoUA } = Utils.splitMemo(vt.memos);
  const opReturn = (vt.opReturnData ?? []).join('\n');
  const failed = vt.status === RPCValueTransfersStatusEnum.failed;
  const received = vt.kind === ValueTransferKindEnum.Received;
  const sent = vt.kind === ValueTransferKindEnum.Sent;
  const addressKind = useAddressKind(vt.address ?? '');
  const contact = vt.address
    ? addressBook.find(entry => entry.address === vt.address)
    : undefined;
  const other =
    sent && vt.address
      ? otherWalletOf(
          wallets,
          walletId,
          walletChainName || server.chainName,
          vt.address,
        )
      : { kind: 'none' as const };
  const walletName = other.kind === 'wallet' ? other.wallet.name : '';
  const ownAddress = (address: string) =>
    !!addresses?.some(entry => entry.address === address);

  const close = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  /** What happened, in the prototype's words. */
  const head = (() => {
    switch (vt.kind) {
      case ValueTransferKindEnum.Received:
        return t('history.received');
      case ValueTransferKindEnum.Shield:
        return t('history.shield');
      case ValueTransferKindEnum.SendToSelf:
        return t('history.tx-self');
      case ValueTransferKindEnum.MemoToSelf:
        return t('history.memotoself');
      case ValueTransferKindEnum.Migration:
        return t('history.migration');
      case ValueTransferKindEnum.Rejection:
        return t('history.rejection');
      case ValueTransferKindEnum.TexDeshield:
        return t('history.texdeshield');
      default: {
        const name = contact?.label ?? walletName;
        return name
          ? t('history.sent-to').replace(
              '{name}',
              amounts.hidden ? maskName(name) : name,
            )
          : t('history.sent');
      }
    }
  })();

  const avatar = (() => {
    if (contact && sent) {
      return (
        <Avatar
          kind="contact"
          name={contact.label}
          category={avatarCategoryOf(contact.color)}
          chain={GlobalConst.zecSwapChain}
          size="lg"
        />
      );
    }
    if (walletName) {
      return <Avatar kind="wallet" size="lg" />;
    }
    /** The same drawing as the transaction's History row. */
    const { icon, danger } = transferIcon(vt);
    return <Avatar kind="icon" icon={icon} danger={danger} size="lg" />;
  })();

  const status = transferStatus(vt, t);

  /** Dollars only at the price the transfer kept: today's would read as what it was worth then. */
  const keptUsd =
    showsPastFiat(zecPrice) && vt.zecPrice && vt.zecPrice > 0
      ? formatUsd(vt.amount * vt.zecPrice)
      : '';
  /** Money in or out of the wallet only, as History's rows sign it; moves within it carry none. */
  const sign = received ? '+' : sent ? '−' : '';

  const rows: DetailRow[] = [
    {
      label: t('history.tx-date'),
      value: vt.time
        ? Utils.formatDate(vt.time * 1000, 'MMM d, yyyy · h:mm aaa', language)
        : '—',
    },
    ...(sent && vt.address
      ? [
          {
            label: t('history.tx-to'),
            value: Utils.trimToSmall(vt.address, 6),
            copy: vt.address,
            leading: contact ? (
              <Avatar
                kind="contact"
                name={contact.label}
                category={avatarCategoryOf(contact.color)}
                size="md"
              />
            ) : walletName ? (
              <Avatar kind="wallet" size="md" />
            ) : undefined,
          },
          ...(addressKind === 'unknown'
            ? []
            : [
                {
                  label: t('history.tx-address-kind'),
                  value: t(ADDRESS_KIND_KEY[addressKind]),
                },
              ]),
        ]
      : []),
    ...(vt.poolType
      ? [{ label: t('history.pool'), value: t(poolTitleKey(vt.poolType)) }]
      : []),
    ...(!received && !!vt.fee && vt.fee > 0
      ? [
          {
            label: t('history.tx-fee'),
            value: amounts.show(
              `${formatAmount(vt.fee ?? 0)} ${info.currencyName}`,
            ),
          },
        ]
      : []),
    {
      label: t('history.confirmations'),
      value:
        failed || vt.confirmations < 0 ? '—' : formatInteger(vt.confirmations),
    },
    ...(vt.txid
      ? [
          {
            label: t('history.txid'),
            value: Utils.trimToSmall(vt.txid, 6),
            copy: vt.txid,
          },
        ]
      : []),
  ];

  const explorerUrl =
    vt.txid &&
    !failed &&
    server.chainName !== ChainNameEnum.regtestChainName &&
    blockExplorer !== BlockExplorerEnum.None
      ? Utils.getBlockExplorerTxIDURL(vt.txid, server.chainName, blockExplorer)
      : '';

  /** A failed send goes back to Send with what it carried, to send again. */
  const tryAgain = () => {
    const state = new SendPageStateClass(new ToAddrClass(0));
    state.toaddr.to = vt.address ?? '';
    state.toaddr.amount = toAmountInput(vt.amount);
    state.toaddr.memo = memo ?? '';
    setSendPageState(state);
    navigation.navigate(Route.Home, { screen: Route.Send }, { pop: true });
  };

  /** Send with only this address filled: a new payment, not this one again. */
  const sendMore = () => {
    const state = new SendPageStateClass(new ToAddrClass(0));
    state.toaddr.to = vt.address ?? '';
    setSendPageState(state);
    navigation.navigate(Route.Home, { screen: Route.Send }, { pop: true });
  };

  const remove = () =>
    showConfirm({
      title: t('history.remove-title'),
      message: t('history.remove-alert'),
      buttons: [
        {
          text: t('history.remove'),
          style: 'destructive',
          onPress: async () => {
            if (!setBackgroundError || !addLastSnackbar) {
              return;
            }
            if (!netInfo.isConnected || server.kind === 'offline') {
              addLastSnackbar(t('loadedapp.connection-error'));
              return;
            }
            navigation.navigate(Route.Computing);
            const result = await removeTransaction(vt.txid);
            const action = TransactionActionEnum.remove;
            createAlert(
              setBackgroundError,
              addLastSnackbar,
              t(`history.${action}-title`),
              result.ok
                ? `${t(`history.${action}-message`)} ${result.value}`
                : `${t(`history.${action}-error`)} ${result.error.message}`,
              result.ok,
              translate,
            );
            navigation.navigate(
              Route.Home,
              { screen: Route.History },
              { pop: true },
            );
          },
        },
        { text: t('cancel'), style: 'cancel' },
      ],
    });

  return (
    <FullPanel
      testID="valuetransferdetail.scroll-view"
      title={t('history.transaction')}
      onBack={close}
      footer={
        failed || explorerUrl ? (
          <View style={{ rowGap: 8 }}>
            {/* As the swap detail: explorer, Try again, Delete, from the top. */}
            {!!explorerUrl && (
              <Button
                testID="valuetransferdetail.explorer"
                variant="text"
                title={t('history.tx-explorer')}
                onPress={() => Linking.openURL(explorerUrl)}
              />
            )}
            {failed && sent && (
              <Button
                testID="valuetransferdetail.try-again"
                variant="primary"
                title={t('history.try-again')}
                onPress={tryAgain}
              />
            )}
            {failed && vt.confirmations === 0 && (
              <Button
                testID="valuetransferdetail.remove"
                variant="dangerText"
                title={t('history.remove')}
                onPress={remove}
              />
            )}
          </View>
        ) : undefined
      }
    >
      <View style={{ alignItems: 'center', paddingTop: 8 }}>
        <View style={{ marginBottom: 12 }}>{avatar}</View>
        <Text
          variant="bodyStrong"
          style={{ fontWeight: '600', textAlign: 'center' }}
        >
          {head}
        </Text>
        {!!walletName && (
          <View style={{ marginTop: space8 }}>
            <Tag testID="valuetransferdetail.wallet" tone="viewOnly">
              {contact
                ? t('send.wallet-tag').replace(
                    '{name}',
                    amounts.hidden ? maskName(walletName) : walletName,
                  )
                : t('send.own-wallet')}
            </Tag>
          </View>
        )}
        <Pressable
          kind="link"
          accessibilityRole="button"
          disabled={!amounts.hidden}
          onPress={amounts.reveal}
          style={{ alignItems: 'center' }}
        >
          <Text
            testID="valuetransferdetail.amount"
            variant="balance"
            strike={failed}
            color={
              failed
                ? colors.fgMuted
                : received
                  ? colors.fgAccent
                  : colors.fgDefault
            }
            style={{ marginTop: 12, fontVariant: ['tabular-nums'] }}
          >
            {amounts.show(`${sign}${formatAmount(vt.amount)}`)}
            <Text variant="subtitle" tone="muted">
              {` ${info.currencyName}`}
            </Text>
          </Text>
          {!!keptUsd && (
            <Text
              variant="bodySmall"
              tone="muted"
              style={{ marginTop: 4, textAlign: 'center' }}
            >
              {amounts.show(keptUsd)}
            </Text>
          )}
        </Pressable>
        <View style={{ marginTop: 12 }}>
          <Tag tone={status.tone}>{status.text}</Tag>
        </View>
      </View>

      <View style={{ marginTop: 24 }}>
        <DetailRows rows={rows} />
      </View>

      {sent &&
        !!vt.address &&
        !ownAddress(vt.address) &&
        (!contact && !walletName ? (
          <SaveContactButton
            testID="valuetransferdetail.save-contact"
            label={t('swap.save-contact')}
            onPress={() => launchAddTagModal(vt.address ?? '')}
          />
        ) : (
          !readOnly &&
          server.kind !== 'offline' && (
            <SaveContactButton
              testID="valuetransferdetail.send-more"
              label={t('history.send-more')}
              icon={PlaneIcon}
              onPress={sendMore}
            />
          )
        ))}

      {(!!memo || !!memoUA) && (
        <View
          style={{
            marginTop: 12,
            paddingVertical: 12,
            paddingHorizontal: 16,
            rowGap: 4,
            borderRadius: radiusMd,
            borderWidth: 1,
            borderColor: colors.bottomSheetBorder,
            backgroundColor: colors.bgCanvas,
          }}
        >
          <Text variant="caption" tone="muted">
            {t('history.tx-memo')}
          </Text>
          {!!memo && (
            <Pressable
              kind="link"
              testID="valuetransferdetail.memo"
              onPress={() => {
                Clipboard.setString(memo);
                addLastSnackbar(
                  t('history.memocopied'),
                  SnackbarDurationEnum.short,
                );
              }}
            >
              <Text variant="body" selectable>
                {memo}
              </Text>
            </Pressable>
          )}
          {!!memoUA && (
            <Pressable
              kind="link"
              onPress={() => {
                Clipboard.setString(memoUA);
                if (!ownAddress(memoUA)) {
                  addLastSnackbar(
                    t('history.address-http'),
                    SnackbarDurationEnum.long,
                  );
                }
                addLastSnackbar(
                  t('history.addresscopied'),
                  SnackbarDurationEnum.short,
                );
              }}
              style={{ rowGap: 4 }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  columnGap: 4,
                }}
              >
                <Text variant="caption" tone="muted">
                  {GlobalConst.replyTo}
                </Text>
                {!ownAddress(memoUA) && (
                  <TriangleAlert size={iconSizeSm} color={colors.fgWarning} />
                )}
              </View>
              <Text variant="address">{memoUA}</Text>
            </Pressable>
          )}
        </View>
      )}

      {!!opReturn && (
        <View
          style={{
            marginTop: 12,
            paddingVertical: 12,
            paddingHorizontal: 16,
            rowGap: 4,
            borderRadius: radiusMd,
            borderWidth: 1,
            borderColor: colors.bottomSheetBorder,
            backgroundColor: colors.bgCanvas,
          }}
        >
          <Text variant="caption" tone="muted">
            {t('history.tx-op-return')}
          </Text>
          <Pressable
            kind="link"
            testID="valuetransferdetail.op-return"
            onPress={() => {
              Clipboard.setString(opReturn);
              addLastSnackbar(
                t('history.op-return-copied'),
                SnackbarDurationEnum.short,
              );
            }}
          >
            <Text variant="body" selectable>
              {opReturn}
            </Text>
          </Pressable>
        </View>
      )}
    </FullPanel>
  );
};

export default ValueTransferDetail;
