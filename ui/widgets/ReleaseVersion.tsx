/* eslint-disable react-native/no-inline-styles */
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Defs,
  Ellipse,
  FeGaussianBlur,
  Filter,
  LinearGradient,
  RadialGradient,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { space12, textVariants, useTheme } from '@app/theme';
import { duration, ease } from '@app/theme/motion';
import Text from '@ui/primitives/Text';

const AnimatedGradient = Animated.createAnimatedComponent(LinearGradient);

const HEIGHT = 100;
/** The gradient tile, as a multiple of the text's width. */
const TILE = 2.8;
/** The gradient's direction, 110 degrees clockwise from up. */
const DIR_X = Math.sin((110 * Math.PI) / 180);
const DIR_Y = -Math.cos((110 * Math.PI) / 180);
const AURA_W = 230;
const AURA_H = 84;
const AURA_BLUR = 18;
/** The aura's canvas, wide enough for its blur. */
const AURA_CANVAS_W = AURA_W + AURA_BLUR * 6;
const AURA_CANVAS_H = AURA_H + AURA_BLUR * 6;
/** The height of a digit, as a share of the font size: the baseline that centres one in its line. */
const CAP = 0.72;

/** A hex colour split into its RGB and its alpha, for SVG stops. */
const stopOf = (hex: string) => ({
  stopColor: hex.slice(0, 7),
  stopOpacity: hex.length === 9 ? parseInt(hex.slice(7), 16) / 255 : 1,
});

/** A release's version number in the moving release gradient, over a soft aura. */
export default function ReleaseVersion({ version }: { version: string }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const shift = useSharedValue(0);
  const breath = useSharedValue(0);
  const type = textVariants.version;
  const bleed = type.fontSize;
  const still = useReducedMotion();

  useEffect(() => {
    shift.value = withRepeat(
      withTiming(1, {
        duration: duration.releaseShimmer,
        easing: Easing.linear,
        reduceMotion: ReduceMotion.System,
      }),
      -1,
      false,
    );
    breath.value = withRepeat(
      withTiming(1, {
        duration: duration.releaseAura,
        easing: ease.standard,
        reduceMotion: ReduceMotion.System,
      }),
      -1,
      true,
    );
  }, [shift, breath]);

  const gradient = useAnimatedProps(() => {
    const tile = width * TILE;
    const length = tile * DIR_X + type.lineHeight * Math.abs(DIR_Y);
    const offset = still
      ? (width - tile) / 2
      : (tile - width) * TILE * shift.value;
    const origin = (((offset % tile) + tile) % tile) - tile;
    const x1 = bleed + origin + tile / 2 - (DIR_X * length) / 2;
    const y1 = type.lineHeight / 2 - (DIR_Y * length) / 2;
    return { x1, y1, x2: x1 + DIR_X * length * 2, y2: y1 + DIR_Y * length * 2 };
  });
  const aura = useAnimatedStyle(() => ({
    opacity: 0.55 + 0.45 * breath.value,
    transform: [{ scale: 0.94 + 0.12 * breath.value }],
  }));

  const stops = [
    colors.fgRelease1,
    colors.fgRelease2,
    colors.fgRelease3,
    colors.fgRelease4,
    colors.fgRelease2,
  ];
  const offsets = [0, 0.25, 0.48, 0.66, 0.84];
  const gradientStops = [
    ...[0, 0.5].flatMap(half =>
      stops.map((color, i) => (
        <Stop
          key={`${half}-${i}`}
          offset={half + offsets[i] / 2}
          stopColor={color}
        />
      )),
    ),
    <Stop key="end" offset={1} stopColor={colors.fgRelease1} />,
  ];

  return (
    <View
      testID="whatsnew.version"
      accessibilityRole="header"
      accessibilityLabel={version}
      style={{
        height: HEIGHT,
        marginBottom: space12,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Animated.View pointerEvents="none" style={[styles.aura, aura]}>
        <Svg width={AURA_CANVAS_W} height={AURA_CANVAS_H}>
          <Defs>
            <Filter
              id="release-blur"
              filterUnits="userSpaceOnUse"
              x={0}
              y={0}
              width={AURA_CANVAS_W}
              height={AURA_CANVAS_H}
            >
              <FeGaussianBlur stdDeviation={AURA_BLUR} />
            </Filter>
            <RadialGradient
              id="release-aura"
              cx="50%"
              cy="50%"
              rx="50%"
              ry="50%"
            >
              <Stop offset="0" {...stopOf(colors.bgReleaseAura)} />
              <Stop offset="0.42" {...stopOf(colors.bgReleaseAuraFade)} />
              <Stop
                offset="0.72"
                stopColor={stopOf(colors.bgReleaseAuraFade).stopColor}
                stopOpacity={0}
              />
            </RadialGradient>
          </Defs>
          <Ellipse
            cx={AURA_CANVAS_W / 2}
            cy={AURA_CANVAS_H / 2}
            rx={AURA_W / 2}
            ry={AURA_H / 2}
            fill="url(#release-aura)"
            filter="url(#release-blur)"
          />
        </Svg>
      </Animated.View>
      <Text
        variant="version"
        allowFontScaling={false}
        accessibilityElementsHidden
        importantForAccessibility="no"
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        style={styles.measure}
      >
        {version}
      </Text>
      {width > 0 && (
        <Svg width={width + bleed * 2} height={type.lineHeight}>
          <Defs>
            <AnimatedGradient
              id="release-gradient"
              gradientUnits="userSpaceOnUse"
              animatedProps={gradient}
            >
              {gradientStops}
            </AnimatedGradient>
          </Defs>
          <SvgText
            x={width / 2 + bleed}
            y={(type.lineHeight + CAP * type.fontSize) / 2}
            textAnchor="middle"
            fontSize={type.fontSize}
            fontWeight={type.fontWeight}
            letterSpacing={type.letterSpacing}
            fill="url(#release-gradient)"
          >
            {version}
          </SvgText>
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  measure: {
    position: 'absolute',
    opacity: 0,
  },
  aura: {
    position: 'absolute',
    width: AURA_CANVAS_W,
    height: AURA_CANVAS_H,
  },
});
