import React, { ReactNode } from 'react';
import { useShallowMemo } from './useShallowMemo';
import { DEFAULT_FIAT } from '@app/price/fiatCurrencies';

import {
  AppContextLoading,
  ZecPriceType,
  BackgroundType,
  NetInfoType,
  ChainNameEnum,
  remoteServer,
  LanguageEnum,
  SelectServerEnum,
  BlockExplorerEnum,
} from '@app/AppState';

export const defaultAppContextLoading: AppContextLoading = {
  netInfo: {} as NetInfoType,
  server: remoteServer('', ChainNameEnum.noneChainName),
  language: LanguageEnum.en,
  zecPrice: {
    zecPrice: 0,
    currency: DEFAULT_FIAT,
    usd: 0,
    date: 0,
  } as ZecPriceType,
  backgroundSyncInfo: {
    batches: 0,
    message: '',
    date: 0,
    dateEnd: 0,
  } as BackgroundType,
  translate: () => '',
  backgroundError: { title: '', error: '' },
  setBackgroundError: () => {},
  privacy: false,
  fiatCurrency: 'USD',
  readOnly: false,
  orchardPool: true,
  saplingPool: true,
  transparentPool: true,
  addLastSnackbar: () => {},
  biometrics: false,
  selectServer: SelectServerEnum.auto,
  zingolibVersion: '',
  setPrivacyOption: async () => {},
  setFiatCurrencyOption: async () => {},
  blockExplorer: BlockExplorerEnum.Zcashexplorer,
  biometricGate: { kind: 'passed' },
  retryGate: () => {},
  updating: false,
  busy: false,
  walletExists: false,
  freshInstall: false,
  walletError: null,
  errorResolved: false,
  retrying: false,
  errorShake: 0,
  serverStatus: 'ok',
  serverBlockHeight: '',
  serverLatencies: {},
  serverHeights: {},
  serverLists: {},
  serverBackGuard: { current: null },
  openServer: () => {},
  closeServer: () => {},
  stepBack: () => false,
  openCurrentWallet: () => {},
  createNewWallet: () => {},
  getwalletToRestore: () => {},
  retryOpenWallet: () => {},
  retryCreateWallet: () => {},
  switchToWalletChain: () => {},
  chooseAutomatic: async () => {},
  pickServer: async () => {},
  saveCustomServer: async () => true,
  setOffline: async () => {},
  probeServers: async () => {},
  listServers: async () => {},
  serverUnreachable: () => {},
  serversFor: () => [],
  doRestore: async () => {},
  recoveryEntries: [],
  importAllRecovery: () => {},
  foundDismissed: false,
  dismissFound: () => {},
  openOtherWallet: () => {},
  nameNewWallet: () => {},
};

export const ContextAppLoading = React.createContext(defaultAppContextLoading);

type ContextProviderProps = {
  children: ReactNode;
  value: AppContextLoading;
};

export const ContextAppLoadingProvider = ({
  children,
  value,
}: ContextProviderProps) => {
  const stableValue = useShallowMemo(value);
  return (
    <ContextAppLoading.Provider value={stableValue}>
      {children}
    </ContextAppLoading.Provider>
  );
};
