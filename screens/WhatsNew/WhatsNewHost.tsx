import React, { useEffect, useRef } from 'react';
import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { getVersion } from 'react-native-device-info';

import { useTourStage } from '@app/context/spotlightTour';
import { whatsNewFor } from '@app/releases/whatsNew';
import { writeWhatsNewSeen } from '@app/services/WhatsNewSeenImpl';
import WhatsNewSheet from '@ui/widgets/WhatsNewSheet';

/** Opens the news of this version over History once after an update, and records them as shown when they close. */
export default function WhatsNewHost() {
  const { run, finish } = useTourStage();
  const sheet = useRef<BottomSheetModal>(null);
  const showing = run.kind === 'whatsNew';
  const version = getVersion();

  useEffect(() => {
    if (showing) {
      sheet.current?.present();
    }
  }, [showing]);

  return (
    <WhatsNewSheet
      ref={sheet}
      version={version}
      items={whatsNewFor(version)}
      onClose={() => sheet.current?.dismiss()}
      onDismiss={() => {
        writeWhatsNewSeen(version);
        finish();
      }}
    />
  );
}
