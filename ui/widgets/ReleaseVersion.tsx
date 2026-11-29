/* eslint-disable react-native/no-inline-styles */
import React, { useEffect, useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  ClipPath,
  Defs,
  G,
  Image,
  LinearGradient,
  Path,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { space12, textVariants, useTheme } from '@app/theme';
import { duration } from '@app/theme/motion';
import Text from '@ui/primitives/Text';
import { ReleaseGlyph, releaseGlyphs } from '@ui/widgets/ReleaseGlyphs';

const AnimatedGradient = Animated.createAnimatedComponent(LinearGradient);

const LEAF = require('../../assets/img/release/leaf.jpg');

const HEIGHT = 100;
/** The gradient tile, as a multiple of the text's width. */
const TILE = 2.8;
/** The gradient's direction, 110 degrees clockwise from up. */
const DIR_X = Math.sin((110 * Math.PI) / 180);
const DIR_Y = -Math.cos((110 * Math.PI) / 180);
/** The height of a digit, as a share of the font size: the baseline that centres one in its line. */
const CAP = 0.72;

/** A release's version number in leaf-filled glyphs, or in the release gradient when a character has no glyph. */
export default function ReleaseVersion({ version }: { version: string }) {
  const chars = [...version];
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
      {chars.every(c => c in releaseGlyphs) ? (
        <LeafVersion glyphs={chars.map(c => releaseGlyphs[c])} />
      ) : (
        <GradientVersion version={version} />
      )}
    </View>
  );
}

/** The version drawn glyph by glyph, each one clipping the shared leaf artwork. */
function LeafVersion({ glyphs }: { glyphs: ReleaseGlyph[] }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const type = textVariants.version;
  const tracking = type.letterSpacing ?? 0;
  const pens = glyphs.reduce<number[]>(
    (acc, g, i) => [
      ...acc,
      i === 0 ? 0 : acc[i - 1] + glyphs[i - 1].advance + tracking,
    ],
    [],
  );
  const width = pens[pens.length - 1] + glyphs[glyphs.length - 1].advance;
  return (
    <Svg
      width={width}
      height={type.lineHeight}
      viewBox={`0 0 ${width} ${type.lineHeight}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Defs>
        {glyphs.map((g, i) => (
          <ClipPath key={i} id={`${id}-glyph-${i}`}>
            <Path d={g.d} clipRule="evenodd" />
          </ClipPath>
        ))}
      </Defs>
      {glyphs.map((g, i) => (
        <G key={i} transform={`translate(${pens[i]} 0)`}>
          <G clipPath={`url(#${id}-glyph-${i})`}>
            <Image
              href={LEAF}
              x={g.textureX}
              y={g.textureY}
              width={g.textureSize}
              height={g.textureSize}
              preserveAspectRatio="none"
            />
          </G>
        </G>
      ))}
    </Svg>
  );
}

/** The version as text in the moving release gradient. */
function GradientVersion({ version }: { version: string }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const shift = useSharedValue(0);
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
  }, [shift]);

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
    <>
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
    </>
  );
}

const styles = StyleSheet.create({
  measure: {
    position: 'absolute',
    opacity: 0,
  },
});
