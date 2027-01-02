/* geometry-gap: DESIGN.md known gap */
/* eslint-disable react-native/no-inline-styles */
import React, { useContext } from 'react';
import { Platform, Text, View } from 'react-native';

import { useTheme } from '@app/theme';
import Pressable from '@ui/primitives/Pressable';
import { ContextAppLoaded } from '@app/context';
import Utils from '@app/utils';
import { ChainLogo } from '@ui/widgets/ChainSelect';
import { WalletIcon } from '@ui/primitives/Icons/WalletIcon';
import { themeTokens } from '@app/theme';

const INK_SOFT = themeTokens.fgMuted;
const INK_CODE = themeTokens.fgDefault;
const PUBLIC_INK = themeTokens.fgTransparent;
const PUBLIC_BG = themeTokens.bgTransparent;
const LEGACY_INK = themeTokens.fgWarning;
const LEGACY_BG = themeTokens.bgWarningSubtle;
const CURRENT_INK = themeTokens.fgAccent;
const CURRENT_BG = themeTokens.bgAccentSubtle;
const WALLET_INK = themeTokens.fgViewOnly;
const WALLET_BG = themeTokens.bgViewOnlySubtle;
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

export type RowAvatar =
  { kind: 'initial'; color: string; ticker: string } | { kind: 'wallet' };

export type RowTag = 'none' | 'public' | 'legacy' | 'current' | 'viewOnly';

type AddressRowHeadProps = {
  testID: string;
  name: string;
  /** The chain ticker beside the name; a wallet address has none. */
  ticker: string;
  address: string;
  avatar: RowAvatar;
  tag: RowTag;
  expanded: 'none' | 'open' | 'closed';
  /** Dims the name and the address of a contact the wallet can no longer pay. */
  disabled?: boolean;
  /** Drawn after the tag. */
  info?: React.ReactNode;
  onPress: () => void;
};

// The visible part of an address book row: avatar, name, short address and its tag.
const AddressRowHead: React.FunctionComponent<AddressRowHeadProps> = ({
  testID,
  name,
  ticker,
  address,
  avatar,
  tag,
  expanded,
  disabled = false,
  info,
  onPress,
}) => {
  const { translate } = useContext(ContextAppLoaded);
  const { colors } = useTheme();
  const tagLook =
    tag === 'public'
      ? { ink: PUBLIC_INK, bg: PUBLIC_BG, key: 'addressbook.public' }
      : tag === 'legacy'
        ? { ink: LEGACY_INK, bg: LEGACY_BG, key: 'receive.legacy' }
        : tag === 'viewOnly'
          ? { ink: WALLET_INK, bg: WALLET_BG, key: 'wallets.view-only' }
          : { ink: CURRENT_INK, bg: CURRENT_BG, key: 'addressbook.in-use' };

  return (
    <Pressable
      kind="row"
      testID={`${testID}.head`}
      accessibilityRole="button"
      accessibilityState={
        expanded === 'none' ? undefined : { expanded: expanded === 'open' }
      }
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 62,
        paddingVertical: 8,
        paddingHorizontal: 13,
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          backgroundColor:
            avatar.kind === 'initial' ? `${avatar.color}29` : WALLET_BG,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {avatar.kind === 'initial' ? (
          <>
            <Text
              style={{
                color: avatar.color,
                fontSize: 15,
                fontWeight: '700',
              }}
            >
              {name.slice(0, 1).toUpperCase()}
            </Text>
            <View
              style={{
                position: 'absolute',
                right: -5,
                bottom: -5,
                width: 22,
                height: 22,
                borderRadius: 11,
                borderWidth: 2,
                borderColor: colors.bgSurface,
                backgroundColor: colors.bgSurface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ChainLogo chain={avatar.ticker} size={18} />
            </View>
          </>
        ) : (
          <WalletIcon size={20} color={WALLET_INK} />
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
          <Text
            numberOfLines={1}
            style={{
              flexShrink: 1,
              color: disabled ? INK_SOFT : colors.fgDefault,
              fontSize: 13,
              lineHeight: 18,
              fontWeight: '600',
            }}
          >
            {name}
          </Text>
          {!!ticker && (
            <Text
              style={{
                marginLeft: 8,
                color: INK_SOFT,
                fontSize: 12,
                fontWeight: '600',
                letterSpacing: 0.5,
              }}
            >
              {ticker}
            </Text>
          )}
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 7,
            marginTop: 2,
          }}
        >
          <Text
            style={{
              color: disabled ? INK_SOFT : INK_CODE,
              fontFamily: MONO,
              fontSize: 12,
              fontWeight: '400',
            }}
          >
            {Utils.trimToSmall(address, 7)}
          </Text>
          {tag !== 'none' && (
            <Text
              testID={`${testID}.${tag}`}
              style={{
                color: tagLook.ink,
                backgroundColor: tagLook.bg,
                fontSize: 12,
                fontWeight: '600',
                letterSpacing: 0.4,
                paddingHorizontal: 6,
                paddingVertical: 1,
                borderRadius: 5,
                overflow: 'hidden',
              }}
            >
              {(translate(tagLook.key) as string).toUpperCase()}
            </Text>
          )}
          {info}
        </View>
      </View>
    </Pressable>
  );
};

export default AddressRowHead;
