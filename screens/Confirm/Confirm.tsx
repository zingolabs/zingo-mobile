/* eslint-disable react-native/no-inline-styles */
import React, { useContext, useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';

import Text from '@ui/primitives/Text';
import Button from '@ui/primitives/Button';
import ButtonStack from '@ui/primitives/ButtonStack';
import FullPanel from '@ui/widgets/FullPanel';
import Banner from '@ui/widgets/Banner';
import { ArrowUpIcon } from '@ui/primitives/Icons/ArrowUpIcon';
import { space8, space16, useTheme } from '@app/theme';
import { ContextAppLoaded } from '@app/context';
import { useAuthorize } from '@app/hooks/useAuthorize';
import DetailRows, { DetailRow } from '@screens/Swap/components/DetailRows';
import NymNote from '@screens/Swap/components/NymNote';
import Avatar, { avatarCategoryOf } from '@ui/widgets/Avatar';
import Tag from '@ui/widgets/Tag';
import {
  ADDRESS_KIND_KEY,
  isPublicKind,
  useAddressKind,
} from '@app/hooks/useAddressKind';

import { AppDrawerParamList } from '@app/types';
import Utils from '@app/utils';
import { deliver } from '@app/navigation/results';
import { sendSubject } from '@screens/Send/sendSubject';
import { fiatQuote } from '@app/price/fiatQuote';
import { formatAmount, formatFiat } from '@app/utils/formatAmount';
import { sendPermit } from '@app/walletBackend/transforms/sendPermit';
import { namesRecipient } from '@app/uris/recheckZnsContact';
import { otherWalletOf } from '@app/services/savedAddress';
import { GlobalConst, Route, ProposalPoolsType } from '@app/AppState';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

type ConfirmProps = NativeStackScreenProps<AppDrawerParamList, 'Confirm'>;

const poolCrossingKey = ({
  source,
  destination,
}: ProposalPoolsType): string | null => {
  if (source.length === 0 || destination.length === 0) {
    return null;
  }
  if (destination.includes('transparent')) {
    return 'send.deshielded';
  }
  return new Set([...source, ...destination]).size === 1
    ? 'send.private'
    : 'send.amountrevealed';
};

/**
 * The review of a send, in the full panel: who it goes to with their avatar,
 * the amount at 36 with its value, then privacy, memo, fee and total; a
 * transparent recipient warns that it is public, and the Nym note says the
 * send goes through the mixnet.
 */
const Confirm: React.FunctionComponent<ConfirmProps> = ({
  navigation,
  route,
}) => {
  const context = useContext(ContextAppLoaded);
  const {
    info,
    translate,
    zecPrice,
    defaultUnifiedAddress,
    server,
    addressBook,
    wallets,
    walletId,
    walletChainName,
  } = context;
  const { colors } = useTheme();
  const t = (key: string) => translate(key) as string;
  const quote = fiatQuote(zecPrice, server, server.chainName);
  const permit = sendPermit(context);

  const authorize = useAuthorize();
  /** One press sends once, however long the device lock takes to answer. */
  const sending = useRef(false);

  const {
    calculatedFee,
    proposalPools,
    sendAllAmount,
    sendPageState,
    znsCheck = { kind: 'none' },
  } = route.params;
  const to = sendPageState.toaddr;

  const memoTotal = Utils.buildMemo(
    to.memo,
    to.includeUAMemo,
    defaultUnifiedAddress,
  );
  const amount = Utils.parseStringLocaleToNumberFloat(to.amount);
  const total = amount + calculatedFee;

  const zcashBook = useMemo(
    () =>
      addressBook.filter(
        entry =>
          entry.chain === server.chainName &&
          entry.swapChain === GlobalConst.zecSwapChain,
      ),
    [addressBook, server.chainName],
  );
  const contact = useMemo(
    () => zcashBook.find(entry => namesRecipient(entry, to.to, to.znsAlias)),
    [zcashBook, to.to, to.znsAlias],
  );
  const savedFromName = to.znsAlias
    ? undefined
    : zcashBook.find(entry => !!entry.znsAlias && entry.address === to.to);
  const kind = useAddressKind(to.to);
  const kindText = kind === 'unknown' ? '' : t(ADDRESS_KIND_KEY[kind]);
  /** Another of the user's wallets, by the address it offers the others; a name reached through ZNS is not one. */
  const other = to.znsAlias
    ? { kind: 'none' as const }
    : otherWalletOf(
        wallets,
        walletId,
        walletChainName || server.chainName,
        to.to,
      );
  const walletName = other.kind === 'wallet' ? other.wallet.name : '';
  const who = contact?.label ?? (to.znsAlias || walletName);

  const close = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  // Send, beneath this screen, runs the proposal once more on entry.
  useEffect(() => {
    deliver('send.propose', '');
  }, []);

  const privacyKey = poolCrossingKey(proposalPools);
  const unit = info.currencyName;
  const rows: DetailRow[] = [
    {
      label: t('send.confirm-privacy-level'),
      value: privacyKey ? t(privacyKey) : '-',
      badge: t('send.nym-enhanced'),
    },
    ...(memoTotal
      ? [{ label: t('send.memo'), value: memoTotal, wrap: true }]
      : []),
    {
      label: t('send.network-fee'),
      value: `${formatAmount(calculatedFee)} ${unit}`,
    },
    { label: t('send.total'), value: `${formatAmount(total)} ${unit}` },
  ];

  const avatar = contact ? (
    <Avatar
      kind="contact"
      name={contact.label}
      category={avatarCategoryOf(contact.color)}
      size="lg"
    />
  ) : to.znsAlias ? (
    <Avatar
      kind="contact"
      name={to.znsAlias}
      category={avatarCategoryOf(to.znsAlias)}
      size="lg"
    />
  ) : walletName ? (
    <Avatar kind="wallet" size="lg" />
  ) : (
    <Avatar kind="icon" icon={ArrowUpIcon} size="lg" />
  );

  return (
    <FullPanel
      title={t('send.review')}
      onBack={close}
      testID="send.confirm.scroll-view"
      footer={
        <View>
          {permit.kind === 'error' && (
            <Text
              testID="send.confirm.refusal"
              variant="caption"
              tone="muted"
              style={{ textAlign: 'center', marginBottom: 12 }}
            >
              {t(permit.errorKey)}
            </Text>
          )}
          <ButtonStack>
            <Button variant="quiet" title={t('cancel')} onPress={close} />
            <Button
              testID="send.confirm.button"
              variant="nym"
              title={
                znsCheck.kind === 'changed'
                  ? t('send.confirm-nym-new')
                  : sendAllAmount
                    ? t('send.confirm-nym-all')
                    : t('send.confirm-nym')
              }
              onPress={async () => {
                if (sending.current) {
                  return;
                }
                sending.current = true;
                if (!(await authorize())) {
                  sending.current = false;
                  return;
                }
                // The review leaves the stack: back from the sending screen
                // never reopens a send that has gone.
                navigation.replace(Route.Computing, {
                  subject: sendSubject(to, addressBook),
                });
                deliver('send.confirm', '');
              }}
              disabled={permit.kind === 'error'}
            />
          </ButtonStack>
        </View>
      }
    >
      <View style={{ alignItems: 'center', paddingTop: 8 }}>
        <View style={{ marginBottom: 12 }}>{avatar}</View>
        <Text
          variant="caption"
          style={{
            color: colors.fgNym,
            fontWeight: '600',
            textTransform: 'uppercase',
            marginBottom: 8,
          }}
        >
          {t('send.nym-processing-title')}
        </Text>
        <Text
          variant="bodyStrong"
          style={{ fontWeight: '600', textAlign: 'center' }}
        >
          {who ? (
            t('send.sending-to').replace('{who}', who)
          ) : (
            <>
              {t('send.sending-to').replace('{who}', '')}
              <Text variant="address">{Utils.trimToSmall(to.to, 6)}</Text>
            </>
          )}
        </Text>
        <Text
          variant="caption"
          tone="muted"
          style={{ marginTop: 4, textAlign: 'center' }}
        >
          {who ? (
            <>
              <Text variant="address">{Utils.trimToSmall(to.to, 6)}</Text>
              {kindText ? ` · ${kindText}` : ''}
            </>
          ) : (
            kindText
          )}
        </Text>
        {!!walletName && (
          <View style={{ marginTop: space8 }}>
            <Tag testID="send.confirm.wallet" tone="viewOnly">
              {contact
                ? t('send.wallet-tag').replace('{name}', walletName)
                : t('send.own-wallet')}
            </Tag>
          </View>
        )}
        <Text
          testID="send.confirm.amount"
          variant="balance"
          style={{ marginTop: 12, fontVariant: ['tabular-nums'] }}
        >
          {formatAmount(amount)}
          <Text variant="subtitle" tone="muted">{` ${unit}`}</Text>
        </Text>
        {quote.kind === 'quote' && (
          <Text
            testID="send.confirm.fiat"
            variant="bodySmall"
            tone="muted"
            style={{ marginTop: 4, fontVariant: ['tabular-nums'] }}
          >
            {formatFiat(amount * quote.price, quote.currency)}
          </Text>
        )}
      </View>
      <View style={{ marginTop: 24 }}>
        <DetailRows rows={rows} />
      </View>
      {znsCheck.kind === 'changed' && (
        <View testID="send.confirm.zns-changed" style={{ marginTop: space16 }}>
          <Banner
            tone="warning"
            title={t('send.zns-changed-title').replace(
              '{name}',
              znsCheck.alias,
            )}
          >
            {t(
              znsCheck.typed ? 'send.zns-changed-typed' : 'send.zns-changed',
            ).replace('{previous}', Utils.trimToSmall(znsCheck.previous, 6))}
          </Banner>
        </View>
      )}
      {!!savedFromName && (
        <Text
          testID="send.confirm.zns-address-only"
          variant="caption"
          tone="muted"
          style={{ marginTop: space16, textAlign: 'center' }}
        >
          {t('send.zns-address-only')
            .replace('{name}', savedFromName.label)
            .replace(/\{alias\}/g, savedFromName.znsAlias ?? '')}
        </Text>
      )}
      {znsCheck.kind === 'unchecked' && (
        <Text
          testID="send.confirm.zns-unchecked"
          variant="caption"
          tone="muted"
          style={{ marginTop: space16, textAlign: 'center' }}
        >
          {t('send.zns-unchecked').replace('{name}', znsCheck.alias)}
        </Text>
      )}
      {isPublicKind(kind) && (
        <View style={{ marginTop: space16 }}>
          <Banner
            tone="warning"
            title={t(
              kind === 'pqTransparent'
                ? 'send.review-pq'
                : 'send.review-transparent',
            )}
          />
        </View>
      )}
      <View style={{ marginTop: space16 }}>
        <NymNote text={t('send.nym-warning')} />
      </View>
    </FullPanel>
  );
};

export default Confirm;
