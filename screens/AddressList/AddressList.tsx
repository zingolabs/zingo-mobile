/* eslint-disable react-native/no-inline-styles */
import React, { useContext, useRef, useState } from 'react';
import Pressable from '@ui/primitives/Pressable';
import { Keyboard, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BottomSheetModal } from '@gorhom/bottom-sheet';
import {
  useTheme,
  iconSizeMd,
  radiusPill,
  space4,
  space8,
  space20,
  touchTarget,
} from '@app/theme';
import { AddressKindEnum, Route, SnackbarDurationEnum } from '@app/AppState';
import { addressName } from '@app/services/addressTags';
import { AppDrawerParamList } from '@app/types';
import { ContextAppLoaded } from '@app/context';
import { deliver } from '@app/navigation/results';
import { usePinnedAddress } from '@app/hooks/usePinnedAddress';
import Utils from '@app/utils';
import Text from '@ui/primitives/Text';
import AppSheetModal from '@ui/primitives/AppSheetModal';
import FullPanel from '@ui/widgets/FullPanel';
import NewAddressTag, {
  newAddressTagTitleKey,
} from '@ui/widgets/NewAddressTag';
import TitleBar from '@ui/widgets/TitleBar';
import { XIcon } from '@ui/primitives/Icons/XIcon';
import RadioRow, { RadioList } from '@ui/widgets/RadioRow';
import { PencilIcon } from '@ui/primitives/Icons/PencilIcon';
import { TagIcon } from '@ui/primitives/Icons/TagIcon';
import { PinButton } from '@screens/Receive/components/AddressCard';
import { addressKindKey, isSaplingOnly } from '@screens/Receive/addressKind';
import { OwnAddress, useOwnAddresses } from '@screens/Receive/ownAddresses';
import { useSwapAddresses } from '@screens/Receive/useSwapAddresses';
import SwapAddresses from './SwapAddresses';

/** Long enough for the radio to show the pick before the panel leaves. */
const PICK_LEAVE_MS = 260;

type AddressListProps = NativeStackScreenProps<
  AppDrawerParamList,
  'AddressList'
>;

/**
 * Your addresses: every address of the wallet in two radio groups, the
 * shielded ones and the transparent ones, the pinned one first in its
 * group. Picking one shows it in Receive; the pin and the tag of each row
 * can be changed right here.
 */
const AddressList: React.FunctionComponent<AddressListProps> = ({
  navigation,
  route,
}) => {
  const { translate, addressBook, addLastSnackbar } =
    useContext(ContextAppLoaded);
  const { colors } = useTheme();
  const t = (key: string) => translate(key) as string;
  const { shielded: own, transparent } = useOwnAddresses();
  const swapAddresses = useSwapAddresses();
  /** A swap's address sits in its own group, not among the ones you made. */
  const shielded = own.filter(a => !swapAddresses.has(a.address));
  const swaps = own
    .flatMap(a => {
      const record = swapAddresses.get(a.address);
      return record ? [{ address: a.address, record }] : [];
    })
    .sort((a, b) => b.record.createdAtMs - a.record.createdAtMs);
  const { pin, setPin } = usePinnedAddress();
  const [current, setCurrent] = useState<string>(route.params?.current ?? '');
  const [tagging, setTagging] = useState<string>('');
  const tagSheetRef = useRef<BottomSheetModal>(null);

  const tagOf = (address: string) =>
    addressBook.find(entry => entry.own && entry.address === address);

  const close = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  const pick = (address: string) => {
    setCurrent(address);
    deliver('receive.pick', address);
    setTimeout(close, PICK_LEAVE_MS);
  };

  const togglePin = (address: string) => {
    if (pin === address) {
      setPin('');
      addLastSnackbar(t('receive.unpinned'), SnackbarDurationEnum.short);
    } else {
      setPin(address);
      addLastSnackbar(t('receive.pinned'), SnackbarDurationEnum.short);
    }
  };

  const openTag = (address: string) => {
    setTagging(address);
    tagSheetRef.current?.present();
  };
  const closeTag = () => {
    Keyboard.dismiss();
    tagSheetRef.current?.dismiss();
    setTagging('');
  };

  const row = (address: OwnAddress, index: number) => {
    const tag = tagOf(address.address)
      ? addressName(addressBook, address.address)
      : '';
    const kind = t(addressKindKey(address));
    const isT = address.addressKind === AddressKindEnum.t;
    return (
      <RadioRow
        key={address.address}
        testID={`addresslist.row.${address.address}`}
        first={index === 0}
        title={tag || kind}
        pills={
          isT
            ? [{ text: t('receive.public'), tone: 'transparent' }]
            : isSaplingOnly(address)
              ? [{ text: t('receive.legacy'), tone: 'warning' }]
              : []
        }
        sub={
          <>
            <Text variant="address">
              {Utils.trimToSmall(address.address, 8)}
            </Text>
            {tag ? ` · ${kind}` : ''}
          </>
        }
        selected={address.address === current}
        onPress={() => pick(address.address)}
        trailing={
          <>
            <PinButton
              pinned={pin === address.address}
              onPress={() => togglePin(address.address)}
            />
            <Pressable
              kind="icon"
              accessibilityRole="button"
              accessibilityLabel={t(
                tag ? 'receive.edit-tag' : 'addressbook.add-tag',
              )}
              onPress={() => openTag(address.address)}
              style={{
                width: touchTarget,
                height: touchTarget,
                borderRadius: radiusPill,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {tag ? (
                <PencilIcon size={iconSizeMd} color={colors.fgMuted} />
              ) : (
                <TagIcon size={iconSizeMd} color={colors.fgMuted} />
              )}
            </Pressable>
          </>
        }
      />
    );
  };

  /** The pinned address goes first in its group; the rest keep their order. */
  const pinnedFirst = <T extends OwnAddress>(list: T[]) =>
    [...list].sort(
      (a, b) => Number(b.address === pin) - Number(a.address === pin),
    );

  const group = (title: string, note: string) => (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        marginTop: space20,
        marginBottom: space8,
        marginHorizontal: space4,
      }}
    >
      <Text variant="bodySmall" style={{ fontWeight: '700' }}>
        {title}
      </Text>
      <Text variant="caption" tone="muted">
        {note}
      </Text>
    </View>
  );

  return (
    <FullPanel
      title={t('receive.your-addresses')}
      onBack={close}
      fit
      testID="addresslist"
    >
      <Text variant="caption" tone="muted" style={{ marginTop: space4 }}>
        {t('receive.addresses-lead')}
      </Text>
      {group(
        t('receive.group-shielded'),
        shielded.length === 1
          ? t('receive.group-count-one')
          : t('receive.group-count').replace('{n}', String(shielded.length)),
      )}
      <RadioList testID="addresslist.shielded">
        {pinnedFirst(shielded).map(row)}
      </RadioList>
      {transparent.length > 0 && (
        <>
          {group(t('receive.group-transparent'), t('receive.public-note'))}
          <RadioList testID="addresslist.transparent">
            {pinnedFirst(transparent).map(row)}
          </RadioList>
        </>
      )}
      {swaps.length > 0 && (
        <SwapAddresses
          entries={swaps}
          tagOf={address => tagOf(address)?.label}
          onViewSwap={recordId =>
            navigation.navigate(Route.SwapDetail, { recordId })
          }
        />
      )}
      <AppSheetModal
        ref={tagSheetRef}
        onDismiss={() => setTagging('')}
        header={
          <TitleBar
            title={t(newAddressTagTitleKey(tagOf(tagging)))}
            right={{
              icon: XIcon,
              accessibilityLabel: t('close'),
              onPress: closeTag,
            }}
          />
        }
      >
        {!!tagging && (
          <NewAddressTag
            address={tagging}
            current={tagOf(tagging)}
            closeSheet={closeTag}
          />
        )}
      </AppSheetModal>
    </FullPanel>
  );
};

export default AddressList;
