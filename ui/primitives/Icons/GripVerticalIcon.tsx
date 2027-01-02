import React from 'react';
import { Circle } from 'react-native-svg';
import { Icon } from './Icon';

/** Lucide `grip-vertical` (ISC). */
export function GripVerticalIcon(props: React.ComponentProps<typeof Icon>) {
  return (
    <Icon {...props}>
      <Circle cx={9} cy={12} r={1} />
      <Circle cx={9} cy={5} r={1} />
      <Circle cx={9} cy={19} r={1} />
      <Circle cx={15} cy={12} r={1} />
      <Circle cx={15} cy={5} r={1} />
      <Circle cx={15} cy={19} r={1} />
    </Icon>
  );
}
