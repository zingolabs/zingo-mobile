/* eslint-disable react-native/no-inline-styles */
import React from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import {
  iconSizeSm,
  rowMinHeight,
  space4,
  space12,
  space16,
  useTheme,
} from '@app/theme';
import Text from '@ui/primitives/Text';
import { FieldAction } from '@ui/primitives/TextField';
import { useInsetFill } from '@ui/primitives/Surface';
import { ArrowUpIcon } from '@ui/primitives/Icons/ArrowUpIcon';
import { ArrowDownIcon } from '@ui/primitives/Icons/ArrowDownIcon';
import { GripVerticalIcon } from '@ui/primitives/Icons/GripVerticalIcon';
import Avatar, { AvatarCategory } from '@ui/widgets/Avatar';

/** How long a finger rests on a row before it lifts to be dragged. */
const LIFT_MS = 250;
/** The lifted row, a touch larger than its neighbours. */
const LIFT_SCALE = 1.02;

type OrderRowProps = {
  id: string;
  name: string;
  category: AvatarCategory;
  sub: string;
  index: number;
  count: number;
  first: boolean;
  /** The arrows wait while an order is being written. */
  busy: boolean;
  labels: { up: string; down: string };
  onMove: (move: 'up' | 'down') => void;
  /** The place the row was dropped at, counted in rows of its network. */
  onPlace: (to: number) => void;
};

/** A wallet while the list is being ordered: a grip to drag it and arrows to move it a place. */
export default function OrderRow({
  id,
  name,
  category,
  sub,
  index,
  count,
  first,
  busy,
  labels,
  onMove,
  onPlace,
}: OrderRowProps) {
  const { colors } = useTheme();
  const inset = useInsetFill();
  const height = useSharedValue<number>(rowMinHeight);
  const y = useSharedValue(0);
  const lifted = useSharedValue(0);

  const drag = Gesture.Pan()
    .enabled(!busy && count > 1)
    .activateAfterLongPress(LIFT_MS)
    .onStart(() => {
      lifted.value = 1;
    })
    .onUpdate(e => {
      y.value = e.translationY;
    })
    .onEnd(e => {
      const to = Math.max(
        0,
        Math.min(count - 1, index + Math.round(e.translationY / height.value)),
      );
      runOnJS(onPlace)(to);
    })
    .onFinalize(() => {
      y.value = 0;
      lifted.value = 0;
    });

  const liftStyle = useAnimatedStyle(() => ({
    zIndex: lifted.value ? 1 : 0,
    elevation: lifted.value ? 4 : 0,
    transform: [
      { translateY: y.value },
      { scale: lifted.value ? LIFT_SCALE : 1 },
    ],
  }));

  return (
    <GestureDetector gesture={drag}>
      <Animated.View
        testID={`wallets.order.${id}`}
        onLayout={e => {
          height.value = e.nativeEvent.layout.height;
        }}
        style={[
          {
            flexDirection: 'row',
            alignItems: 'center',
            columnGap: space12,
            minHeight: rowMinHeight,
            paddingVertical: space12,
            paddingLeft: space16,
            paddingRight: space4,
            borderTopWidth: first ? 0 : 1,
            borderTopColor: colors.borderSubtle,
            backgroundColor: inset,
          },
          liftStyle,
        ]}
      >
        <GripVerticalIcon size={iconSizeSm} color={colors.fgMuted} />
        <Avatar kind="contact" name={name} category={category} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {name}
          </Text>
          {!!sub && (
            <Text variant="bodySmall" tone="muted" numberOfLines={1}>
              {sub}
            </Text>
          )}
        </View>
        <FieldAction
          testID={`wallets.order.${id}.up`}
          icon={ArrowUpIcon}
          label={labels.up}
          disabled={busy || index === 0}
          onPress={() => onMove('up')}
        />
        <FieldAction
          testID={`wallets.order.${id}.down`}
          icon={ArrowDownIcon}
          label={labels.down}
          disabled={busy || index === count - 1}
          onPress={() => onMove('down')}
        />
      </Animated.View>
    </GestureDetector>
  );
}
