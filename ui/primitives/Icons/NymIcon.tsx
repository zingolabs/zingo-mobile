import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { iconSize, useTheme } from '@app/theme';

/** The Nym mark in one colour, its N cut in the surface colour. */
export function NymIcon({
  size = iconSize,
  color,
}: {
  size?: number;
  color: string;
}) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 22 22" fill="none">
      <Path
        d="M18.0118 0H3.97851C1.78124 0 0 1.78124 0 3.97851V18.0118C0 20.2091 1.78124 21.9903 3.97851 21.9903H18.0118C20.2091 21.9903 21.9903 20.2091 21.9903 18.0118V3.97851C21.9903 1.78124 20.2091 0 18.0118 0Z"
        fill={color}
      />
      <Path
        d="M13.5672 15.2932L11.2687 6.73418C11.1096 6.1422 10.5724 5.73047 9.95807 5.73047H6.86602C6.11658 5.73047 5.50903 6.33673 5.50903 7.08458V16.2596H8.25416V6.71905C8.25416 6.61864 8.3973 6.60015 8.423 6.69679L10.7214 15.2559C10.8806 15.8478 11.4178 16.2596 12.0321 16.2596H15.1241C15.8736 16.2596 16.4811 15.6533 16.4811 14.9055V5.73047H13.736V15.271C13.736 15.3714 13.5928 15.3899 13.5672 15.2932Z"
        fill={colors.bgSurface}
      />
    </Svg>
  );
}
