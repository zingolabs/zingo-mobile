/* eslint-disable react-native/no-inline-styles */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  EasingFunction,
  EasingFunctionFactory,
  Keyframe,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import type {
  ParamListBase,
  StackNavigationState,
} from '@react-navigation/native';

import { useTheme } from '@app/theme';
import { duration, ease } from '@app/theme/motion';
import { Route } from '@app/AppState';
import type { OnboardingDescriptor } from '@app/navigation/OnboardingNavigator';
import WelcomeBranches from '@ui/widgets/WelcomeBranches';

type OnboardingStageProps = {
  state: StackNavigationState<ParamListBase>;
  descriptors: Record<string, OnboardingDescriptor>;
};

export const AXIS_PT = 30;
const AXIS_OVERLAP_MS = 90;

export const axisEnter = (fromX: number) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateX: fromX }] },
    100: { opacity: 1, transform: [{ translateX: 0 }], easing: ease.out },
  })
    .duration(duration.axis)
    .delay(AXIS_OVERLAP_MS)
    .reduceMotion(ReduceMotion.System);
export const axisExit = (toX: number) =>
  new Keyframe({
    0: { opacity: 1, transform: [{ translateX: 0 }] },
    100: { opacity: 0, transform: [{ translateX: toX }], easing: ease.in },
  })
    .duration(duration.axisOut)
    .reduceMotion(ReduceMotion.System);

type Pose = { opacity: number; x: number; y: number; scale: number };

/** One move of a route between a pose and rest. */
type Motion = {
  pose: Pose;
  duration: number;
  delay: number;
  easing: EasingFunction | EasingFunctionFactory;
};

/** withTiming's default, which the fades without a curve had. */
const timingDefault = Easing.inOut(Easing.quad);

const REST: Pose = { opacity: 1, x: 0, y: 0, scale: 1 };
const faded = (pose: Partial<Pose>): Pose => ({ ...REST, opacity: 0, ...pose });

const welcomeEnter: Motion = {
  pose: faded({}),
  duration: 300,
  delay: 520,
  easing: timingDefault,
};
const welcomeExit: Motion = {
  pose: faded({ y: -25 }),
  duration: 240,
  delay: 0,
  easing: ease.in,
};
const formEnter: Motion = {
  pose: faded({ y: 16 }),
  duration: 320,
  delay: 240,
  easing: ease.out,
};
const formExit: Motion = {
  pose: faded({ y: 8 }),
  duration: duration.base,
  delay: 0,
  easing: ease.in,
};
const recedeExit: Motion = {
  pose: faded({ scale: 0.96 }),
  duration: duration.screen,
  delay: 0,
  easing: ease.emphasized,
};
const importingEnter: Motion = {
  pose: faded({ scale: 1.04 }),
  duration: duration.screen,
  delay: 0,
  easing: ease.emphasized,
};
const errorEnter: Motion = {
  pose: faded({}),
  duration: 300,
  delay: 0,
  easing: ease.standard,
};
const importingExit: Motion = {
  pose: faded({}),
  duration: duration.base,
  delay: 0,
  easing: timingDefault,
};
const axisIn = (fromX: number): Motion => ({
  pose: faded({ x: fromX }),
  duration: duration.axis,
  delay: AXIS_OVERLAP_MS,
  easing: ease.out,
});
const axisOut = (toX: number): Motion => ({
  pose: faded({ x: toX }),
  duration: duration.axisOut,
  delay: 0,
  easing: ease.in,
});

const depth = (screen: string): number => {
  switch (screen) {
    case Route.Welcome:
    case Route.OpenError:
      return 0;
    case Route.ImportChooser:
    case Route.Server:
      return 1;
    case Route.Progress:
      return 3;
    default:
      return 2;
  }
};

/** Welcome parts or returns the leaves, progress and error fade in whole, the rest moves on the shared axis. */
const enterFor = (from: string | undefined, to: string): Motion => {
  if (to === Route.Welcome) {
    return welcomeEnter;
  }
  if (to === Route.Progress) {
    return importingEnter;
  }
  if (to === Route.OpenError) {
    return errorEnter;
  }
  if (from === undefined || from === Route.Welcome) {
    return formEnter;
  }
  return axisIn(depth(to) > depth(from) ? AXIS_PT : -AXIS_PT);
};

const exitFor = (from: string, to: string): Motion => {
  if (from === Route.Welcome) {
    return welcomeExit;
  }
  if (from === Route.Progress) {
    return importingExit;
  }
  if (to === Route.Welcome) {
    return formExit;
  }
  if (to === Route.Progress) {
    return recedeExit;
  }
  return axisOut(depth(to) > depth(from) ? -AXIS_PT : AXIS_PT);
};

type Layer = {
  key: string;
  name: string;
  enter: Motion;
  exit: { kind: 'staying' } | { kind: 'leaving'; motion: Motion };
};

type LayerViewProps = {
  layer: Layer;
  onGone: (key: string) => void;
  children: React.ReactNode;
};

/** A route on stage, moved by shared values from its entering pose to rest and out. */
const LayerView = ({ layer, onGone, children }: LayerViewProps) => {
  const { enter, exit } = layer;
  const opacity = useSharedValue(enter.pose.opacity);
  const x = useSharedValue(enter.pose.x);
  const y = useSharedValue(enter.pose.y);
  const scale = useSharedValue(enter.pose.scale);

  useEffect(() => {
    const move = (to: Pose, m: Motion, done?: () => void) => {
      const cfg = {
        duration: m.duration,
        easing: m.easing,
        reduceMotion: ReduceMotion.System,
      };
      x.value = withDelay(m.delay, withTiming(to.x, cfg));
      y.value = withDelay(m.delay, withTiming(to.y, cfg));
      scale.value = withDelay(m.delay, withTiming(to.scale, cfg));
      opacity.value = withDelay(
        m.delay,
        withTiming(to.opacity, cfg, () => {
          if (done) {
            runOnJS(done)();
          }
        }),
      );
    };
    if (exit.kind === 'leaving') {
      move(exit.motion.pose, exit.motion, () => onGone(layer.key));
    } else {
      move(REST, enter);
    }
  }, [exit, enter, layer.key, onGone, opacity, x, y, scale]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      { scale: scale.value },
    ],
  }));

  return (
    <Animated.View
      pointerEvents={exit.kind === 'leaving' ? 'none' : 'auto'}
      style={[StyleSheet.absoluteFill, style]}
    >
      {children}
    </Animated.View>
  );
};

/** The onboarding navigator's view: the focused route over the routes still leaving, all moved by shared values. */
const OnboardingStage: React.FunctionComponent<OnboardingStageProps> = ({
  state,
  descriptors,
}) => {
  const { colors } = useTheme();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const focused = state.routes[state.index];
  const [layers, setLayers] = useState<Layer[]>([
    {
      key: focused.key,
      name: focused.name,
      enter: enterFor(undefined, focused.name),
      exit: { kind: 'staying' },
    },
  ]);
  /** A leaving route may already be gone from the descriptors. */
  const views = useRef<Record<string, React.ReactNode>>({});
  const onGone = useCallback((key: string) => {
    delete views.current[key];
    setLayers(prev => prev.filter(l => l.key !== key));
  }, []);

  const top = layers[layers.length - 1];
  if (top.key !== focused.key) {
    setLayers(prev => [
      ...prev
        .filter(l => l.key !== focused.key)
        .map((l): Layer =>
          l.exit.kind === 'leaving'
            ? l
            : {
                ...l,
                exit: {
                  kind: 'leaving',
                  motion: exitFor(l.name, focused.name),
                },
              },
        ),
      {
        key: focused.key,
        name: focused.name,
        enter: enterFor(top.name, focused.name),
        exit: { kind: 'staying' },
      },
    ]);
  }
  if (descriptors[focused.key]) {
    views.current[focused.key] = descriptors[focused.key].render();
  }

  return (
    <View
      testID="onboarding.stage"
      onLayout={e =>
        setSize({
          w: e.nativeEvent.layout.width,
          h: e.nativeEvent.layout.height,
        })
      }
      style={{ flex: 1, backgroundColor: colors.bgCanvas }}
    >
      <WelcomeBranches
        width={size.w}
        height={size.h}
        parted={focused.name !== Route.Welcome}
      />
      {layers.map(l => (
        <LayerView key={l.key} layer={l} onGone={onGone}>
          {views.current[l.key]}
        </LayerView>
      ))}
    </View>
  );
};

export default OnboardingStage;
