import { useContext, useEffect } from 'react';
import { ContextAppLoaded } from '@app/context';
import { SnackbarDurationEnum } from '@app/AppState';
import {
  askedThisSession,
  checkForRelease,
  confirmsLatest,
  useNewRelease,
} from '@app/updates/newRelease';

const MIN_WAIT_MS = 30_000;
const MAX_WAIT_MS = 180_000;

const randomWait = (): number =>
  MIN_WAIT_MS + Math.random() * (MAX_WAIT_MS - MIN_WAIT_MS);

/** Asks GitHub for a newer release once a session, over Nym, a random 30 to 180 s after Nym is ready. */
export function useUpdateCheck(wait: () => number = randomWait) {
  const { mixnetView, addLastSnackbar, translate } =
    useContext(ContextAppLoaded);
  const { loaded, eligible, notify } = useNewRelease();
  const ready =
    mixnetView.kind === 'transport' &&
    mixnetView.statusKey === 'mixnet.status.ready';

  useEffect(() => {
    if (!loaded || !eligible || !notify || !ready || askedThisSession()) {
      return;
    }
    const id = setTimeout(() => {
      checkForRelease().then(check => {
        if (confirmsLatest(check)) {
          addLastSnackbar(
            translate('updates.up-to-date') as string,
            SnackbarDurationEnum.long,
          );
        }
      });
    }, wait());
    return () => clearTimeout(id);
  }, [loaded, eligible, notify, ready, wait, addLastSnackbar, translate]);
}
