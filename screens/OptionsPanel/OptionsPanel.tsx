/* eslint-disable react-native/no-inline-styles */
import React, { useCallback, useContext, useMemo, useState } from 'react';
import { Linking, ScrollView, View, useWindowDimensions } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { useTheme, iconSize, radiusMd, radiusPill, space4 } from '@app/theme';
import Pressable, { PressTile } from '@ui/primitives/Pressable';

import Text from '@ui/primitives/Text';
import { TextScaleContext } from '@ui/primitives/Text';

import { MenuMorphIcon } from '@ui/widgets/MenuMorphIcon';
import { MessagesIcon as BoltIcon } from '@ui/primitives/Icons/BoltIcon';
import XSocial from '../../assets/img/options/x.svg';
import Github from '../../assets/img/options/github.svg';
import Mail from '../../assets/img/options/mail.svg';
import { useScrollEdges } from '@ui/widgets/ScrollEdges';
import { TourTarget } from '@app/context/spotlightTour';

export type OptionsPanelAction = {
  /** Unique key for the action (typically a MenuItemEnum value). */
  id: string;
  /** Localized label rendered under the icon. */
  label: string;
  /** Pre-rendered icon component. Caller controls colour / size. */
  icon: React.ReactNode;
  onPress: () => void;
  /** Greys out the cell and disables onPress. */
  disabled?: boolean;
  /** Orange notification badge on the icon's top-right corner. */
  badge?: boolean;
  /** testID for the action cell. Matches the legacy `menu.*` slugs used by
   *  Maestro flows. */
  testID?: string;
};

/**
 * Socials are tapped in one of two ways:
 *  - copy-url: clipboard write + URL is shown as a caption below the row.
 *    The user is expected to paste it wherever they want — no in-app open.
 *  - callback: free-form action (used for mail to invoke the device's
 *    native mail composer via the existing sendEmail helper).
 */
export type OptionsPanelSocial =
  { id: 'x' | 'github'; url: string } | { id: 'mail'; onPress: () => void };

export type OptionsPanelProps = {
  /** Localized "Options" heading. */
  title: string;
  actions: OptionsPanelAction[];
  socials?: OptionsPanelSocial[];
  /** Fired after a social URL (x/github) is placed on the clipboard, so
   *  the host can show a snackbar. Not fired for `mail` (no copy). */
  onLinkCopied?: (url: string) => void;
  /** Triggered by the triple-chevron close button at top-left. */
  onClose: () => void;
  /** Settings button at top-left, the one way into the Settings screen. */
  onSettings?: () => void;
};

/**
 * Static visual of the Options panel. Renders behind the active screen
 * when the user opens the panel (see `useOptionsPanel`). Pure props-driven
 * so it can be tested in isolation; wiring lives in the consumer.
 */
const OptionsPanel: React.FC<OptionsPanelProps> = ({
  title,
  actions,
  socials,
  onLinkCopied,
  onClose,
  onSettings,
}) => {
  const { colors } = useTheme();
  const { edges, fades } = useScrollEdges({ surface: 'canvas' });
  /**
   * Four cells fit 12 pt labels in two lines; past 1.3× text (or its
   * simulation in the visual review) the words outgrow them, so two.
   */
  const { fontScale } = useWindowDimensions();
  const simulated = useContext(TextScaleContext);
  const columns = Math.max(fontScale, simulated) > 1.3 ? 2 : 4;
  // Caption under the social row — set when the user taps X / GitHub so
  // they can read (and re-copy) the URL just placed on the clipboard.
  // Cleared when a different social with no URL is tapped (e.g. mail).
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const handleSocialPress = useCallback(
    async (social: OptionsPanelSocial) => {
      if (social.id === 'mail') {
        setCopiedUrl(null);
        social.onPress();
        return;
      }
      // Copy to clipboard + reveal the URL caption (so the user can review or re-copy).
      Clipboard.setString(social.url);
      setCopiedUrl(social.url);
      onLinkCopied?.(social.url);
      // Also open the URL in the device's browser. Same pattern used by the
      // block-explorer link in the transaction detail screen.
      const supported = await Linking.canOpenURL(social.url);
      if (supported) {
        await Linking.openURL(social.url);
      } else {
        console.log('Cannot open social URL');
      }
    },
    [onLinkCopied],
  );

  const tripleChevron = useMemo(
    () => (
      <Pressable
        kind="icon"
        testID="optionspanel.close"
        onPress={onClose}
        hitSlop={12}
        style={{ padding: 4 }}
      >
        <View
          style={{
            width: 25,
            height: 25,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MenuMorphIcon />
        </View>
      </Pressable>
    ),
    [onClose],
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgCanvas }}>
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 8,
        }}
      >
        {/* The Settings door, mirrored to the left: the chevrons sit where
            the Header's menu morphs, at the right. It balances the chevron
            column, so the title stays centred whether or not it is there. */}
        <View style={{ width: 33, alignItems: 'flex-start' }}>
          {onSettings && (
            <Pressable
              kind="icon"
              testID="header.settings"
              onPress={onSettings}
              hitSlop={12}
            >
              <BoltIcon size={iconSize} color={colors.fgMuted} />
            </Pressable>
          )}
        </View>
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text variant="subtitle">{title}</Text>
        </View>
        {tripleChevron}
      </View>

      {/* Grid of actions — 4 columns */}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        {...edges}
        contentContainerStyle={{
          paddingTop: 28,
          paddingHorizontal: 8,
          paddingBottom: 24,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
          }}
        >
          {actions.map(action => (
            <Pressable
              kind="tile"
              key={action.id}
              testID={action.testID}
              onPress={action.disabled ? undefined : action.onPress}
              style={{
                width: columns === 4 ? '25%' : '50%',
                alignItems: 'center',
                paddingVertical: 12,
                opacity: action.disabled ? 0.35 : 1,
              }}
            >
              <TourTarget
                id="seed"
                active={action.testID === 'menu.walletseedufvk'}
                style={{ marginBottom: 6 }}
              >
                <PressTile
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: radiusMd,
                    backgroundColor: colors.bgSurface,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {action.icon}
                  {action.badge && (
                    <View
                      testID={`${action.testID}.badge`}
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        top: -4,
                        right: -4,
                        width: 11,
                        height: 11,
                        borderRadius: radiusPill,
                        borderWidth: 2.5,
                        borderColor: colors.bgCanvas,
                        backgroundColor: colors.fgWarning,
                        boxSizing: 'content-box',
                      }}
                    />
                  )}
                </PressTile>
              </TourTarget>
              <Text
                variant="caption"
                numberOfLines={columns === 4 ? 2 : 3}
                style={{ textAlign: 'center', paddingHorizontal: space4 }}
              >
                {action.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      {fades}

      {/* Footer: socials */}
      <View style={{ paddingHorizontal: 24, paddingBottom: 24 }}>
        {/* Caption: URL copied to clipboard. Rendered ABOVE the social row
            so the Android snackbar (anchored to the bottom of the screen)
            cannot occlude it. Selectable so the user can also grab the URL
            manually if the clipboard write failed silently. */}
        {!!copiedUrl && (
          <View
            style={{ paddingTop: 16, paddingBottom: 4, alignItems: 'center' }}
          >
            <Text
              variant="caption"
              tone="muted"
              style={{ textAlign: 'center' }}
              selectable
            >
              {copiedUrl}
            </Text>
          </View>
        )}

        {socials && socials.length > 0 && (
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 28,
              paddingTop: 16,
              paddingBottom: 20,
            }}
          >
            {socials.map(social => (
              <Pressable
                kind="icon"
                key={social.id}
                onPress={() => handleSocialPress(social)}
                hitSlop={8}
                style={{ padding: 4 }}
              >
                {/* Sizes are proportional to each SVG's viewBox
                    (X 30 / Github 37 / Mail 35) so the glyphs render at
                    a comparable visual weight instead of all collapsing
                    to the same pixel box. */}
                {social.id === 'x' && <XSocial width={22} height={22} />}
                {social.id === 'github' && <Github width={27} height={27} />}
                {social.id === 'mail' && <Mail width={29} height={29} />}
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </View>
  );
};

export default React.memo(OptionsPanel);
