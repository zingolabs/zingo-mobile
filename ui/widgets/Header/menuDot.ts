import { ServerLevel } from '@app/walletBackend/transforms/indexerLink';

/** The menu dot shows the worst news: a down server in red, a slow one or an unsaved seed in amber. */
export const menuDotTone = (
  health: ServerLevel,
  seedUnsaved: boolean,
): 'danger' | 'warning' | 'none' =>
  health === 'down' || health === 'unreachable'
    ? 'danger'
    : health === 'slow' || seedUnsaved
      ? 'warning'
      : 'none';
