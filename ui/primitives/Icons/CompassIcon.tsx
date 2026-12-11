import React from 'react';
import { Circle, Polygon } from 'react-native-svg';
import { Icon } from './Icon';

/** Lucide `compass` (ISC). */
export function CompassIcon(props: React.ComponentProps<typeof Icon>) {
  return (
    <Icon {...props}>
      <Circle cx={12} cy={12} r={10} />
      <Polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
    </Icon>
  );
}
