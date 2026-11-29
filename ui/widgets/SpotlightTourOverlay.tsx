/* eslint-disable react-native/no-inline-styles */
import React, { useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  FadeOut,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radiusMd, space4, space8, space12, useTheme } from '@app/theme';
import { duration, ease } from '@app/theme/motion';
import { tourArt } from '@app/theme/tourArt';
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
import {
  TourLeafProfile,
  TourShape,
  TourShapePath,
  tourShapes,
} from '@ui/widgets/SpotlightTourShapes';

/** The hole's margin around its target, and its distance from the screen's edges. */
const MARGIN_X = 16;
const MARGIN_Y = 20;
const EDGE = 4;

const PROFILES: TourLeafProfile[] = ['blueA', 'blueB', 'green'];

type Fit = { cx: number; cy: number; sx: number; sy: number };

/** The scale that fits a shape around its measured target. */
export const fitOf = (shape: TourShape, rect: TourRect, width: number): Fit => {
  const [w0, h0] = shape.hole;
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  if (shape.fit === 'card') {
    return {
      cx,
      cy,
      sx: Math.min(width - EDGE * 2, rect.width + MARGIN_X) / w0,
      sy: (rect.height + MARGIN_Y) / h0,
    };
  }
  const s =
    shape.fit === 'tab'
      ? Math.min(1, rect.width / w0, rect.height / h0)
      : Math.max(
          1,
          (rect.width + MARGIN_X) / w0,
          (rect.height + MARGIN_Y) / h0,
        );
  return { cx, cy, sx: s, sy: s };
};

/** A path of the shape moved and scaled onto the screen. */
const placed = (d: string, shape: TourShape, fit: Fit) =>
  d.replace(
    /(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g,
    (_, x: string, y: string) =>
      `${(fit.cx + (Number(x) - shape.anchor[0]) * fit.sx).toFixed(2)} ${(
        fit.cy +
        (Number(y) - shape.anchor[1]) * fit.sy
      ).toFixed(2)}`,
  );

/** The frame of the growing foliage, held at the last one. */
function useFrame(shape: TourShape) {
  const still = useReducedMotion();
  const last = shape.frames.length - 1;
  const [frame, setFrame] = useState(still ? last : 0);
  useEffect(() => {
    if (still) {
      return;
    }
    const timers = shape.frames.map((f, i) =>
      setTimeout(() => setFrame(i), f.at),
    );
    return () => timers.forEach(clearTimeout);
  }, [shape, still]);
  return still ? last : frame;
}

/** The stems and leaves around the target, growing once. */
function Foliage({ shape, fit }: { shape: TourShape; fit: Fit }) {
  const frame = useFrame(shape);
  const shift = shape.roots.map(([x, y]) => [
    (x - shape.anchor[0]) * (fit.sx - 1),
    (y - shape.anchor[1]) * (fit.sy - 1),
  ]);
  const paint = (p: TourShapePath) => {
    if (p.role === 'stem') {
      return { fill: 'none', stroke: tourArt.stem, opacity: 1 };
    }
    const leaf = tourArt.leaves[p.profile];
    const opacity = p.profile === 'green' ? tourArt.greenOpacity : 1;
    return p.role === 'leaf'
      ? { fill: `url(#tour-${p.profile})`, stroke: leaf.light, opacity }
      : { fill: 'none', stroke: leaf.vein, opacity };
  };
  return (
    <G
      transform={`translate(${fit.cx - shape.anchor[0]} ${
        fit.cy - shape.anchor[1]
      })`}
    >
      {shape.frames[frame].paths.map(i => {
        const p = shape.paths[i];
        const [dx, dy] = shift[p.sprig];
        return (
          <Path
            key={i}
            d={p.d}
            transform={`translate(${dx} ${dy})`}
            strokeWidth={p.width}
            strokeLinejoin="round"
            strokeLinecap="round"
            {...paint(p)}
          />
        );
      })}
    </G>
  );
}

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
      step={run.spot.of}
      index={run.steps.indexOf(run.spot.of)}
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

  const shape = tourShapes[step];
  const fit = useMemo(() => fitOf(shape, rect, width), [shape, rect, width]);
  const scrim = useMemo(
    () => `M0 0H${width}V${height}H0Z` + placed(shape.cutout, shape, fit),
    [shape, fit, width, height],
  );
  const brush = useMemo(
    () => ({
      fill: shape.brush.fill.map(d => placed(d, shape, fit)),
      lines: shape.brush.lines.map(d => placed(d, shape, fit)),
    }),
    [shape, fit],
  );
  const artTop = fit.cy - shape.anchor[1] * fit.sy;
  const artBottom = fit.cy + (shape.box[1] - shape.anchor[1]) * fit.sy;
  const roomBelow = height - insets.bottom - artBottom;
  const cardTop =
    roomBelow >= cardH + space12 * 2
      ? artBottom + space12
      : Math.max(insets.top + space12, artTop - cardH - space12);

  const top = useSharedValue(cardTop);
  const shown = useSharedValue(0);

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

  const layer = useAnimatedStyle(() => ({ opacity: shown.value }));
  const card = useAnimatedStyle(() => ({ top: top.value }));

  const edge = contextual ? colors.borderWarning : colors.borderFocus;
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
        <Defs>
          {PROFILES.map(profile => (
            <LinearGradient
              key={profile}
              id={`tour-${profile}`}
              x1="0"
              y1="1"
              x2="1"
              y2="0"
            >
              <Stop offset="0" stopColor={tourArt.leaves[profile].deep} />
              <Stop offset="0.54" stopColor={tourArt.leaves[profile].mid} />
              <Stop offset="1" stopColor={tourArt.leaves[profile].light} />
            </LinearGradient>
          ))}
        </Defs>
        <Path d={scrim} fill={colors.bgScrim} fillRule="evenodd" />
        <G pointerEvents="none">
          {brush.fill.map((d, i) => (
            <Path key={`fill-${i}`} d={d} fill={colors.borderFocus} />
          ))}
          {brush.lines.map((d, i) => (
            <Path
              key={`line-${i}`}
              d={d}
              fill="none"
              stroke={tourArt.brushLine}
              strokeWidth={shape.brush.lineWidth}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          <Foliage key={step} shape={shape} fit={fit} />
        </G>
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
          <Tag tone={contextual ? 'warning' : 'tour'}>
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
            variant={contextual ? 'primary' : 'tour'}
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
