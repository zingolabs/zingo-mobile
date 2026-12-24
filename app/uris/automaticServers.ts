import { ChainNameEnum } from '@app/AppState/enums/ChainNameEnum';
import ServerType, { remoteServer } from '@app/AppState/types/ServerType';

/** The host of Zingo's own server. */
export const OUR_SERVER_HOST = 'zec.global';

const HOME = `https://${OUR_SERVER_HOST}:443`;

/** The servers Recommended uses on each chain, the home server first and its backups in failover order. */
export const AUTOMATIC_SERVERS: Record<ChainNameEnum, readonly string[]> = {
  [ChainNameEnum.mainChainName]: [
    HOME,
    'https://zero.zec.rocks:443',
    'https://caution.fastz.cash:443',
  ],
  [ChainNameEnum.testChainName]: ['https://testnet.zec.rocks:443'],
  [ChainNameEnum.regtestChainName]: [],
  [ChainNameEnum.noneChainName]: [],
};

/** The home server of `chain`, Mainnet's for a chain that has none. */
export const homeServer = (
  chain: ChainNameEnum,
): Extract<ServerType, { kind: 'remote' }> => {
  const uri = AUTOMATIC_SERVERS[chain][0];
  if (uri === undefined) {
    return remoteServer(HOME, ChainNameEnum.mainChainName);
  }
  return remoteServer(uri, chain);
};

/** Whether `uri` is a Recommended server of any chain. */
export const isAutomaticServer = (uri: string): boolean =>
  Object.values(AUTOMATIC_SERVERS).some(servers => servers.includes(uri));

/** Whether `uri` points at Zingo's own server. */
export const isOurServer = (uri: string): boolean =>
  uri
    .replace(/^[a-z]+:\/\//i, '')
    .replace(/[:/].*$/, '')
    .toLowerCase() === OUR_SERVER_HOST;
