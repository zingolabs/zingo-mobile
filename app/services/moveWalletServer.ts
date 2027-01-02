import { GlobalConst, SelectServerEnum } from '@app/AppState';
import ServerType, { nativeUri } from '@app/AppState/types/ServerType';
import { changeServer, loadWallet } from '@app/walletBackend';
import { DEFAULT_PERFORMANCE_LEVEL } from '@app/walletBackend/enums/RPCPerformanceLevelEnum';

export type ServerMove =
  | { kind: 'moved' }
  | { kind: 'reopened' }
  | { kind: 'error'; message: string; reopened: boolean };

type Args = {
  walletId: string;
  from: ServerType;
  to: ServerType;
  mode: SelectServerEnum;
  spending: boolean;
  stopSync: () => Promise<void>;
};

const open = (walletId: string, server: ServerType) =>
  loadWallet(
    walletId,
    nativeUri(server),
    server.chainName,
    DEFAULT_PERFORMANCE_LEVEL,
    GlobalConst.minConfirmations.toString(),
  );

/**
 * Moves the open wallet to `to`. zingolib connects first and changes nothing
 * when the server does not answer, which refuses the move. Automatic is the
 * default server whether it answers or not, so there the wallet is reopened
 * on it instead and syncs once it answers. A reopen drops a transaction on
 * its way, so none happens while `spending`.
 */
export async function moveWalletServer({
  walletId,
  from,
  to,
  mode,
  spending,
  stopSync,
}: Args): Promise<ServerMove> {
  const moved = await changeServer(nativeUri(to));
  if (moved.ok) {
    return { kind: 'moved' };
  }
  const message = moved.error.message;
  if (mode !== SelectServerEnum.auto || to.kind !== 'remote' || spending) {
    return { kind: 'error', message, reopened: false };
  }
  await stopSync();
  const reopened = await open(walletId, to);
  if (reopened.ok) {
    return { kind: 'reopened' };
  }
  /** A failed open leaves no client: the wallet goes back where it was. */
  await open(walletId, from);
  return { kind: 'error', message: reopened.error.message, reopened: true };
}
