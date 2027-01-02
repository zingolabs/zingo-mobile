/* geometry-gap: DESIGN.md known gap */
/* eslint-disable react-native/no-inline-styles */
import React, { useContext, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useScrollToTop } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useBottomActionPad } from '@app/hooks/useBottomActionPad';
import Clipboard from '@react-native-clipboard/clipboard';

import { useTheme } from '@app/theme';
import {
  AddressBookFileClass,
  AddressKindEnum,
  GlobalConst,
  Route,
  SendPageStateClass,
  SnackbarDurationEnum,
  ToAddrClass,
} from '@app/AppState';
import { AppDrawerParamList } from '@app/types';
import { ContextAppLoaded, useSwapService } from '@app/context';
import { useOptionsPanel } from '@app/context/optionsPanel';
import { SwapDirectionEnum, prefillFromContact } from '@app/swap';
import type { TokenEntryType } from '@app/swap';
import { tokenToSwapAsset } from '@screens/Swap/swapAssets';
import AddressBookFileImpl from '@app/services/AddressBookFileImpl';
import { chainDisplayName } from '@ui/widgets/chainDisplayName';
import { showConfirm } from '@app/services/showConfirm';
import { addressName } from '@app/services/addressTags';
import { deliver } from '@app/navigation/results';
import AppSheetModal from '@ui/primitives/AppSheetModal';
import Button from '@ui/primitives/Button';
import Header from '@ui/widgets/Header';
import SearchField from '@ui/widgets/SearchField';
import { ChevronDown } from '@ui/primitives/Icons/Chevron';
import ContactRow, { ROW_LINE } from './components/ContactRow';
import AddressRowHead from './components/AddressRowHead';
import ContactSwapSheet, {
  SwapCoins,
  contactSwapText,
  loadSwapCoins,
} from './components/ContactSwapSheet';
import SegmentedSwitch from '@ui/widgets/SegmentedSwitch';
import { RPCAddressScopeEnum } from '@app/walletBackend/enums/RPCAddressScopeEnum';
import ContactSheet, {
  ContactEdit,
  contactSheetTitleKey,
} from '@ui/widgets/ContactSheet';
import TitleBar from '@ui/widgets/TitleBar';
import { XIcon } from '@ui/primitives/Icons/XIcon';
import { themeTokens } from '@app/theme';
import { useScrollEdges } from '@ui/widgets/ScrollEdges';
import { dismissOnDrag } from '@ui/primitives/keyboardDismiss';
import { compareText } from '@app/utils/compareText';
import { otherWalletsOf } from '@app/services/savedAddress';

const SIDE = 22;
const SOFT_INK = themeTokens.fgMuted;
const HINT_ICON = themeTokens.fgMuted;
const FLASH_MS = 1400;

type Victim =
  { kind: 'none' } | { kind: 'contact'; contact: AddressBookFileClass };

type SwapWith =
  | { kind: 'none' }
  | { kind: 'contact'; contact: AddressBookFileClass; coins: SwapCoins };

type Tab = 'contacts' | 'wallet' | 'others';

/** One of the wallet's own addresses, as Receive offers them. */
export type MineEntry = {
  address: string;
  name: string;
  current: boolean;
  transparent: boolean;
};

type AddressBookProps = NativeStackScreenProps<
  AppDrawerParamList,
  'AddressBook'
>;

/** Contacts the book lists: other people, on the wallet's own network. */
export const listedContacts = (
  book: AddressBookFileClass[],
  walletChain: string,
  query: string,
): AddressBookFileClass[] => {
  const q = query.trim().toLowerCase();
  return book
    .filter(
      contact =>
        !contact.own &&
        (contact.chain || walletChain) === walletChain &&
        (q.length === 0 ||
          contact.label.toLowerCase().includes(q) ||
          contact.address.toLowerCase().includes(q)),
    )
    .sort((a, b) => compareText(a.label, b.label));
};

/**
 * The wallet's own addresses Receive offers, unified then external
 * transparent, each named by its kind, its number when there are several,
 * and the tag the user gave it. The newest unified one is the one Receive
 * shows.
 */
export const mineEntries = (
  addresses: {
    address: string;
    addressKind: AddressKindEnum;
    scope?: string;
  }[],
  book: AddressBookFileClass[],
  names: { unified: string; transparent: string },
  query: string,
): MineEntry[] => {
  const q = query.trim().toLowerCase();
  const unified = addresses.filter(a => a.addressKind === AddressKindEnum.u);
  const transparent = addresses.filter(
    a =>
      a.addressKind === AddressKindEnum.t &&
      a.scope === RPCAddressScopeEnum.external,
  );
  const named = (
    list: { address: string }[],
    kind: string,
    isTransparent: boolean,
  ): MineEntry[] =>
    list.map((a, i) => {
      const tag = addressName(book, a.address);
      const number = list.length > 1 ? ` ${i + 1}` : '';
      return {
        address: a.address,
        name: `${kind}${number}${tag ? ` · ${tag}` : ''}`,
        current: !isTransparent && i === list.length - 1,
        transparent: isTransparent,
      };
    });
  return [
    ...named(unified, names.unified, false),
    ...named(transparent, names.transparent, true),
  ].filter(
    m =>
      q.length === 0 ||
      m.name.toLowerCase().includes(q) ||
      m.address.toLowerCase().includes(q),
  );
};

// Other people's addresses: one list, actions under the tapped row, a sheet to
// add or edit. Opened with `pick`, the same list chooses an address for Send.
const AddressBook: React.FunctionComponent<AddressBookProps> = ({
  navigation,
  route,
}) => {
  const {
    translate,
    setAddressBook,
    addresses,
    addressBook,
    walletChainName,
    server,
    readOnly,
    addLastSnackbar,
    setSendPageState,
    wallets,
    walletId,
  } = useContext(ContextAppLoaded);
  const optionsPanel = useOptionsPanel();
  const swapService = useSwapService();
  const { colors } = useTheme();
  const { edges, fades } = useScrollEdges();
  const bottomPad = useBottomActionPad();
  const walletChain = walletChainName || server.chainName;

  const [query, setQuery] = useState('');
  const [openAddress, setOpenAddress] = useState('');
  const [flashAddress, setFlashAddress] = useState('');
  const [leavingAddress, setLeavingAddress] = useState('');
  const [edit, setEdit] = useState<ContactEdit>({
    kind: 'new',
    preset: '',
    label: '',
  });
  const [editNonce, setEditNonce] = useState(0);
  const [victim, setVictim] = useState<Victim>({ kind: 'none' });
  const [swapWith, setSwapWith] = useState<SwapWith>({ kind: 'none' });
  const [tab, setTab] = useState<Tab>('contacts');
  const pick = route.params?.pick;
  const pickChain = route.params?.chain ?? GlobalConst.zecSwapChain;
  /** Your own addresses are Zcash ones, so only a Zcash pick offers them. */
  const pickZcash = pickChain.toUpperCase() === GlobalConst.zecSwapChain;

  const scrollRef = useRef<ScrollView>(null);
  const contactSheet = useRef<BottomSheetModal>(null);
  const swapSheet = useRef<BottomSheetModal>(null);
  useScrollToTop(scrollRef);

  const canSend = !readOnly && server.kind !== 'offline';
  /** The same test as the Swap tab, which the sheet's choices land on. */
  const canSwap = !readOnly && server.kind === 'remote' && !!swapService;
  const ownAddresses = new Set((addresses ?? []).map(a => a.address));
  const contacts = listedContacts(addressBook, walletChain, query).filter(
    contact =>
      !ownAddresses.has(contact.address) &&
      (!pick || contact.swapChain.toUpperCase() === pickChain.toUpperCase()),
  );
  const mine =
    pick && pickZcash && tab === 'wallet'
      ? mineEntries(
          addresses ?? [],
          addressBook,
          {
            unified: translate('addressbook.mine-unified') as string,
            transparent: translate('addressbook.mine-transparent') as string,
          },
          query,
        )
      : [];

  const allOthers =
    pick && pickZcash && tab === 'others'
      ? otherWalletsOf(wallets, walletId, walletChain)
      : [];
  const others = allOthers.filter(w =>
    w.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  const choose = (address: string, znsAlias = '') => {
    if (pick === 'send.contact') {
      deliver('send.contact-name', znsAlias);
    }
    if (pick) {
      deliver(pick, address);
    }
    navigation.goBack();
  };

  const toast = (text: string) =>
    addLastSnackbar(text, SnackbarDurationEnum.short);

  const openContact = (next: ContactEdit) => {
    setEdit(next);
    setEditNonce(n => n + 1);
    contactSheet.current?.present();
  };

  const persist = async (book: AddressBookFileClass[]) => {
    const sorted = [...book].sort((a, b) => compareText(a.label, b.label));
    setAddressBook(sorted);
    await AddressBookFileImpl.writeAddressBook(sorted);
  };

  const save = async (
    name: string,
    address: string,
    chain: string,
    znsAlias?: string,
  ) => {
    setAddressBook(
      await AddressBookFileImpl.saveContact(
        edit.kind === 'edit' ? edit.contact : undefined,
        name,
        address,
        walletChain,
        chain,
        znsAlias,
      ),
    );
    contactSheet.current?.dismiss();
    setOpenAddress('');
    setFlashAddress(address);
    setTimeout(() => setFlashAddress(''), FLASH_MS);
    toast(
      edit.kind === 'edit'
        ? (translate('addressbook.updated') as string)
        : (translate('addressbook.added') as string).replace('{name}', name),
    );
  };

  const send = (contact: AddressBookFileClass) => {
    const sendPageState = new SendPageStateClass(new ToAddrClass(0));
    sendPageState.toaddr.to = contact.address;
    sendPageState.toaddr.znsAlias = contact.znsAlias ?? '';
    setSendPageState(sendPageState);
    // The book was opened from the options panel, which waits under it for
    // the pop. Sending leaves for the Send tab, not back to the panel.
    optionsPanel.close();
    navigation.navigate(Route.Home, { screen: Route.Send }, { pop: true });
  };

  const askSwap = async (contact: AddressBookFileClass) => {
    if (!swapService) {
      return;
    }
    setSwapWith({ kind: 'contact', contact, coins: { kind: 'loading' } });
    swapSheet.current?.present();
    const coins = await loadSwapCoins(swapService, contact.swapChain);
    // The user may have closed this sheet and opened another contact's.
    setSwapWith(current =>
      current.kind === 'contact' && current.contact === contact
        ? { ...current, coins }
        : current,
    );
  };

  const swap = (direction: SwapDirectionEnum, coin: TokenEntryType) => {
    if (swapWith.kind === 'none') {
      return;
    }
    const { contact } = swapWith;
    swapSheet.current?.dismiss();
    toast(
      contactSwapText(
        translate(
          direction === SwapDirectionEnum.Outbound
            ? 'addressbook.swap-to-toast'
            : 'addressbook.swap-from-toast',
        ) as string,
        contact,
        coin.ticker,
      ),
    );
    optionsPanel.close();
    navigation.navigate(
      Route.Home,
      {
        screen: Route.Swap,
        params: {
          prefill: prefillFromContact(
            direction,
            tokenToSwapAsset(coin),
            contact.address,
            Date.now(),
          ),
        },
      },
      { pop: true },
    );
  };

  const copy = (contact: AddressBookFileClass) => {
    Clipboard.setString(contact.address);
    toast(translate('addressbook.address-copied') as string);
  };

  const askDelete = (contact: AddressBookFileClass) =>
    showConfirm({
      title: (translate('addressbook.delete-question') as string).replace(
        '{name}',
        contact.label,
      ),
      message: translate('addressbook.delete-body') as string,
      buttons: [
        {
          text: translate('addressbook.delete') as string,
          style: 'destructive',
          onPress: () => {
            setVictim({ kind: 'contact', contact });
            setOpenAddress('');
            setLeavingAddress(contact.address);
          },
        },
        { text: translate('cancel') as string, style: 'cancel' },
      ],
    });

  const removeLeaving = async () => {
    if (victim.kind === 'none') {
      return;
    }
    const book = await AddressBookFileImpl.removeAddressBookItem(
      victim.contact.label,
      victim.contact.address,
    );
    await persist(book);
    setLeavingAddress('');
    toast(
      (translate('addressbook.deleted') as string).replace(
        '{name}',
        victim.contact.label,
      ),
    );
  };

  const emptyLine =
    query.trim().length > 0
      ? (translate('addressbook.no-match') as string).replace(
          '{query}',
          query.trim(),
        )
      : !pick
        ? (translate('addressbook.empty') as string)
        : pickZcash
          ? (translate('addressbook.no-zcash') as string)
          : (translate('addressbook.no-chain') as string).replace(
              '{chain}',
              chainDisplayName(pickChain) || pickChain,
            );

  return (
    <View
      testID="addressbook"
      style={{ flex: 1, backgroundColor: colors.bgCanvas, paddingTop: 4 }}
    >
      <Header
        title={
          translate(
            pick ? 'addressbook.pick-title' : 'addressbook.title',
          ) as string
        }
        closeScreen={() => navigation.goBack()}
        backTestID="addressbook.back"
        backAccessibilityLabel={translate('addressbook.back-acc') as string}
        noBalance={true}
        noSyncingStatus={true}
        noDrawMenu={true}
        noPrivacy={true}
        noUfvkIcon={true}
      />
      <View style={{ marginHorizontal: SIDE }}>
        <SearchField
          testID="addressbook.search"
          value={query}
          onChangeText={setQuery}
          placeholder={
            translate(
              tab === 'wallet'
                ? 'addressbook.search-mine'
                : 'addressbook.search-contacts',
            ) as string
          }
          clearLabel={translate('clear') as string}
        />
        {!!pick && pickZcash && (
          <SegmentedSwitch
            testID="addressbook.tabs"
            options={[
              {
                key: 'contacts',
                label: translate('addressbook.tab-contacts') as string,
                testID: 'addressbook.tab.contacts',
              },
              {
                key: 'wallet',
                label: translate('addressbook.tab-wallet') as string,
                testID: 'addressbook.tab.wallet',
              },
              {
                key: 'others',
                label: translate('addressbook.tab-others') as string,
                testID: 'addressbook.tab.others',
              },
            ]}
            value={tab}
            onChange={setTab}
            style={{ marginTop: 12 }}
          />
        )}
      </View>

      <ScrollView
        {...edges}
        ref={scrollRef}
        testID="addressbook.scroll-view"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={dismissOnDrag}
        style={{ flex: 1, marginTop: 12 }}
        contentContainerStyle={{
          paddingHorizontal: SIDE,
          paddingBottom: pick ? bottomPad : 16,
        }}
      >
        {tab === 'others' && pickZcash ? (
          others.length > 0 ? (
            <>
              <View
                testID="addressbook.others"
                style={{
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: colors.bottomSheetBorder,
                  backgroundColor: colors.bgSurface,
                  overflow: 'hidden',
                }}
              >
                {others.map((w, index) => (
                  <View
                    key={w.id}
                    style={{
                      borderTopWidth: index === 0 ? 0 : 1,
                      borderTopColor: ROW_LINE,
                    }}
                  >
                    <AddressRowHead
                      testID={`addressbook.others.${w.id}`}
                      name={w.name}
                      ticker=""
                      address={w.address}
                      avatar={{ kind: 'wallet' }}
                      tag={w.viewOnly ? 'viewOnly' : 'none'}
                      expanded="none"
                      onPress={() => choose(w.address)}
                    />
                  </View>
                ))}
              </View>
              <Text
                style={{
                  marginTop: 12,
                  marginHorizontal: 2,
                  color: SOFT_INK,
                  fontSize: 12,
                  lineHeight: 17,
                }}
              >
                {translate('addressbook.others-note') as string}
              </Text>
            </>
          ) : (
            <Text
              testID="addressbook.others-empty"
              style={{
                marginVertical: 26,
                marginHorizontal: 10,
                textAlign: 'center',
                color: SOFT_INK,
                fontSize: 13,
                lineHeight: 19,
              }}
            >
              {allOthers.length === 0
                ? (translate('addressbook.no-other-wallets') as string)
                : (translate('addressbook.no-match') as string).replace(
                    '{query}',
                    query.trim(),
                  )}
            </Text>
          )
        ) : tab === 'wallet' && pickZcash ? (
          mine.length > 0 ? (
            <>
              <View
                testID="addressbook.mine"
                style={{
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: colors.bottomSheetBorder,
                  backgroundColor: colors.bgSurface,
                  overflow: 'hidden',
                }}
              >
                {mine.map((m, index) => (
                  <View
                    key={m.address}
                    style={{
                      borderTopWidth: index === 0 ? 0 : 1,
                      borderTopColor: ROW_LINE,
                    }}
                  >
                    <AddressRowHead
                      testID={`addressbook.mine.${m.address}`}
                      name={m.name}
                      ticker=""
                      address={m.address}
                      avatar={{ kind: 'wallet' }}
                      tag={
                        m.transparent
                          ? 'public'
                          : m.current
                            ? 'current'
                            : 'none'
                      }
                      expanded="none"
                      onPress={() => choose(m.address)}
                    />
                  </View>
                ))}
              </View>
              <Text
                style={{
                  marginTop: 12,
                  marginHorizontal: 2,
                  color: SOFT_INK,
                  fontSize: 12,
                  lineHeight: 17,
                }}
              >
                {translate('addressbook.mine-note') as string}
              </Text>
            </>
          ) : (
            <Text
              testID="addressbook.empty"
              style={{
                marginVertical: 26,
                marginHorizontal: 10,
                textAlign: 'center',
                color: SOFT_INK,
                fontSize: 13,
                lineHeight: 19,
              }}
            >
              {(translate('addressbook.no-match') as string).replace(
                '{query}',
                query.trim(),
              )}
            </Text>
          )
        ) : contacts.length > 0 ? (
          <>
            {!pick && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: 7,
                  marginHorizontal: 2,
                  marginBottom: 10,
                }}
              >
                <ChevronDown size={20} color={HINT_ICON} />
                <Text
                  style={{
                    flexShrink: 1,
                    marginTop: 1,
                    color: SOFT_INK,
                    fontSize: 12,
                    lineHeight: 16,
                  }}
                >
                  {
                    translate(
                      canSend ? 'addressbook.hint' : 'addressbook.hint-vo',
                    ) as string
                  }
                </Text>
              </View>
            )}
            <View
              testID="addressbook.list"
              style={{
                borderRadius: 14,
                borderWidth: 1,
                borderColor: colors.bottomSheetBorder,
                backgroundColor: colors.bgSurface,
                overflow: 'hidden',
              }}
            >
              {contacts.map((contact, index) => {
                const zcash = contact.swapChain === GlobalConst.zecSwapChain;
                return (
                  <ContactRow
                    key={contact.address}
                    contact={contact}
                    first={index === 0}
                    open={!pick && openAddress === contact.address}
                    sendable={!pick && canSend && zcash}
                    swappable={!pick && canSwap && !zcash}
                    editable
                    flash={flashAddress === contact.address}
                    leaving={leavingAddress === contact.address}
                    onToggle={() =>
                      pick
                        ? choose(contact.address, contact.znsAlias)
                        : setOpenAddress(current =>
                            current === contact.address ? '' : contact.address,
                          )
                    }
                    onSwipe={() => setOpenAddress('')}
                    onSend={() => send(contact)}
                    onSwap={() => askSwap(contact)}
                    onCopy={() => copy(contact)}
                    onEdit={() => openContact({ kind: 'edit', contact })}
                    onDelete={() => askDelete(contact)}
                    onLeft={removeLeaving}
                  />
                );
              })}
            </View>
          </>
        ) : (
          <Text
            testID="addressbook.empty"
            style={{
              marginVertical: 26,
              marginHorizontal: 10,
              textAlign: 'center',
              color: SOFT_INK,
              fontSize: 13,
              lineHeight: 19,
            }}
          >
            {emptyLine}
          </Text>
        )}
      </ScrollView>
      {fades}

      {!pick && (
        <View
          style={{
            paddingHorizontal: SIDE,
            paddingTop: 12,
            paddingBottom: bottomPad,
            alignItems: 'center',
          }}
        >
          <Button
            testID="addressbook.new"
            variant="primary"
            title={translate('addressbook.new-contact') as string}
            onPress={() => openContact({ kind: 'new', preset: '', label: '' })}
          />
        </View>
      )}

      <AppSheetModal
        ref={contactSheet}
        header={
          <TitleBar
            title={translate(contactSheetTitleKey(edit)) as string}
            right={{
              icon: XIcon,
              accessibilityLabel: translate('close') as string,
              onPress: () => contactSheet.current?.dismiss(),
            }}
          />
        }
      >
        <ContactSheet
          key={`contact-${editNonce}`}
          edit={edit}
          book={addressBook}
          walletChain={walletChain}
          onSave={save}
        />
      </AppSheetModal>

      <AppSheetModal
        ref={swapSheet}
        header={
          <TitleBar
            title={
              swapWith.kind === 'contact'
                ? contactSwapText(
                    translate('addressbook.swap-title') as string,
                    swapWith.contact,
                  )
                : ''
            }
            right={{
              icon: XIcon,
              accessibilityLabel: translate('close') as string,
              onPress: () => swapSheet.current?.dismiss(),
            }}
          />
        }
      >
        {swapWith.kind === 'contact' && (
          <ContactSwapSheet
            contact={swapWith.contact}
            coins={swapWith.coins}
            onChoose={swap}
          />
        )}
      </AppSheetModal>
    </View>
  );
};

export default React.memo(AddressBook);
