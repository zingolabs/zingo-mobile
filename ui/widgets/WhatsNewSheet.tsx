/* eslint-disable react-native/no-inline-styles */
import React, { useContext } from 'react';
import { View } from 'react-native';
import { BottomSheetModal } from '@gorhom/bottom-sheet';

import {
  iconSizeMd,
  radiusSm,
  space12,
  space16,
  space24,
  useTheme,
} from '@app/theme';
import { ContextAppLoaded } from '@app/context';
import { WhatsNewIcon, WhatsNewItem } from '@app/releases/whatsNew';
import AppSheetModal, {
  SheetFooter,
  SheetScrollView,
} from '@ui/primitives/AppSheetModal';
import Button from '@ui/primitives/Button';
import Text from '@ui/primitives/Text';
import ReleaseVersion from '@ui/widgets/ReleaseVersion';
import { ArrowDownIcon } from '@ui/primitives/Icons/ArrowDownIcon';
import { CoinsIcon } from '@ui/primitives/Icons/CoinsIcon';
import { CompassIcon } from '@ui/primitives/Icons/CompassIcon';
import { MessagesIcon } from '@ui/primitives/Icons/MessagesIcon';
import { NymIcon } from '@ui/primitives/Icons/NymIcon';
import { PlaneIcon } from '@ui/primitives/Icons/PlaneIcon';
import { SaplingIcon } from '@ui/primitives/Icons/SaplingIcon';
import { ShieldCheckIcon } from '@ui/primitives/Icons/ShieldCheckIcon';
import { SlidersIcon } from '@ui/primitives/Icons/SlidersIcon';
import { SparklesIcon } from '@ui/primitives/Icons/SparklesIcon';
import { SwapTabIcon } from '@ui/primitives/Icons/TabIcons';
import { WalletIcon } from '@ui/primitives/Icons/WalletIcon';

/** The icon of each keyword, all in one muted colour. */
function ItemIcon({ icon }: { icon: WhatsNewIcon }) {
  const { colors } = useTheme();
  const props = { size: iconSizeMd, color: colors.fgMuted };
  switch (icon) {
    case 'shield':
      return <ShieldCheckIcon {...props} />;
    case 'swap':
      return (
        <SwapTabIcon
          size={iconSizeMd}
          color={colors.fgMuted}
          leaf={colors.fgMuted}
          vein={colors.bgSurface}
        />
      );
    case 'coins':
      return <CoinsIcon {...props} />;
    case 'compass':
      return <CompassIcon {...props} />;
    case 'wallet':
      return <WalletIcon {...props} />;
    case 'messages':
      return <MessagesIcon {...props} />;
    case 'send':
      return <PlaneIcon {...props} />;
    case 'receive':
      return <ArrowDownIcon {...props} />;
    case 'nym':
      return <NymIcon size={iconSizeMd} color={colors.fgMuted} />;
    case 'sparkles':
      return <SparklesIcon {...props} />;
    case 'settings':
      return <SlidersIcon {...props} />;
    case 'sapling':
      return <SaplingIcon {...props} />;
  }
}

const SNAP_POINTS = ['88%'];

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
    <AppSheetModal
      ref={ref}
      handle
      snapPoints={SNAP_POINTS}
      onDismiss={onDismiss}
    >
      <SheetScrollView
        testID="whatsnew"
        contentContainerStyle={{ paddingHorizontal: space24 }}
      >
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
                  width: 36,
                  height: 36,
                  borderRadius: radiusSm,
                  backgroundColor: colors.bgMutedSubtle,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ItemIcon icon={item.icon} />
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
      </SheetScrollView>
      <SheetFooter
        style={{
          paddingTop: space16,
          paddingHorizontal: space24,
          borderTopWidth: 1,
          borderTopColor: colors.borderSubtle,
        }}
      >
        <Button
          testID="whatsnew.close"
          variant="primary"
          title={t('close')}
          onPress={onClose}
        />
      </SheetFooter>
    </AppSheetModal>
  );
});

export default WhatsNewSheet;
