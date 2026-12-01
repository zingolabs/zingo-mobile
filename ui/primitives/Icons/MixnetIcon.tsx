import React, { useEffect } from 'react';
import {
  Animated,
  AppState,
  AppStateStatus,
  Easing,
  NativeEventSubscription,
  StyleSheet,
  View,
} from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { MixnetPhase } from '@app/walletBackend/transforms/mixnetView';
import NymOff from '../../../assets/img/nym-off.svg';
import NymOn from '../../../assets/img/nym-on.svg';
import { useTheme } from '@app/theme';

const ICON = 14;
const RING = 22;
const STROKE = 2;
const RADIUS = 6;

const SIDE = RING - STROKE;
const PERIMETER = 4 * (SIDE - 2 * RADIUS) + 2 * Math.PI * RADIUS;
const LIT_ARC = PERIMETER * 0.32;

const AnimatedRect = Animated.createAnimatedComponent(Rect);

const travel = new Animated.Value(0);
let activeAnimators = 0;
let sharedLoop: Animated.CompositeAnimation | undefined;
let appStateSub: NativeEventSubscription | undefined;

function play(): void {
  if (sharedLoop) {
    return;
  }
  travel.setValue(0);
  sharedLoop = Animated.loop(
    Animated.timing(travel, {
      toValue: 1,
      duration: 1100,
      easing: Easing.linear,
      useNativeDriver: false,
    }),
  );
  sharedLoop.start();
}

function pause(): void {
  sharedLoop?.stop();
  sharedLoop = undefined;
}

/** Runs the arc only while the app is in the foreground. */
function onAppStateChange(state: AppStateStatus): void {
  if (state === 'active') {
    play();
  } else {
    pause();
  }
}

function retainArc(): void {
  activeAnimators += 1;
  if (activeAnimators === 1) {
    appStateSub = AppState.addEventListener('change', onAppStateChange);
    onAppStateChange(AppState.currentState);
  }
}

function releaseArc(): void {
  activeAnimators -= 1;
  if (activeAnimators <= 0) {
    activeAnimators = 0;
    appStateSub?.remove();
    appStateSub = undefined;
    pause();
  }
}

const dashOffset = travel.interpolate({
  inputRange: [0, 1],
  outputRange: [0, -PERIMETER],
});

const styles = StyleSheet.create({
  container: {
    width: RING,
    height: RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: RING,
    height: RING,
  },
});

const HaloRect = ({ color }: { color: string }) => (
  <Svg width={RING} height={RING} style={styles.halo}>
    <Rect
      x={STROKE / 2}
      y={STROKE / 2}
      width={SIDE}
      height={SIDE}
      rx={RADIUS}
      ry={RADIUS}
      stroke={color}
      strokeWidth={STROKE}
      fill="none"
    />
  </Svg>
);

const MixnetIcon = ({ phase }: { phase: MixnetPhase }) => {
  const { colors } = useTheme();
  const animating = phase === 'connecting' || phase === 'reconnecting';

  useEffect(() => {
    if (!animating) {
      return;
    }
    retainArc();
    return releaseArc;
  }, [animating]);

  return (
    <View style={styles.container}>
      {animating && (
        <Svg width={RING} height={RING} style={styles.halo}>
          <AnimatedRect
            x={STROKE / 2}
            y={STROKE / 2}
            width={SIDE}
            height={SIDE}
            rx={RADIUS}
            ry={RADIUS}
            stroke={phase === 'reconnecting' ? colors.fgWarning : colors.fgNym}
            strokeWidth={STROKE}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${LIT_ARC}, ${PERIMETER - LIT_ARC}`}
            strokeDashoffset={dashOffset}
          />
        </Svg>
      )}
      {phase === 'lost' && <HaloRect color={colors.fgDanger} />}
      {/* The switched-off glyph is the whole report for `off`: no halo, no
          animation — a resting transport, not a failing one. */}
      {phase === 'off' ? (
        <NymOff width={ICON} height={ICON} />
      ) : (
        <NymOn width={ICON} height={ICON} />
      )}
    </View>
  );
};

export default MixnetIcon;
