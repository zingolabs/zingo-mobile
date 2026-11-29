/* eslint-disable react-native/no-inline-styles */
import React, { useContext } from 'react';
import { View } from 'react-native';
import { BottomSheetModal } from '@gorhom/bottom-sheet';

import {
  iconSize,
  radiusPill,
  space12,
  space16,
  space20,
  space24,
  touchTarget,
  useTheme,
} from '@app/theme';
import { ContextAppLoaded } from '@app/context';
import { WhatsNewIcon, WhatsNewItem } from '@app/releases/whatsNew';
import AppSheetModal from '@ui/primitives/AppSheetModal';
import Button from '@ui/primitives/Button';
import Text from '@ui/primitives/Text';
import ReleaseVersion from '@ui/widgets/ReleaseVersion';
import MixnetIcon from '@ui/primitives/Icons/MixnetIcon';
import { ArrowDownIcon } from '@ui/primitives/Icons/ArrowDownIcon';
import { MessagesIcon } from '@ui/primitives/Icons/MessagesIcon';
import { PlaneIcon } from '@ui/primitives/Icons/PlaneIcon';
import { ShieldCheckIcon } from '@ui/primitives/Icons/ShieldCheckIcon';
import { SlidersIcon } from '@ui/primitives/Icons/SlidersIcon';
import { SparklesIcon } from '@ui/primitives/Icons/SparklesIcon';
import { SwapIcon } from '@ui/primitives/Icons/SwapIcon';
import { WalletIcon } from '@ui/primitives/Icons/WalletIcon';

/** The icon of each keyword, in the accent; the mixnet keeps its own mark. */
function ItemIcon({ icon, color }: { icon: WhatsNewIcon; color: string }) {
  const props = { size: iconSize, color };
  switch (icon) {
    case 'shield':
      return <ShieldCheckIcon {...props} />;
    case 'swap':
      return <SwapIcon {...props} />;
    case 'wallet':
      return <WalletIcon {...props} />;
    case 'messages':
      return <MessagesIcon {...props} />;
    case 'send':
      return <PlaneIcon {...props} />;
    case 'receive':
      return <ArrowDownIcon {...props} />;
    case 'nym':
      return <MixnetIcon phase="ready" />;
    case 'sparkles':
      return <SparklesIcon {...props} />;
    case 'settings':
      return <SlidersIcon {...props} />;
  }
}

/** A release's news in a sheet: the version, its changes and Close. */
const WhatsNewSheet = React.forwardRef<
  BottomSheetModal,
  {
    version: string;
    items: ReadonlyArray<WhatsNewItem>;
    onClose: () => void;
    onDismiss?: () => void;
  }
>(({ version, items, onClose, onDismiss }, ref) => {
  const { colors } = useTheme();
  const { translate } = useContext(ContextAppLoaded);
  const t = (key: string) => translate(key) as string;

  return (
    <AppSheetModal ref={ref} handle onDismiss={onDismiss}>
      <View testID="whatsnew" style={{ paddingHorizontal: space24 }}>
        <ReleaseVersion version={`v${version}`} />
        <View
          style={{ borderTopWidth: 1, borderTopColor: colors.borderSubtle }}
        >
          {items.map(item => (
            <View
              key={item.titleKey}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                columnGap: space12,
                paddingVertical: space16,
                borderBottomWidth: 1,
                borderBottomColor: colors.borderSubtle,
              }}
            >
              <View
                style={{
                  width: touchTarget,
                  height: touchTarget,
                  borderRadius: radiusPill,
                  backgroundColor: colors.bgAccentSubtle,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ItemIcon icon={item.icon} color={colors.fgAccent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {t(item.titleKey)}
                </Text>
                <Text variant="bodySmall" tone="muted" numberOfLines={2}>
                  {t(item.bodyKey)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </View>
      <View style={{ paddingTop: space20, paddingHorizontal: space24 }}>
        <Button
          testID="whatsnew.close"
          variant="primary"
          title={t('close')}
          onPress={onClose}
        />
      </View>
    </AppSheetModal>
  );
});

export default WhatsNewSheet;
