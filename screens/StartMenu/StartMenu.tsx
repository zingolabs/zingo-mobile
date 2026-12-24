/* eslint-disable react-native/no-inline-styles */
import { isBetaApp } from '@app/utils/ZingoAppData';
import React, { useContext, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInUp,
  FadeOut,
  ReduceMotion,
} from 'react-native-reanimated';
import {
  chipMinHeight,
  iconSizeSm,
  radiusPill,
  radiusXs,
  space4,
  space8,
  space12,
  space16,
  space20,
  space24,
  touchTarget,
  useTheme,
} from '@app/theme';

import { ContextAppLoading } from '@app/context';
import { getZingoName, getZingoVersion } from '@app/utils/ZingoAppData';
import Text from '@ui/primitives/Text';
import Button from '@ui/primitives/Button';
import Card from '@ui/widgets/Card';
import Tag from '@ui/widgets/Tag';
import ServerIcon from '@ui/widgets/ServerIcon';
import { duration, ease } from '@app/theme/motion';
import Pressable from '@ui/primitives/Pressable';
import { CheckIcon } from '@ui/primitives/Icons/CheckIcon';
import { WifiIcon } from '@ui/primitives/Icons/WifiIcon';
import { DatabaseIcon } from '@ui/primitives/Icons/DatabaseIcon';
import { XIcon } from '@ui/primitives/Icons/XIcon';
import { ChevronDown } from '@ui/primitives/Icons/Chevron';
import CurrencySheet, { useLazySheet } from '@ui/widgets/CurrencySheet';
import { useBottomActionPad } from '@app/hooks/useBottomActionPad';
import { useCompact } from '@app/hooks/useCompact';
import { useScrollEdges } from '@ui/widgets/ScrollEdges';

// The title's place in the 402 x 874 design, as a fraction of the height.
const TITLE_TOP = 294 / 874;
// Room kept above the title for the server icon.
const ICON_ROOM = 48;
const BACK_ONLINE_MS = duration.fresh;
// Exception E, the brand: the wordmark, used once, not text.
const BRAND_SIZE = 49;
const BRAND_LINE = 59;
// The found card's icon tile, and the room its title leaves for the close button.
const FOUND_TILE = 24;
const FOUND_X_ROOM = 28;

// The launch sequence, about 1.1 s: "Welcome to" rises, "Zingo" settles,
// the tagline fades, the actions arrive last.
const LAUNCH_MS = duration.hero;
const titleEnter = () =>
  FadeInUp.duration(500)
    .delay(250)
    .easing(ease.out)
    .withInitialValues({ opacity: 0, transform: [{ translateY: 12 }] })
    .reduceMotion(ReduceMotion.System);
const brandEnter = () =>
  FadeInUp.duration(650)
    .delay(370)
    .easing(ease.out)
    .withInitialValues({
      opacity: 0,
      transform: [{ translateY: 14 }, { scale: 0.97 }],
    })
    .reduceMotion(ReduceMotion.System);
const tagEnter = () =>
  FadeIn.duration(450).delay(600).reduceMotion(ReduceMotion.System);
const actionsEnter = () =>
  FadeInUp.duration(480)
    .delay(740)
    .easing(ease.out)
    .withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] })
    .reduceMotion(ReduceMotion.System);
// Going offline after the launch: the pill and the line fade in at once.
const offlineEnter = () =>
  FadeIn.duration(duration.tabFade).reduceMotion(ReduceMotion.System);
const offlineExit = () =>
  FadeOut.duration(duration.tabFade).reduceMotion(ReduceMotion.System);
const pillExit = () =>
  FadeOut.duration(duration.axis).reduceMotion(ReduceMotion.System);
// Back online, only the pill's icon and text change.
const pillSwap = () =>
  FadeIn.duration(duration.base).reduceMotion(ReduceMotion.System);

type StartMenuProps = {
  actionButtonsDisabled: boolean;
  /** Wallets a previous install left in the Keychain, and the card is not dismissed. */
  found: boolean;
  reviewFound: () => void;
  dismissFound: () => void;
  customServer: () => void;
  walletExists: boolean;
  openCurrentWallet: () => void;
  createNewWallet: () => void;
  getwalletToRestore: () => void;
};

const StartMenu: React.FunctionComponent<StartMenuProps> = ({
  actionButtonsDisabled,
  found,
  reviewFound,
  dismissFound,
  customServer,
  walletExists,
  openCurrentWallet,
  createNewWallet,
  getwalletToRestore,
}) => {
  const context = useContext(ContextAppLoading);
  const { netInfo, translate, server, fiatCurrency, setFiatCurrencyOption } =
    context;
  const {
    ref: sheetRef,
    mounted: sheetMounted,
    open: openSheet,
  } = useLazySheet();
  const { colors } = useTheme();

  const [containerH, setContainerH] = useState<number>(0);
  const bottomPad = useBottomActionPad();
  const { gap } = useCompact();
  const { edges, fades } = useScrollEdges();
  const [backOnline, setBackOnline] = useState<boolean>(false);
  const [started, setStarted] = useState<string | null>(null);
  const wasOffline = useRef<boolean>(!netInfo.isConnected);
  // Past the launch sequence, what appears no longer waits for it.
  const launched = useRef(false);
  useEffect(() => {
    const t = setTimeout(() => {
      launched.current = true;
    }, LAUNCH_MS);
    return () => clearTimeout(t);
  }, []);
  const lateEnter = () => (launched.current ? offlineEnter() : tagEnter());

  useEffect(() => {
    if (netInfo.isConnected && wasOffline.current) {
      setBackOnline(true);
      const t = setTimeout(() => setBackOnline(false), BACK_ONLINE_MS);
      wasOffline.current = false;
      return () => clearTimeout(t);
    }
    if (!netInfo.isConnected) {
      wasOffline.current = true;
      setBackOnline(false);
    }
  }, [netInfo.isConnected]);

  const offline = server.kind === 'offline';
  const noInternet = !netInfo.isConnected;
  const canAct = netInfo.isConnected || offline;
  const nonMain = server.chainName !== 'main';
  const netLabel =
    server.chainName === 'test'
      ? (translate('loadingapp.net-testnet') as string)
      : server.chainName === 'regtest'
        ? (translate('loadingapp.net-regtest') as string)
        : '';

  const link = (
    title: string,
    onPress: () => void,
    testID: string,
    small = false,
  ) => (
    <Button
      testID={testID}
      variant="text"
      inline
      size={small ? 'small' : undefined}
      disabled={actionButtonsDisabled}
      title={title}
      onPress={onPress}
    />
  );

  // Only the button that started the work collapses into its spinner; the
  // other one stays as it is and ignores presses until the work ends.
  const press = (testID: string, onPress: () => void) => () => {
    if (actionButtonsDisabled) {
      return;
    }
    setStarted(testID);
    onPress();
  };
  const busyFor = (testID: string) =>
    actionButtonsDisabled && started === testID;

  const pill = (title: string, onPress: () => void, testID: string) => (
    <View style={{ alignSelf: 'stretch' }}>
      <Button
        variant="primary"
        testID={testID}
        title={title}
        busy={busyFor(testID)}
        onPress={press(testID, onPress)}
      />
    </View>
  );

  const chip = (label: string, ok: boolean, icon?: React.ReactNode) => (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space8,
        minHeight: chipMinHeight,
        paddingHorizontal: space12,
        borderRadius: radiusPill,
        borderWidth: 1,
        borderColor: ok ? colors.borderAccent : colors.bottomSheetBorder,
        backgroundColor: ok ? colors.bgAccentSubtle : colors.bgSurface,
      }}
    >
      {icon}
      <Text variant="caption" style={{ fontWeight: '600' }}>
        {label}
      </Text>
    </View>
  );

  return (
    <View
      style={{ flex: 1 }}
      onLayout={e => setContainerH(e.nativeEvent.layout.height)}
    >
      <Animated.View
        entering={tagEnter()}
        style={{
          position: 'absolute',
          zIndex: 1,
          top: 0,
          right: space20,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space8,
        }}
      >
        {!!netLabel && <Tag tone="warning">{netLabel}</Tag>}
        <Pressable
          kind="button"
          testID="loadingapp.currency"
          onPress={openSheet}
          disabled={actionButtonsDisabled}
          accessibilityRole="button"
          accessibilityLabel={fiatCurrency}
          accessibilityHint={
            translate('settings.select-currency-placeholder') as string
          }
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space4,
              minHeight: chipMinHeight,
              paddingHorizontal: space12,
              borderRadius: radiusPill,
              borderWidth: 1,
              borderColor: colors.bottomSheetBorder,
              backgroundColor: colors.bgSurface,
            }}
          >
            <Text variant="bodySmall" style={{ fontWeight: '700' }}>
              {fiatCurrency}
            </Text>
            <ChevronDown size={iconSizeSm} color={colors.fgMuted} />
          </View>
        </Pressable>
        {isBetaApp() && (
          <Pressable
            kind="icon"
            testID="loadingapp.server"
            onPress={customServer}
            disabled={actionButtonsDisabled}
            hitSlop={8}
            accessibilityRole="button"
          >
            <ServerIcon noInternet={noInternet} offline={offline} />
          </Pressable>
        )}
      </Animated.View>

      {(noInternet || backOnline) && (
        <Animated.View
          entering={lateEnter()}
          exiting={pillExit()}
          pointerEvents="none"
          style={{
            position: 'absolute',
            zIndex: 1,
            top: space4,
            left: 0,
            right: 0,
            alignItems: 'center',
          }}
        >
          <Animated.View
            key={backOnline ? 'online' : 'offline'}
            entering={pillSwap()}
          >
            {backOnline
              ? chip(
                  translate('loadingapp.back-online') as string,
                  true,
                  <CheckIcon size={iconSizeSm} color={colors.fgAccent} />,
                )
              : chip(
                  translate('loadingapp.no-internet') as string,
                  false,
                  <WifiIcon size={iconSizeSm} color={colors.fgDanger} />,
                )}
          </Animated.View>
        </Animated.View>
      )}

      {/**
       * The title and the saved-wallet card scroll; the actions sit below
       * them at the one bottom distance. The title keeps its place in the
       * design while everything fits.
       */}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        {...edges}
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <View
          style={{
            flexGrow: 1,
            minHeight: ICON_ROOM,
            maxHeight: Math.max(ICON_ROOM, containerH * TITLE_TOP),
          }}
        />
        <View pointerEvents="none" style={{ alignItems: 'center' }}>
          <Animated.View entering={titleEnter()}>
            <Text variant="balance" style={{ fontWeight: '400' }}>
              {translate('loadingapp.welcome') as string}
            </Text>
          </Animated.View>
          <Animated.View entering={brandEnter()} style={{ marginTop: space8 }}>
            <Text
              variant="balance"
              style={{
                fontWeight: '400',
                fontSize: BRAND_SIZE,
                lineHeight: BRAND_LINE,
              }}
            >
              {getZingoName()}
            </Text>
          </Animated.View>
          <Animated.View
            entering={tagEnter()}
            style={{ marginTop: space20, paddingHorizontal: space20 }}
          >
            <Text
              variant="bodySmall"
              tone="muted"
              style={{ textAlign: 'center' }}
            >
              {translate('loadingapp.tagline') as string}
            </Text>
          </Animated.View>
          {noInternet && !found && (
            <Animated.View
              entering={lateEnter()}
              exiting={offlineExit()}
              style={{ marginTop: space8, paddingHorizontal: space24 }}
            >
              <Text
                variant="caption"
                tone="muted"
                style={{ textAlign: 'center' }}
              >
                {translate('loadingapp.offline-line') as string}
              </Text>
            </Animated.View>
          )}
        </View>

        {found && (
          <Animated.View
            entering={tagEnter()}
            style={{ marginTop: gap(space24), marginHorizontal: space24 }}
          >
            <Card>
              <View>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space8,
                    paddingRight: FOUND_X_ROOM,
                  }}
                >
                  <View
                    style={{
                      width: FOUND_TILE,
                      height: FOUND_TILE,
                      borderRadius: radiusXs,
                      backgroundColor: colors.bgAccentSubtle,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <DatabaseIcon size={iconSizeSm} color={colors.fgAccent} />
                  </View>
                  <Text variant="bodyStrong">
                    {translate('found.title') as string}
                  </Text>
                </View>
                <Text variant="bodySmall" tone="muted">
                  {translate('found.body') as string}
                </Text>
                <View style={{ marginTop: space4, alignItems: 'flex-start' }}>
                  {link(
                    translate('found.review') as string,
                    reviewFound,
                    'loadingapp.foundreview',
                    true,
                  )}
                </View>
              </View>
            </Card>
            <Pressable
              kind="icon"
              testID="loadingapp.foundnotnow"
              accessibilityRole="button"
              accessibilityLabel={translate('found.not-now') as string}
              disabled={actionButtonsDisabled}
              onPress={dismissFound}
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                width: touchTarget,
                height: touchTarget,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <XIcon size={iconSizeSm} color={colors.fgMuted} />
            </Pressable>
          </Animated.View>
        )}
        <View style={{ flexGrow: 1, minHeight: space16 }} />
      </ScrollView>
      {fades}

      <Animated.View
        entering={actionsEnter()}
        style={{
          alignItems: 'center',
          paddingHorizontal: space20,
          paddingTop: space8,
          paddingBottom: bottomPad,
        }}
      >
        {nonMain && server.kind === 'remote' && (
          <View style={{ marginBottom: space16 }}>
            {chip(
              (translate('loadingapp.connected-to') as string).replace(
                '{host}',
                server.uri.replace(/^https?:\/\//, ''),
              ),
              false,
            )}
          </View>
        )}
        {canAct &&
          link(
            translate('import.screen-title') as string,
            getwalletToRestore,
            'loadingapp.restorewalletseedufvk',
          )}
        {canAct && walletExists && (
          <View style={{ marginTop: space4 }}>
            {link(
              translate('loadingapp.createnewwallet') as string,
              createNewWallet,
              'loadingapp.createnewwallet',
            )}
          </View>
        )}
        <View style={{ marginTop: space24, alignSelf: 'stretch' }}>
          {walletExists
            ? pill(
                translate('loadingapp.opencurrentwallet') as string,
                openCurrentWallet,
                'loadingapp.opencurrentwallet',
              )
            : canAct &&
              pill(
                translate('loadingapp.createnewwallet') as string,
                createNewWallet,
                'loadingapp.createnewwallet',
              )}
        </View>
        <Text
          variant="caption"
          tone="muted"
          style={{ marginTop: space16, textAlign: 'center' }}
        >
          {getZingoVersion()}
        </Text>
      </Animated.View>
      {sheetMounted && (
        <CurrencySheet
          ref={sheetRef}
          translate={translate}
          value={fiatCurrency}
          onChange={setFiatCurrencyOption}
        />
      )}
    </View>
  );
};

export default StartMenu;
