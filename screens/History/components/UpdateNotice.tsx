import React, { useContext } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';

import { ContextAppLoaded } from '@app/context';
import { Release } from '@app/updates/release';
import { space8 } from '@app/theme';
import Button from '@ui/primitives/Button';
import Banner from '@ui/widgets/Banner';

type UpdateNoticeProps = {
  release: Release;
  onDismiss: () => void;
};

/** A newer release on GitHub, for an APK installed by hand. Installing it stays with the user. */
const UpdateNotice: React.FunctionComponent<UpdateNoticeProps> = ({
  release,
  onDismiss,
}) => {
  const { translate, addLastSnackbar } = useContext(ContextAppLoaded);

  return (
    <Banner
      testID="updates.notice"
      tone="info"
      title={(translate('updates.notice-title') as string)
        .replace('{version}', release.version)
        .replace('{build}', String(release.build))}
      onDismiss={onDismiss}
      dismissLabel={translate('updates.dismiss') as string}
      dismissTestID="updates.dismiss"
      action={
        <View style={styles.actions}>
          <Button
            testID="updates.copy"
            variant="secondary"
            size="small"
            inline
            title={translate('updates.copy-link') as string}
            onPress={() => {
              Clipboard.setString(release.url);
              addLastSnackbar(translate('linkcopied') as string);
            }}
          />
          <Button
            testID="updates.view"
            variant="primary"
            size="small"
            inline
            title={translate('updates.view-release') as string}
            onPress={() => Linking.openURL(release.url)}
          />
        </View>
      }
    >
      {translate('updates.notice-text') as string}
    </Banner>
  );
};

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: space8 },
});

export default UpdateNotice;
