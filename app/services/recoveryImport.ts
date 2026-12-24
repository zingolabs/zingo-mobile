import { ChainNameEnum, SelectServerEnum } from '@app/AppState';
import ServerType from '@app/AppState/types/ServerType';
import { homeServer } from '@app/uris/automaticServers';
import type { RecoveryEntry } from '@app/services/recoveryWalletInfo';

type ServerChoice = { server: ServerType; selectServer: SelectServerEnum };

/** The network a saved wallet comes back on: its own, or Mainnet for a single-wallet entry. */
export const entryChain = (entry: RecoveryEntry): ChainNameEnum =>
  (entry.chain || ChainNameEnum.mainChainName) as ChainNameEnum;

/** The server a saved wallet comes back on: Recommended, the network's home server. */
export const entryServer = (chain: ChainNameEnum): ServerChoice => ({
  server: homeServer(chain),
  selectServer: SelectServerEnum.auto,
});
