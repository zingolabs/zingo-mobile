/* eslint-disable react-native/no-inline-styles */
import React, { useEffect, useRef, useState } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { pillEdge, pillEdgeOpacity } from '@app/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const TRAVEL_MS = 900;
const FETCH_ARC = 0.25;

type QuoteRefreshOutlineProps = {
  /** Remaining-time colour of the edge. */
  color: string;
  /** Colour of the short run that travels the edge while a request runs. */
  fetchColor: string;
  /** Faint colour of the whole edge. */
  trackColor: string;
  /** Time for the edge to go full → empty (matches the refresh interval). */
  durationMs: number;
  /** Change this to refill the edge (e.g. the next deadline). */
  resetKey: number | string;
  /** Elapsed fraction a refill begins at, for an outline mounted mid-cycle. */
  startProgress?: number;
  fetching?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: React.ReactNode;
};

const clamp = (fraction: number | undefined) =>
  Math.min(Math.max(fraction ?? 0, 0), 1);

/** The outline of a pill, from 12 o'clock clockwise, and its length. */
const pillPath = (width: number, height: number) => {
  const inset = pillEdge / 2;
  const left = inset;
  const right = width - inset;
  const top = inset;
  const bottom = height - inset;
  const r = (bottom - top) / 2;
  const middle = width / 2;
  return {
    d: `M ${middle} ${top} H ${right - r} A ${r} ${r} 0 0 1 ${right - r} ${bottom} H ${left + r} A ${r} ${r} 0 0 1 ${left + r} ${top} Z`,
    length: 2 * (right - left - 2 * r) + 2 * Math.PI * r,
  };
};

/**
 * A pill whose edge is a countdown on the UI thread: it empties over
 * `durationMs` and refills whenever `resetKey` changes. While `fetching`, a
 * short run travels the edge.
 */
export default function QuoteRefreshOutline({
  color,
  fetchColor,
  trackColor,
  durationMs,
  resetKey,
  startProgress,
  fetching,
  style,
  testID,
  children,
}: QuoteRefreshOutlineProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { d, length } = pillPath(size.width, size.height);

  const startRef = useRef(clamp(startProgress));
  useEffect(() => {
    startRef.current = clamp(startProgress);
  });

  const elapsed = useSharedValue(clamp(startProgress));
  useEffect(() => {
    const from = startRef.current;
    elapsed.value = from;
    if (durationMs <= 0 || from >= 1) return;
    elapsed.value = withTiming(1, {
      duration: durationMs * (1 - from),
      easing: Easing.linear,
      reduceMotion: ReduceMotion.Never,
    });
    return () => cancelAnimation(elapsed);
  }, [resetKey, durationMs, elapsed]);
  const remaining = useAnimatedProps(() => ({
    strokeDashoffset: length * elapsed.value,
  }));

  const travel = useSharedValue(0);
  useEffect(() => {
    if (fetching) {
      travel.value = 0;
      travel.value = withRepeat(
        withTiming(1, {
          duration: TRAVEL_MS,
          easing: Easing.linear,
          reduceMotion: ReduceMotion.System,
        }),
        -1,
      );
    } else {
      cancelAnimation(travel);
      travel.value = 0;
    }
  }, [fetching, travel]);
  const run = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - travel.value),
  }));

  return (
    <View
      testID={testID}
      onLayout={e =>
        setSize({
          width: e.nativeEvent.layout.width,
          height: e.nativeEvent.layout.height,
        })
      }
      style={style}
    >
      {children}
      {size.width > 0 && (
        <Svg
          width={Math.ceil(size.width)}
          height={Math.ceil(size.height)}
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0 }}
        >
          <Path d={d} stroke={trackColor} strokeWidth={pillEdge} fill="none" />
          <AnimatedPath
            d={d}
            stroke={fetching ? fetchColor : color}
            strokeOpacity={pillEdgeOpacity}
            strokeWidth={pillEdge}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={
              fetching ? [length * FETCH_ARC, length] : [length, length]
            }
            animatedProps={fetching ? run : remaining}
          />
        </Svg>
      )}
    </View>
  );
}
