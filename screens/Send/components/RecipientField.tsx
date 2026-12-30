/* eslint-disable react-native/no-inline-styles */
import React, { useContext, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { iconSizeSm, space4, space8, space12, useTheme } from '@app/theme';
import Pressable from '@ui/primitives/Pressable';
import { AddressBookFileClass, GlobalConst } from '@app/AppState';
import { ContextAppLoaded } from '@app/context';
import { namesRecipient } from '@app/uris/recheckZnsContact';
import Utils from '@app/utils';
import {
  ADDRESS_KIND_KEY,
  isPublicKind,
  useAddressKind,
} from '@app/hooks/useAddressKind';
import Text from '@ui/primitives/Text';
import TextField, { FieldAction } from '@ui/primitives/TextField';
import ListRow from '@ui/primitives/ListRow';
import Button from '@ui/primitives/Button';
import Card from '@ui/widgets/Card';
import Avatar, { avatarCategoryOf } from '@ui/widgets/Avatar';
import { XIcon } from '@ui/primitives/Icons/XIcon';
import { ScanIcon } from '@ui/primitives/Icons/ScanIcon';
import { ClipboardPasteIcon } from '@ui/primitives/Icons/ClipboardPasteIcon';
import { ContactIcon } from '@ui/primitives/Icons/ContactIcon';
import { CheckIcon } from '@ui/primitives/Icons/CheckIcon';
import { TriangleAlert } from '@ui/primitives/Icons/TriangleAlert';
import { SearchIcon } from '@ui/primitives/Icons/SearchIcon';
import { WalletIcon } from '@ui/primitives/Icons/WalletIcon';
import Tag from '@ui/widgets/Tag';
import { OtherWalletMatch } from '@app/services/savedAddress';

/** Where a Zcash Name typed in the field stands. */
export type NameLookup =
  | { kind: 'none' }
  | { kind: 'loading'; name: string }
  | { kind: 'found'; name: string; address: string }
  | { kind: 'missing'; name: string }
  | { kind: 'failed'; name: string };

type RecipientFieldProps = {
  text: string;
  onChangeText: (text: string) => void;
  onClear: () => void;
  /** 1 a valid address, 0 nothing to judge yet, -1 not an address, contact or name, -2 a Sapling address, -3 an address kind the wallet cannot pay, -4 an expired address. */
  valid: number;
  /** The payment lands in the address's transparent receiver. */
  publicReceiver: boolean;
  /** A unified address whose Sapling receiver is passed over for Ironwood. */
  legacyReceiver: boolean;
  focused: boolean;
  onFocus: () => void;
  onBlur: () => void;
  /** The saved contact the address belongs to, when it is one. */
  contact: AddressBookFileClass | undefined;
  /** The Zcash Name the address was picked from, when it was. */
  pickedName: string;
  /** The user's other wallet the address belongs to, which is never offered as a contact. */
  otherWallet: OtherWalletMatch;
  /** Contacts whose name starts with what is typed. */
  matches: AddressBookFileClass[];
  lookup: NameLookup;
  onPickContact: (contact: AddressBookFileClass) => void;
  onPickName: (name: string, address: string) => void;
  onOpenBook: () => void;
  onScan: () => void;
  scanRef: React.RefObject<View | null>;
  onSaveContact: () => void;
  /** The address is one of this wallet's: saving it tags it instead of making a contact. */
  own: boolean;
  /** The book button is off while the field is being replaced. */
  busy: boolean;
};

/**
 * The To field of Send: an address, a contact or a Zcash Name. A contact or a
 * name becomes a token with its avatar, name and short address. Typing a name
 * opens a card under the field with the matching contacts and the Zcash Name
 * being looked up; a pasted address says its kind, and a transparent one
 * warns that the payment will be public.
 */
export default function RecipientField({
  text,
  onChangeText,
  onClear,
  valid,
  publicReceiver,
  legacyReceiver,
  focused,
  onFocus,
  onBlur,
  contact,
  pickedName,
  otherWallet,
  matches,
  lookup,
  onPickContact,
  onPickName,
  onOpenBook,
  onScan,
  scanRef,
  onSaveContact,
  own,
  busy,
}: RecipientFieldProps) {
  const { translate, addressBook } = useContext(ContextAppLoaded);
  const { colors } = useTheme();
  const t = (key: string) => (translate(key) as string).trim();
  const walletName =
    otherWallet.kind === 'wallet' ? otherWallet.wallet.name : '';
  const token = valid === 1 && (!!contact || !!pickedName || !!walletName);
  const walletTag = t('send.wallet-tag').replace('{name}', walletName);
  /** Tapped while shortened: the input comes back and takes the focus. */
  const [editing, setEditing] = useState(false);
  /**
   * A valid address not being edited reads in one line, shortened in the
   * middle so its start and end show; a tap brings the input back.
   */
  const shortened =
    valid === 1 && !token && !!text && !focused && !editing ? (
      <Pressable
        kind="row"
        // The input's own id: Maestro taps it and types into the input it brings back.
        testID="send.addressplaceholder"
        accessibilityRole="button"
        accessibilityLabel={t('send.address-acc')}
        onPress={() => setEditing(true)}
        style={{ flex: 1, paddingVertical: space12 }}
      >
        <Text variant="address" numberOfLines={1} ellipsizeMode="middle">
          {text}
        </Text>
      </Pressable>
    ) : undefined;
  const kind = useAddressKind(text);
  const transparent = valid === 1 && (publicReceiver || isPublicKind(kind));
  const searching = matches.length > 0 || lookup.kind !== 'none';

  /** A Zcash Name not in the book draws its avatar from the name. */
  const avatarFor = (name: string, color?: string) => (
    <Avatar
      kind="contact"
      name={name}
      category={avatarCategoryOf(color ?? name)}
      size="md"
    />
  );
  const searchAvatar = <Avatar kind="icon" icon={SearchIcon} size="md" />;

  const line = (icon: React.ReactNode, words: React.ReactNode) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space8 }}>
      {icon}
      {words}
    </View>
  );

  const saveContact = (
    <View style={{ marginLeft: 'auto' }}>
      <Button
        testID="send.add-address"
        variant="text"
        size="small"
        inline
        title={own ? t('send.save-tag') : t('swap.save-contact')}
        onPress={onSaveContact}
      />
    </View>
  );

  const footer =
    valid !== 1
      ? undefined
      : transparent
        ? line(
            <TriangleAlert size={iconSizeSm} color={colors.fgTransparent} />,
            <>
              <Text
                testID="send.address.transparent"
                variant="bodySmall"
                color={colors.fgTransparent}
                style={{ flexShrink: 1 }}
              >
                {t('send.to-public')}
              </Text>
              {!token && saveContact}
            </>,
          )
        : token && !legacyReceiver
          ? walletName
            ? line(
                <WalletIcon size={iconSizeSm} color={colors.fgViewOnly} />,
                <Text
                  testID="send.address.wallet"
                  variant="bodySmall"
                  color={colors.fgViewOnly}
                  style={{ flexShrink: 1 }}
                >
                  {t('send.wallet-recognized')}
                </Text>,
              )
            : undefined
          : line(
              <CheckIcon size={iconSizeSm} color={colors.fgAccent} />,
              <>
                <Text
                  testID="send.address.check"
                  variant="bodySmall"
                  tone="muted"
                  style={{ flexShrink: 1 }}
                >
                  {legacyReceiver
                    ? t('send.to-legacy-receiver')
                    : kind === 'unknown'
                      ? ''
                      : t(ADDRESS_KIND_KEY[kind])}
                </Text>
                {!token && saveContact}
              </>,
            );

  const tokenView = token ? (
    <View
      testID="send.token"
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space12,
        paddingVertical: space4,
      }}
    >
      {contact || pickedName ? (
        avatarFor(contact?.label ?? pickedName, contact?.color)
      ) : (
        <Avatar kind="wallet" size="md" />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        {contact || pickedName ? (
          <View
            style={{ flexDirection: 'row', alignItems: 'center', gap: space8 }}
          >
            <Text
              variant="bodyStrong"
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              {contact?.label ?? pickedName}
            </Text>
            {!!walletName && (
              <Tag testID="send.token.wallet" tone="viewOnly">
                {walletTag}
              </Tag>
            )}
          </View>
        ) : (
          <Text
            testID="send.token.wallet"
            variant="bodyStrong"
            color={colors.fgViewOnly}
            numberOfLines={1}
          >
            {walletTag}
          </Text>
        )}
        <Text variant="address" tone="muted" numberOfLines={1}>
          {Utils.trimToSmall(text, 6)}
        </Text>
      </View>
    </View>
  ) : undefined;

  const results = (() => {
    const rows: React.ReactNode[] = matches.map((entry, i) => (
      <ListRow
        key={`contact.${entry.label}`}
        testID={`send.result.contact.${entry.label}`}
        divider={i > 0}
        leading={avatarFor(entry.label, entry.color)}
        title={entry.label}
        subtitle={Utils.trimToSmall(entry.address, 6)}
        onPress={() => onPickContact(entry)}
      />
    ));
    if (lookup.kind === 'loading') {
      rows.push(
        <ListRow
          key="name"
          testID="send.result.name"
          divider={rows.length > 0}
          leading={searchAvatar}
          title={lookup.name}
          subtitle={t('send.name-looking')}
          trailing={<ActivityIndicator size="small" color={colors.fgMuted} />}
        />,
      );
    } else if (lookup.kind === 'missing' || lookup.kind === 'failed') {
      rows.push(
        <ListRow
          key="name"
          testID="send.result.name"
          divider={rows.length > 0}
          leading={searchAvatar}
          title={lookup.name}
          subtitle={t(
            lookup.kind === 'missing' ? 'send.name-nobody' : 'send.name-failed',
          )}
        />,
      );
    } else if (lookup.kind === 'found') {
      const saved = addressBook.find(
        entry =>
          entry.swapChain === GlobalConst.zecSwapChain &&
          namesRecipient(entry, lookup.address, lookup.name),
      );
      rows.push(
        <ListRow
          key="name"
          testID="send.result.name"
          divider={rows.length > 0}
          leading={avatarFor(lookup.name, saved?.color)}
          title={lookup.name}
          subtitle={`${
            saved
              ? t('send.name-your-contact').replace('{name}', saved.label)
              : t('send.name-not-contact')
          } · ${Utils.trimToSmall(lookup.address, 6)}`}
          onPress={() => onPickName(lookup.name, lookup.address)}
        />,
      );
    }
    return rows;
  })();

  return (
    <View style={{ gap: space8 }}>
      <TextField
        testID="send.addressplaceholder"
        label={t('send.to')}
        value={text}
        onChangeText={onChangeText}
        placeholder={t('send.to-placeholder')}
        accessibilityLabel={t('send.address-acc')}
        autoCapitalize="none"
        autoCorrect={false}
        mono={valid === 1}
        valid={valid === 1}
        error={
          valid === -1
            ? t('send.to-invalid')
            : valid === -2
              ? t('send.to-sapling')
              : valid === -3
                ? t('send.to-unsupported')
                : valid === -4
                  ? t('send.to-expired')
                  : undefined
        }
        onFocus={onFocus}
        onBlur={() => {
          setEditing(false);
          onBlur();
        }}
        autoFocus={editing}
        replacement={tokenView ?? shortened}
        footer={footer}
        trailing={
          <>
            {!!text && (
              <FieldAction
                testID="send.address.clear"
                icon={XIcon}
                label={t('clear')}
                onPress={onClear}
              />
            )}
            {!text && !token && (
              <FieldAction
                testID="send.paste-button"
                icon={ClipboardPasteIcon}
                label={t('paste')}
                onPress={async () => onChangeText(await Clipboard.getString())}
                disabled={busy}
              />
            )}
            {!token && (
              <FieldAction
                testID="send.address-book"
                icon={ContactIcon}
                label={t('addressbook.pick-title')}
                onPress={onOpenBook}
                disabled={busy}
              />
            )}
            {!token && (
              <FieldAction
                ref={scanRef}
                testID="send.scan-button"
                icon={ScanIcon}
                label={t('send.scan-acc')}
                onPress={onScan}
              />
            )}
          </>
        }
      />
      {searching && !token && (
        <View testID="send.results">
          <Card flush>
            {matches.length > 0 && (
              <Text
                variant="bodySmall"
                tone="muted"
                style={{
                  fontWeight: '600',
                  paddingHorizontal: space12,
                  paddingTop: space8,
                }}
              >
                {t('send.results-contacts')}
              </Text>
            )}
            {results}
          </Card>
        </View>
      )}
    </View>
  );
}
