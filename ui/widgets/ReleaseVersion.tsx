/* eslint-disable react-native/no-inline-styles */
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Defs,
  Ellipse,
  LinearGradient,
  RadialGradient,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { space12, textVariants, useTheme } from '@app/theme';
import { duration, ease } from '@app/theme/motion';

const AnimatedGradient = Animated.createAnimatedComponent(LinearGradient);

const HEIGHT = 100;
/** One pass of the gradient is this many times the width; two passes loop without a seam. */
const PASS = 2.8;
const AURA_W = 230;
const AURA_H = 84;
/** The height of a digit, as a share of the font size: the baseline that centres one in its line. */
const CAP = 0.72;

/** A release's version number in the moving release gradient, over a soft aura. */
export default function ReleaseVersion({ version }: { version: string }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const shift = useSharedValue(0);
  const breath = useSharedValue(0);
  const type = textVariants.version;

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
    const pass = width * PASS;
    const x1 = -pass * shift.value;
    return { x1, x2: x1 + pass * 2 };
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
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      style={{
        height: HEIGHT,
        marginBottom: space12,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Animated.View pointerEvents="none" style={[styles.aura, aura]}>
        <Svg width={AURA_W} height={AURA_H}>
          <Defs>
            <RadialGradient
              id="release-aura"
              cx="50%"
              cy="50%"
              rx="50%"
              ry="50%"
            >
              <Stop offset="0" stopColor={colors.bgReleaseAura} />
              <Stop offset="0.42" stopColor={colors.bgReleaseAuraFade} />
              <Stop
                offset="0.72"
                stopColor={colors.bgReleaseAuraFade}
                stopOpacity={0}
              />
            </RadialGradient>
          </Defs>
          <Ellipse
            cx={AURA_W / 2}
            cy={AURA_H / 2}
            rx={AURA_W / 2}
            ry={AURA_H / 2}
            fill="url(#release-aura)"
          />
        </Svg>
      </Animated.View>
      {width > 0 && (
        <Svg width={width} height={type.lineHeight}>
          <Defs>
            <AnimatedGradient
              id="release-gradient"
              gradientUnits="userSpaceOnUse"
              y1={0}
              y2={0}
              animatedProps={gradient}
            >
              {gradientStops}
            </AnimatedGradient>
          </Defs>
          <SvgText
            x={width / 2}
            y={(type.lineHeight + CAP * type.fontSize) / 2}
            textAnchor="middle"
            fontSize={type.fontSize}
            fontWeight={type.fontWeight}
            letterSpacing={-type.fontSize * 0.045}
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
  aura: {
    position: 'absolute',
    width: AURA_W,
    height: AURA_H,
  },
});
