import React, { forwardRef, useContext } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { BottomSheetModal } from '@gorhom/bottom-sheet';

import { ContextAppLoaded } from '@app/context';
import { REPO, Release } from '@app/updates/release';
import { getZingoName } from '@app/utils/ZingoAppData';
import {
  iconSizeMd,
  iconSizeSm,
  radiusMd,
  radiusSm,
  slopFor,
  space4,
  space8,
  space12,
  space16,
  space20,
  space24,
  textVariants,
  useTheme,
} from '@app/theme';
import AppSheetModal, { SheetFooter } from '@ui/primitives/AppSheetModal';
import Button from '@ui/primitives/Button';
import Pressable from '@ui/primitives/Pressable';
import Text from '@ui/primitives/Text';
import { CheckIcon } from '@ui/primitives/Icons/CheckIcon';
import { CopyIcon } from '@ui/primitives/Icons/CopyIcon';
import { DownloadIcon } from '@ui/primitives/Icons/DownloadIcon';
import { InfoIcon } from '@ui/primitives/Icons/InfoIcon';
import { XIcon } from '@ui/primitives/Icons/XIcon';

type UpdateSheetProps = {
  /** The release the notice offered, or none before it does. */
  release: Release | undefined;
};

/** The step before leaving Nym for GitHub: the browser warning, the official repository, and the link. */
const UpdateSheet = forwardRef<BottomSheetModal, UpdateSheetProps>(
  ({ release }, ref) => {
    const { translate, addLastSnackbar } = useContext(ContextAppLoaded);
    const { colors } = useTheme();
    const t = (key: string) => translate(key) as string;
    const close = () =>
      (ref as React.RefObject<BottomSheetModal>)?.current?.dismiss();
    const [before, after] = t('updates.sheet-verify').split('{repo}');

    return (
      <AppSheetModal ref={ref}>
        {release && (
          <View testID="updates.sheet" style={styles.body}>
            <View style={styles.head}>
              <View
                style={[
                  styles.tile,
                  { backgroundColor: colors.bgAccentSubtle },
                ]}
              >
                <DownloadIcon size={iconSizeMd} color={colors.fgAccent} />
              </View>
              <View style={styles.headText}>
                <Text variant="bodyStrong">
                  {`${getZingoName()} ${release.version} (${release.build})`}
                </Text>
                <Text variant="bodySmall" tone="muted">
                  {t('updates.sheet-sub')}
                </Text>
              </View>
              <Pressable
                kind="icon"
                testID="updates.sheet-close"
                accessibilityRole="button"
                accessibilityLabel={t('close')}
                hitSlop={slopFor(iconSizeSm)}
                onPress={close}
              >
                <XIcon size={iconSizeSm} color={colors.fgMuted} />
              </Pressable>
            </View>
            <View
              style={[
                styles.note,
                {
                  backgroundColor: colors.bgCanvas,
                  borderColor: colors.bottomSheetBorder,
                },
              ]}
            >
              <InfoIcon size={iconSizeSm} color={colors.fgMuted} />
              <Text variant="bodySmall" tone="muted" style={styles.flexText}>
                {t('updates.sheet-note')}
              </Text>
            </View>
            <View style={styles.verify}>
              <CheckIcon size={iconSizeSm} color={colors.fgAccent} />
              <Text variant="bodySmall" tone="muted" style={styles.flexText}>
                {before}
                <Text variant="address" style={styles.repo}>
                  {REPO}
                </Text>
                {after}
              </Text>
            </View>
            <SheetFooter style={styles.footer}>
              <View style={styles.actions}>
                <View style={styles.action}>
                  <Button
                    testID="updates.copy"
                    variant="secondary"
                    icon={CopyIcon}
                    title={t('updates.copy-link')}
                    onPress={() => {
                      Clipboard.setString(release.url);
                      addLastSnackbar(t('linkcopied'));
                      close();
                    }}
                  />
                </View>
                <View style={styles.action}>
                  <Button
                    testID="updates.open"
                    variant="primary"
                    title={t('updates.open-github')}
                    onPress={() => {
                      close();
                      Linking.openURL(release.url);
                    }}
                  />
                </View>
              </View>
            </SheetFooter>
          </View>
        )}
      </AppSheetModal>
    );
  },
);

const styles = StyleSheet.create({
  body: { paddingTop: space24, paddingHorizontal: space20, gap: space16 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space12 },
  tile: {
    width: 36,
    height: 36,
    borderRadius: radiusSm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headText: { flex: 1, gap: space4 },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space8,
    paddingVertical: space12,
    paddingHorizontal: space16,
    borderWidth: 1,
    borderRadius: radiusMd,
  },
  verify: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space8,
    paddingHorizontal: space4,
  },
  flexText: { flex: 1 },
  repo: { fontSize: textVariants.bodySmall.fontSize, fontWeight: '600' },
  footer: { paddingHorizontal: space20, paddingTop: space20 },
  actions: { flexDirection: 'row', gap: space12 },
  action: { flex: 1 },
});

UpdateSheet.displayName = 'UpdateSheet';

export default UpdateSheet;
