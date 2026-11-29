/* eslint-disable react-native/no-inline-styles */
import React from 'react';
import Pressable from '@ui/primitives/Pressable';
import { ActivityIndicator, View, ViewStyle, TextStyle } from 'react-native';
import {
  buttonMinHeight,
  fontScaleTitle,
  buttonMinHeightSmall,
  iconSizeSm,
  radiusPill,
  space16,
  space24,
  space8,
  touchTarget,
  useTheme,
} from '@app/theme';
import Text from './Text';
import { useInsetFill } from './Surface';

/** The minimum height of every regular button in the app. */
export const BUTTON_HEIGHT = buttonMinHeight;

/**
 * primary: the one main action of a view · text: green, Back, Skip and
 * secondary moves · quiet: gray, only Cancel and a Close that leaves a flow ·
 * danger: confirms a delete or what cannot be undone, in its sheet ·
 * dangerText: Delete on a screen, a red label with no fill, which opens that
 * sheet · nym: only actions through the mixnet ·
 * secondary: an outlined action beside others of the same weight (Copy,
 * Verify), on the inset fill of the surface it sits on · viewOnly: the
 * view-only notice's action, a pill in the view-only blue · tour: Next and
 * Done on the spotlight tour's regular card.
 */
export type ButtonVariant =
  | 'primary'
  | 'text'
  | 'quiet'
  | 'danger'
  | 'dangerText'
  | 'nym'
  | 'secondary'
  | 'viewOnly'
  | 'tour';

/** small: inside banners and rows only. */
export type ButtonSize = 'regular' | 'small';

export type ButtonProps = {
  variant: ButtonVariant;
  title: string;
  disabled?: boolean;
  onPress: () => void;
  size?: ButtonSize;
  style?: ViewStyle;
  textStyle?: TextStyle;
  accessible?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  /**
   * Takes its label's width instead of its container's: only for a button
   * that reads as a link inside a line of text.
   */
  inline?: boolean;
  /** Working: a spinner takes the label's place and presses wait. */
  busy?: boolean;
  /** An icon before the label, `iconSizeSm`, in the label's colour. */
  icon?: React.ComponentType<{ size?: number; color?: string }>;
};

const Button: React.FunctionComponent<ButtonProps> = ({
  variant,
  title,
  disabled,
  onPress,
  size = 'regular',
  style,
  textStyle,
  accessible,
  accessibilityLabel,
  testID,
  inline,
  busy = false,
  icon: LeadingIcon,
}) => {
  const { colors } = useTheme();
  const inset = useInsetFill();
  const outlined = variant === 'secondary';
  const viewOnly = variant === 'viewOnly';
  const small = size === 'small';
  const minHeight = small ? buttonMinHeightSmall : buttonMinHeight;
  /** A small button still takes a full `touchTarget`. */
  const slop = (touchTarget - minHeight) / 2;

  const fill = {
    primary: colors.bgAccent,
    danger: colors.bgDanger,
    nym: colors.bgNym,
    tour: colors.bgTour,
    text: undefined,
    quiet: undefined,
    dangerText: undefined,
    secondary: undefined,
    viewOnly: undefined,
  }[variant];
  const label =
    variant === 'tour'
      ? colors.fgOnTour
      : fill !== undefined
        ? colors.fgOnAccent
        : viewOnly
          ? colors.fgDefault
          : variant === 'quiet'
            ? colors.fgMuted
            : variant === 'dangerText'
              ? disabled
                ? colors.fgMuted
                : colors.fgDanger
              : outlined
                ? disabled
                  ? colors.fgMuted
                  : colors.fgDefault
                : disabled
                  ? colors.fgAccentDisabled
                  : colors.fgAccent;

  return (
    <Pressable
      kind="button"
      testID={testID}
      accessible={accessible}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled, busy }}
      hitSlop={slop > 0 ? { top: slop, bottom: slop } : undefined}
      style={{
        backgroundColor: outlined
          ? inset
          : viewOnly
            ? colors.bgViewOnlySubtle
            : fill !== undefined && disabled
              ? colors.bgAccentDisabled
              : fill,
        ...(outlined
          ? { borderWidth: 1, borderColor: colors.bottomSheetBorder }
          : viewOnly
            ? { borderWidth: 1, borderColor: colors.fgViewOnly }
            : {}),
        borderRadius: radiusPill,
        minHeight,
        maxWidth: '100%',
        paddingHorizontal: small ? space16 : space24,
        paddingVertical: small ? 0 : space8,
        alignItems: 'center',
        justifyContent: 'center',
        /** Every action spans its form or container; the container sets the gutter. */
        ...(inline ? {} : { alignSelf: 'stretch', width: '100%' }),
        ...style,
      }}
      disabled={disabled || busy}
      onPress={() => onPress()}
    >
      {busy ? (
        <ActivityIndicator
          testID={testID ? `${testID}.spinner` : undefined}
          size="small"
          color={label}
        />
      ) : LeadingIcon ? (
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: space8 }}
        >
          <LeadingIcon size={iconSizeSm} color={label} />
          <Text
            variant={small ? 'bodySmall' : 'button'}
            maxFontSizeMultiplier={fontScaleTitle}
            color={label}
            style={{ fontWeight: '700', ...textStyle }}
          >
            {title}
          </Text>
        </View>
      ) : (
        <Text
          variant={small ? 'bodySmall' : 'button'}
          maxFontSizeMultiplier={fontScaleTitle}
          color={label}
          style={{
            textAlign: 'center',
            ...(small ? { fontWeight: '700' } : {}),
            ...textStyle,
          }}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
};

export default Button;
