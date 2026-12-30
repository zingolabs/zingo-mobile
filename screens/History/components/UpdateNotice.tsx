import React, { useContext } from 'react';

import { ContextAppLoaded } from '@app/context';
import { Release } from '@app/updates/release';
import Button from '@ui/primitives/Button';
import Banner from '@ui/widgets/Banner';

type UpdateNoticeProps = {
  release: Release;
  /** Opens the sheet that leaves Nym for GitHub. */
  onUpdate: () => void;
  onDismiss: () => void;
};

/** A newer release on GitHub, for an APK installed by hand. Installing it is up to the user. */
const UpdateNotice: React.FunctionComponent<UpdateNoticeProps> = ({
  release,
  onUpdate,
  onDismiss,
}) => {
  const { translate } = useContext(ContextAppLoaded);

  return (
    <Banner
      testID="updates.notice"
      tone="update"
      title={translate('updates.notice-title') as string}
      actionBeside
      dismissBeside
      onDismiss={onDismiss}
      dismissLabel={translate('updates.dismiss') as string}
      dismissTestID="updates.dismiss"
      action={
        <Button
          testID="updates.update"
          variant="primary"
          size="small"
          inline
          title={translate('updates.update') as string}
          onPress={onUpdate}
        />
      }
    >
      {(translate('updates.notice-body') as string)
        .replace('{version}', release.version)
        .replace('{build}', String(release.build))}
    </Banner>
  );
};

export default UpdateNotice;
