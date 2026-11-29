/* eslint-disable react-native/no-inline-styles */
import React, { useContext, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  FadeOut,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radiusMd, space4, space8, space12, useTheme } from '@app/theme';
import { duration, ease } from '@app/theme/motion';
import { ContextAppLoaded } from '@app/context';
import {
  TourRect,
  TourTargetId,
  useTourStage,
} from '@app/context/spotlightTour';
import Pressable from '@ui/primitives/Pressable';
import Text from '@ui/primitives/Text';
import Button from '@ui/primitives/Button';
import Tag from '@ui/widgets/Tag';

const AnimatedRect = Animated.createAnimatedComponent(Rect);
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The screen with a rounded hole cut out, filled even-odd. */
const scrimPath = (
  W: number,
  H: number,
  x: number,
  y: number,
  w: number,
  h: number,
) => {
  'worklet';
  const r = Math.min(radiusMd, w / 2, h / 2);
  return (
    `M0 0H${W}V${H}H0Z` +
    `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}` +
    `V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}` +
    `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}` +
    `V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
  );
};

/** The hole's margin around its target, and its distance from the screen's edges. */
const PAD = 6;
const EDGE = 4;
/** The smallest hole, for a target that measures next to nothing. */
const MIN_HOLE = 20;

const glide = {
  duration: duration.medium,
  easing: ease.out,
  reduceMotion: ReduceMotion.System,
};

const COPY: Record<TourTargetId, string> = {
  balance: 'balance',
  sync: 'sync',
  receive: 'receive',
  send: 'send',
  swap: 'swap',
  menu: 'menu',
  seed: 'seed',
  seedCard: 'seed-card',
  transparent: 'transparent',
};

/** The screen dimmed around the tour's target, and the card that explains it. */
export default function SpotlightTourOverlay() {
  const { run, width, height, next, back, finish } = useTourStage();
  if (run.kind !== 'running' || run.spot.kind !== 'shown') {
    return null;
  }
  return (
    <Spotlight
      rect={run.spot.rect}
      step={run.steps[run.index]}
      index={run.index}
      count={run.steps.length}
      contextual={run.tour === 'transparent'}
      width={width}
      height={height}
      next={next}
      back={back}
      finish={finish}
    />
  );
}

function Spotlight({
  rect,
  step,
  index,
  count,
  contextual,
  width,
  height,
  next,
  back,
  finish,
}: {
  rect: TourRect;
  step: TourTargetId;
  index: number;
  count: number;
  contextual: boolean;
  width: number;
  height: number;
  next: () => void;
  back: () => void;
  finish: () => void;
}) {
  const { colors } = useTheme();
  const { translate } = useContext(ContextAppLoaded);
  const t = (key: string) => translate(key) as string;
  const insets = useSafeAreaInsets();
  const [cardH, setCardH] = useState(0);

  const x = Math.max(EDGE, rect.x - PAD);
  const y = Math.max(EDGE, rect.y - PAD);
  const w = Math.min(
    width - x - EDGE,
    Math.max(MIN_HOLE, rect.width + PAD * 2),
  );
  const h = Math.max(MIN_HOLE, rect.height + PAD * 2);
  const roomBelow = height - insets.bottom - (y + h);
  const cardTop =
    roomBelow >= cardH + space12 * 2
      ? y + h + space12
      : Math.max(insets.top + space12, y - cardH - space12);

  const hx = useSharedValue(x);
  const hy = useSharedValue(y);
  const hw = useSharedValue(w);
  const hh = useSharedValue(h);
  const top = useSharedValue(cardTop);
  const shown = useSharedValue(0);

  useEffect(() => {
    hx.value = withTiming(x, glide);
    hy.value = withTiming(y, glide);
    hw.value = withTiming(w, glide);
    hh.value = withTiming(h, glide);
  }, [x, y, w, h, hx, hy, hw, hh]);

  useEffect(() => {
    if (cardH === 0) {
      return;
    }
    if (shown.value === 0) {
      top.value = cardTop;
      shown.value = withTiming(1, {
        duration: duration.base,
        easing: ease.standard,
        reduceMotion: ReduceMotion.System,
      });
    } else {
      top.value = withTiming(cardTop, glide);
    }
  }, [cardTop, cardH, top, shown]);

  const hole = useAnimatedProps(() => ({
    x: hx.value,
    y: hy.value,
    width: hw.value,
    height: hh.value,
  }));
  const scrim = useAnimatedProps(() => ({
    d: scrimPath(width, height, hx.value, hy.value, hw.value, hh.value),
  }));
  const layer = useAnimatedStyle(() => ({ opacity: shown.value }));
  const card = useAnimatedStyle(() => ({ top: top.value }));

  const edge = contextual ? colors.borderWarning : colors.borderAccent;
  const copy = COPY[step];
  const body = t(`tour.${copy}.body`).replace('{shield}', t('shield.button'));
  const last = index === count - 1;

  return (
    <Animated.View
      testID="tour"
      accessibilityViewIsModal
      exiting={FadeOut.duration(duration.base).reduceMotion(
        ReduceMotion.System,
      )}
      style={[StyleSheet.absoluteFill, { zIndex: 200, elevation: 200 }, layer]}
    >
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <AnimatedPath
          animatedProps={scrim}
          fill={colors.bgScrim}
          fillRule="evenodd"
        />
        <AnimatedRect
          animatedProps={hole}
          rx={radiusMd}
          fill="none"
          stroke={edge}
          strokeWidth={2}
        />
      </Svg>
      <Animated.View
        testID={`tour.${step}`}
        onLayout={e => setCardH(e.nativeEvent.layout.height)}
        style={[
          {
            position: 'absolute',
            left: space12,
            right: space12,
            padding: space12,
            borderRadius: radiusMd,
            borderWidth: 1,
            borderColor: edge,
            backgroundColor: colors.bgSurface,
          },
          card,
        ]}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: space8,
          }}
        >
          <Tag tone={contextual ? 'warning' : 'accent'}>
            {contextual ? t('tour.quick-tip') : `${index + 1} / ${count}`}
          </Tag>
          {!contextual && (
            <Pressable
              kind="link"
              testID="tour.skip"
              accessibilityRole="button"
              onPress={finish}
            >
              <Text variant="caption" tone="muted">
                {t('tour.skip')}
              </Text>
            </Pressable>
          )}
        </View>
        <Text variant="bodyStrong" style={{ marginBottom: space4 }}>
          {t(`tour.${copy}.title`)}
        </Text>
        <Text
          variant="bodySmall"
          tone="muted"
          style={{ marginBottom: space12 }}
        >
          {body}
        </Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          {index > 0 ? (
            <Button
              testID="tour.back"
              variant="secondary"
              size="small"
              inline
              title={t('tour.back')}
              onPress={back}
            />
          ) : (
            <View />
          )}
          <Button
            testID={last ? 'tour.done' : 'tour.next'}
            variant="primary"
            size="small"
            inline
            title={last ? t('tour.done') : t('tour.next')}
            onPress={next}
          />
        </View>
      </Animated.View>
    </Animated.View>
  );
}
