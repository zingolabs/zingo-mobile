import React from 'react';
import { Path } from 'react-native-svg';
import { Icon } from './Icon';

/** Lucide `arrow-down-to-line` (ISC). */
export function DownloadIcon(props: React.ComponentProps<typeof Icon>) {
  return (
    <Icon {...props}>
      <Path d="M12 17V3" />
      <Path d="m6 11 6 6 6-6" />
      <Path d="M19 21H5" />
    </Icon>
  );
}
