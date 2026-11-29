/* eslint-disable react-native/no-inline-styles */
import {
  KeyboardAwareScrollView,
  KeyboardAwareScrollViewRef,
} from 'react-native-keyboard-controller';
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import {
  useTheme,
  radiusMd,
  radiusPill,
  rowMinHeight,
  space8,
  space12,
  space16,
  space20,
} from '@app/theme';
import Switch from '@ui/primitives/Switch';
import { duration, ease } from '@app/theme/motion';
import {
  ChainNameEnum,
  SelectServerEnum,
  ServerType,
  ServerUrisType,
  TranslateType,
} from '@app/AppState';
import Text from '@ui/primitives/Text';
import { ServerStatus } from '@app/AppState/types/ServerStatus';
import { formatInteger } from '@app/utils/formatAmount';
import ServerRow, {
  Placement,
  useLift,
  DoneButton,
  Latency,
  RowCard,
  ScreenHeader,
  CARD_SIDE,
} from './ServerRow';
import SegmentedSwitch from '@ui/widgets/SegmentedSwitch';
import CustomServerBox from './CustomServerBox';
import SaveSheet from '@ui/widgets/SaveSheet';
import { LogLine } from './ServerLog';
import { hostOf, useCustomServer } from './useCustomServer';
import { EDGE_FADE, useScrollEdges } from '@ui/widgets/ScrollEdges';
import { BUTTON_HEIGHT } from '@ui/primitives/Button';
import { dismissOnDrag } from '@ui/primitives/keyboardDismiss';
import { useKeyboardHeight } from '@app/hooks/useKeyboardHeight';

export type ServerProps = {
  translate: (key: string) => TranslateType;
  // The network the screen opens on; the server's own by default.
  initialChain?: ChainNameEnum;
  /** The network is the wallet's for its whole life: the segments stay put. */
  networkLocked?: boolean;
  /** Why the network is set, over the servers: a viewing key carries its own. */
  networkNote?: string;
  server: ServerType;
  selectServer: SelectServerEnum;
  status: ServerStatus;
  blockHeight: string;
  // True while the host applies a choice.
  busy: boolean;
  online: boolean;
  // The recommended (Zaino) servers of every network.
  recommended: ServerUrisType[];
  latencies: Record<string, number | null>;
  onAuto: (chain: ChainNameEnum) => void;
  onPick: (server: ServerUrisType) => void;
  // Uses a custom server that passed a test; true once Zingo uses it.
  onSaveCustom: (chain: ChainNameEnum, uri: string) => Promise<boolean>;
  onOffline: (on: boolean, chain: ChainNameEnum) => void;
  onOther: (chain: ChainNameEnum) => void;
  onProbe: (chain: ChainNameEnum) => void;
  onUnreachable: () => void;
  onBack: () => void;
  // Set to a guard the host calls on a system back; true when the screen
  // handled it (an unsaved custom server asks first).
  backGuard?: React.MutableRefObject<(() => boolean) | null>;
  // Told whether a back must be held now (a test running, the question up,
  // an unsaved custom server), so the host can block the iOS swipe too.
  onGuard?: (guarded: boolean) => void;
  placement?: Placement;
};

const CARD_TOP = 98.5 / 874;
const SEGMENT_TOP = 175.5 / 874;
const BODY_TOP = 229.5 / 874;
const BODY_BOTTOM = 110;
const CHAINS: ChainNameEnum[] = [
  ChainNameEnum.mainChainName,
  ChainNameEnum.testChainName,
  ChainNameEnum.regtestChainName,
];
const LEAVE_AFTER_SAVE_MS = 1500;

const fadeIn = () =>
  FadeIn.duration(duration.base).reduceMotion(ReduceMotion.System);
const fadeOut = () =>
  FadeOut.duration(duration.fast).reduceMotion(ReduceMotion.System);
/**
 * Fades its content back in whenever `key` changes, without remounting it.
 * Keyed views with entering and exiting animations piled up when the
 * networks were tapped quickly (each tap left one copy leaving while the next
 * came in), which flickered; here a new tap just restarts the one fade.
 */
function useSwapFade(key: string, delay = 0) {
  const opacity = useSharedValue(1);
  const first = React.useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    opacity.value = withSequence(
      withTiming(0, { duration: 0 }),
      withTiming(0, { duration: delay }),
      withTiming(1, {
        duration: duration.base,
        easing: ease.standard,
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [key, delay, opacity]);
  return useAnimatedStyle(() => ({ opacity: opacity.value }));
}

const layout = () =>
  LinearTransition.duration(240)
    .easing(ease.emphasized)
    .reduceMotion(ReduceMotion.System);

const fill = (text: string, values: Record<string, string>) =>
  Object.entries(values).reduce((s, [k, v]) => s.split(`{${k}}`).join(v), text);

type StatusDotProps = { status: ServerStatus; offline: boolean };

const StatusDot: React.FC<StatusDotProps> = ({ status, offline }) => {
  const { colors } = useTheme();
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value =
      status === 'wait' && !offline
        ? withRepeat(
            withSequence(
              withTiming(1.15, { duration: 450, easing: ease.standard }),
              withTiming(0.7, { duration: 450, easing: ease.standard }),
            ),
            -1,
            true,
          )
        : withTiming(1, { duration: duration.base });
  }, [status, offline, pulse]);
  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
    opacity: 0.5 + (pulse.value - 0.7) / 0.9,
  }));
  const inner = offline
    ? colors.fgMuted
    : status === 'wait'
      ? colors.fgWarning
      : status === 'bad'
        ? colors.fgDanger
        : colors.fgAccent;
  /** The dot's halo: its colour's subtle fill. */
  const halo = offline
    ? colors.bgMutedSubtle
    : status === 'wait'
      ? colors.bgWarningSubtle
      : status === 'bad'
        ? colors.bgDangerSubtle
        : colors.bgAccentSubtle;
  return (
    <View
      style={{
        width: 16,
        height: 16,
        borderRadius: radiusPill,
        backgroundColor: halo,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Animated.View
        style={[
          {
            width: 8,
            height: 8,
            borderRadius: radiusPill,
            backgroundColor: inner,
          },
          pulseStyle,
        ]}
      />
    </View>
  );
};

// Offline fades the network switch and the lists to 40%.
const LOCK_MS = 200;
const LOCKED_OPACITY = 0.4;

const Server: React.FunctionComponent<ServerProps> = ({
  translate,
  initialChain,
  networkLocked,
  networkNote,
  server,
  selectServer,
  status,
  blockHeight,
  busy,
  online,
  recommended,
  latencies,
  onAuto,
  onPick,
  onSaveCustom,
  onOffline,
  onOther,
  onProbe,
  onUnreachable,
  onBack,
  backGuard,
  onGuard,
  placement = 'screen',
}) => {
  const { lift, onLayout } = useLift(placement, CARD_TOP);
  const { colors } = useTheme();
  const { edges, fades } = useScrollEdges();
  const scroller = useRef<KeyboardAwareScrollViewRef>(null);
  const keyboard = useKeyboardHeight();
  /**
   * The scroll view lifts a field as the keyboard rises, but skips it when the
   * field's selection arrives after the keyboard settles, which the Custom
   * host's autofocus can do on a slow device; Done then covers the row.
   */
  useEffect(() => {
    if (keyboard > 0) {
      scroller.current?.assureFocusedInputVisible();
    }
  }, [keyboard]);
  const t = (key: string, values: Record<string, string> = {}) =>
    fill(translate(`server.${key}`) as string, values);
  const offline = server.kind === 'offline';
  const [tab, setTab] = useState<ChainNameEnum>(
    initialChain ??
      (CHAINS.includes(server.chainName) ? server.chainName : CHAINS[0]),
  );
  // The network whose Custom row is open without being the saved choice.
  const [customOpen, setCustomOpen] = useState<ChainNameEnum | null>(null);
  const [asking, setAsking] = useState(false);
  const [shakes, setShakes] = useState<Record<string, number>>({});

  const netName = (chain: ChainNameEnum) =>
    translate(
      chain === ChainNameEnum.testChainName
        ? 'settings.value-chainname-test'
        : chain === ChainNameEnum.regtestChainName
          ? 'settings.value-chainname-regtest'
          : 'settings.value-chainname-main',
    ) as string;

  const custom = useCustomServer({
    translate,
    online,
    networkLocked,
    savedUri: chain =>
      server.kind === 'remote' &&
      selectServer === SelectServerEnum.custom &&
      server.chainName === chain
        ? server.uri
        : null,
    netName,
    onSave: onSaveCustom,
  });

  useEffect(() => {
    onProbe(tab);
  }, [tab, onProbe]);

  const regtest = tab === ChainNameEnum.regtestChainName;
  const onTab = !offline && server.chainName === tab;
  const customSelected =
    regtest ||
    customOpen === tab ||
    (onTab && customOpen === null && selectServer === SelectServerEnum.custom);
  const isAuto =
    onTab && customOpen !== tab && selectServer === SelectServerEnum.auto;
  const pickedUri =
    onTab &&
    customOpen !== tab &&
    server.kind === 'remote' &&
    selectServer === SelectServerEnum.list
      ? server.uri
      : null;
  const rows = recommended.filter(s => s.chainName === tab && !s.obsolete);
  const otherPicked = !!pickedUri && !rows.some(s => s.uri === pickedUri);
  const fastest = rows
    .filter(s => typeof latencies[s.uri] === 'number')
    .sort(
      (a, b) => (latencies[a.uri] as number) - (latencies[b.uri] as number),
    )[0];

  const draft = custom.draft(tab);
  const saved = custom.savedSame(tab);
  const dirty = !offline && !!draft.host.trim() && customSelected && !saved;
  const working = custom.working !== null;
  const locked = busy || offline || working;
  const lock = useSharedValue(offline ? LOCKED_OPACITY : 1);
  useEffect(() => {
    lock.value = withTiming(offline ? LOCKED_OPACITY : 1, {
      duration: LOCK_MS,
      easing: ease.standard,
    });
  }, [offline, lock]);
  const lockStyle = useAnimatedStyle(() => ({ opacity: lock.value }));

  const cardName = offline
    ? t('offline')
    : server.kind === 'remote'
      ? selectServer === SelectServerEnum.auto
        ? `${hostOf(server.uri)} ${t('automatic-suffix')}`
        : hostOf(server.uri)
      : '';
  const cardSub = offline
    ? t('offline-card')
    : !online && status !== 'wait'
      ? t('card-no-internet')
      : status === 'wait'
        ? t('connecting')
        : status === 'bad'
          ? t('card-bad', { net: netName(server.chainName) })
          : t('card-connected', {
              net: netName(server.chainName),
              height: blockHeight && formatInteger(Number(blockHeight)),
            });
  const cardStatus: ServerStatus =
    !offline && !online && status !== 'wait' ? 'bad' : status;

  // A saved custom server says how it is doing until it is tested again.
  const log: LogLine[] =
    draft.log.length === 0 && saved && status !== 'wait'
      ? [
          {
            final: true,
            tone: status === 'bad' ? 'bad' : 'ok',
            text: t(status === 'bad' ? 'saved-bad' : 'saved-ok'),
          },
        ]
      : draft.log;
  const result =
    draft.tested !== null
      ? true
      : log.some(l => l.final && l.tone === 'bad')
        ? false
        : undefined;

  const leave = () => {
    if (working || asking) {
      return;
    }
    if (dirty) {
      setAsking(true);
      return;
    }
    onBack();
  };
  const guarded = working || asking || dirty;
  useEffect(() => onGuard?.(guarded), [guarded, onGuard]);
  if (backGuard) {
    backGuard.current = () => {
      if (working || asking || dirty) {
        leave();
        return true;
      }
      return false;
    };
  }

  const changeTab = (chain: ChainNameEnum) => {
    if (working || chain === tab) {
      return;
    }
    setCustomOpen(null);
    setTab(chain);
    if (
      !offline &&
      chain !== ChainNameEnum.regtestChainName &&
      chain !== server.chainName
    ) {
      onAuto(chain);
    }
  };

  const switchTo = (chain: ChainNameEnum) => {
    custom.seed(chain, draft.host, draft.port);
    setCustomOpen(
      chain === ChainNameEnum.regtestChainName ||
        (server.chainName === chain && selectServer === SelectServerEnum.custom)
        ? null
        : chain,
    );
    setTab(chain);
    custom.test(chain);
  };

  const pickRecommended = (s: ServerUrisType) => {
    if (latencies[s.uri] === null) {
      setShakes(k => ({ ...k, [s.uri]: (k[s.uri] ?? 0) + 1 }));
      onUnreachable();
      return;
    }
    setCustomOpen(null);
    if (pickedUri !== s.uri) {
      onPick(s);
    }
  };

  /**
   * A network switch only cross-fades the lists: the cards under them take
   * their new place at once. They glide only when the Custom box opens or
   * closes on the same network.
   */
  const shownTab = React.useRef(tab);
  useEffect(() => {
    shownTab.current = tab;
  }, [tab]);
  const glide = shownTab.current === tab ? layout() : undefined;

  const customBlock = (
    <CustomServerBox
      chain={tab}
      host={draft.host}
      port={draft.port}
      log={log}
      shown={draft.log.length === 0 ? log.length : draft.shown}
      result={result}
      saved={saved}
      working={custom.working}
      disabled={busy || offline}
      shake={custom.shake}
      pulse={custom.pulse}
      autoFocus={customOpen === tab}
      labels={{
        test: t('test'),
        save: t('save'),
        saved: t('saved'),
        details: t('details'),
        host: t('host-placeholder'),
        hostRegtest: t('host-placeholder-regtest'),
        port: t('port'),
        done: {
          confirm: translate('confirm') as string,
          hide: translate('hide-keyboard') as string,
        },
      }}
      onHost={text => custom.setHost(tab, text)}
      onPort={text => custom.setPort(tab, text)}
      onTest={() => custom.test(tab)}
      onSave={() => custom.save(tab)}
      onSwitch={switchTo}
    />
  );

  const body = regtest ? (
    <>
      <Text
        variant="bodySmall"
        tone="muted"
        style={{
          marginHorizontal: CARD_SIDE,
          marginTop: space8,
          marginBottom: space16,
          fontWeight: '600',
        }}
      >
        {t('regtest-label')}
      </Text>
      <View style={{ marginHorizontal: CARD_SIDE }}>{customBlock}</View>
    </>
  ) : (
    <>
      <RowCard>
        <ServerRow
          testID="server.auto"
          first
          title={t('automatic')}
          sub={
            fastest ? t('fastest', { host: hostOf(fastest.uri) }) : undefined
          }
          selected={isAuto}
          disabled={locked}
          onPress={() => {
            setCustomOpen(null);
            if (!isAuto) {
              onAuto(tab);
            }
          }}
        />
        {rows.map(s => (
          <ServerRow
            key={s.uri}
            testID={`server.pick.${hostOf(s.uri)}`}
            title={hostOf(s.uri)}
            sub={s.region}
            selected={pickedUri === s.uri}
            disabled={locked}
            shake={shakes[s.uri] ?? 0}
            right={
              <Latency
                ms={latencies[s.uri]}
                notResponding={t('not-responding')}
              />
            }
            onPress={() => pickRecommended(s)}
          />
        ))}
      </RowCard>
      <Animated.View layout={glide} style={{ marginTop: 14 }}>
        <RowCard>
          <ServerRow
            testID="server.other"
            first
            title={t('other')}
            selected={otherPicked}
            disabled={locked}
            chevron
            onPress={() => onOther(tab)}
          />
          <ServerRow
            testID="server.custom"
            title={t('custom')}
            selected={customSelected}
            disabled={locked}
            onPress={() => {
              if (!customSelected) {
                setCustomOpen(tab);
              }
            }}
          />
          {customSelected && (
            <Animated.View
              entering={fadeIn()}
              exiting={fadeOut()}
              style={{ paddingHorizontal: space16, paddingBottom: space16 }}
            >
              {customBlock}
            </Animated.View>
          )}
        </RowCard>
      </Animated.View>
    </>
  );

  const cardFade = useSwapFade(`${cardName}|${cardSub}`);
  const bodyFade = useSwapFade(tab, duration.fast);

  return (
    <View style={{ flex: 1 }} onLayout={onLayout}>
      <View
        testID="server.card"
        accessible
        style={{
          position: 'absolute',
          left: space20,
          right: space20,
          top: `${CARD_TOP * 100}%`,
          marginTop: -lift,
          minHeight: rowMinHeight,
          borderRadius: radiusMd,
          backgroundColor: colors.bgSurface,
          borderWidth: 1,
          borderColor: colors.bottomSheetBorder,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: space16,
          paddingVertical: space8,
          gap: space12,
        }}
      >
        <StatusDot status={cardStatus} offline={offline} />
        <Animated.View style={[{ flex: 1, minWidth: 0 }, cardFade]}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {cardName}
          </Text>
          <Text
            testID="server.card.sub"
            variant="bodySmall"
            tone="muted"
            numberOfLines={1}
          >
            {cardSub}
          </Text>
        </Animated.View>
      </View>

      <SegmentedSwitch
        testID="server.segments"
        options={CHAINS.map(chain => ({
          key: chain,
          label: netName(chain),
          testID: `server.net.${chain}`,
        }))}
        value={tab}
        onChange={changeTab}
        disabled={locked || networkLocked}
        style={[
          {
            position: 'absolute',
            left: space20,
            right: space20,
            top: `${SEGMENT_TOP * 100}%`,
            marginTop: -lift,
          },
          lockStyle,
        ]}
      />

      {/**
       * The position sits on a wrapper: on Android the scroll view lives in
       * a full-screen container of the library's, which took the taps of the
       * network switch above it.
       */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: `${BODY_TOP * 100}%`,
          marginTop: -lift,
          bottom: BODY_BOTTOM,
        }}
      >
        {/** Done rides the keyboard, so the focused field stops above it
            with Test and Save, the row below it, in view. */}
        <KeyboardAwareScrollView
          ref={scroller}
          {...edges}
          bottomOffset={
            2 * BUTTON_HEIGHT + space8 + space12 + space16 + EDGE_FADE
          }
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 16 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={dismissOnDrag}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View
            style={[lockStyle, bodyFade]}
            pointerEvents={offline ? 'none' : 'auto'}
          >
            {!!networkNote && (
              <Text
                variant="caption"
                tone="muted"
                style={{
                  marginHorizontal: CARD_SIDE,
                  marginTop: space8,
                  marginBottom: space8,
                }}
              >
                {networkNote}
              </Text>
            )}
            {body}
          </Animated.View>
          <Animated.View
            layout={glide}
            style={{
              marginHorizontal: CARD_SIDE,
              marginTop: space16,
              minHeight: rowMinHeight,
              borderRadius: radiusMd,
              backgroundColor: colors.bgSurface,
              borderWidth: 1,
              borderColor: colors.bottomSheetBorder,
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: space8,
              paddingHorizontal: space16,
              gap: space12,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">{t('offline')}</Text>
              <Text variant="bodySmall" tone="muted">
                {t('offline-sub')}
              </Text>
            </View>
            <Switch
              testID="server.offline"
              value={offline}
              disabled={busy || working}
              accessibilityLabel={t('offline')}
              onValueChange={() => {
                setCustomOpen(null);
                if (offline && regtest) {
                  setTab(ChainNameEnum.mainChainName);
                }
                onOffline(!offline, tab);
              }}
            />
          </Animated.View>
        </KeyboardAwareScrollView>
        {fades}
      </View>

      <DoneButton
        testID="server.done"
        title={t('done')}
        onPress={leave}
        disabled={busy || working}
      />
      {placement !== 'belowHeader' && (
        <ScreenHeader
          testID="server.back"
          title={t('title')}
          onBack={leave}
          disabled={busy || working}
        />
      )}
      {asking && (
        <SaveSheet
          testID="server.unsaved"
          title={t('unsaved-title')}
          body={
            t(draft.tested !== null ? 'unsaved-tested' : 'unsaved-untested', {
              host: draft.host.trim(),
            }) +
            t('unsaved-keeps', {
              current: offline ? t('unsaved-offline') : cardName,
            })
          }
          saveLabel={t('save')}
          discardLabel={t('dont-save')}
          keepLabel={t('keep-editing')}
          onKeep={() => setAsking(false)}
          onDiscard={() => {
            setAsking(false);
            custom.forget(tab);
            setCustomOpen(null);
            onBack();
          }}
          onSave={async () => {
            setAsking(false);
            if (await custom.save(tab)) {
              setTimeout(onBack, LEAVE_AFTER_SAVE_MS);
            }
          }}
        />
      )}
    </View>
  );
};

export default Server;
