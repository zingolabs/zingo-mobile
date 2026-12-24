import React, { ReactNode } from 'react';
import { useShallowMemo } from './useShallowMemo';
import { DEFAULT_FIAT } from '@app/price/fiatCurrencies';
import { PERMITTED } from '@app/walletBackend/transforms/sendPermit';
import { ABSENT_MIXNET_VIEW } from '@app/walletBackend/transforms/mixnetView';
import { INITIAL_SERVER_HEALTH_VIEW } from '@app/services/serverHealthMonitor';

import {
  InfoType,
  ZecPriceType,
  BackgroundType,
  SendPageStateClass,
  ToAddrClass,
  NetInfoType,
  remoteServer,
  AddressBookFileClass,
  LanguageEnum,
  SelectServerEnum,
  ChainNameEnum,
  AppContextLoaded,
  BlockExplorerEnum,
} from '@app/AppState';

import { RPCSyncStatusType } from '@app/walletBackend/types/RPCSyncStatusType';

export const defaultAppContextLoaded: AppContextLoaded = {
  netInfo: {} as NetInfoType,
  syncingStatus: {} as RPCSyncStatusType,
  rescan: 'none',
  totalBalance: null,
  addresses: null,
  valueTransfers: null,
  valueTransfersTotal: null,
  messages: null,
  messagesTotal: null,
  sendPageState: new SendPageStateClass(new ToAddrClass(0)),
  setSendPageState: () => {},
  info: {} as InfoType,
  birthday: 0,
  defaultUnifiedAddress: '',
  server: remoteServer('', ChainNameEnum.noneChainName),
  language: LanguageEnum.en,
  zecPrice: {
    zecPrice: 0,
    currency: DEFAULT_FIAT,
    usd: 0,
    date: 0,
  } as ZecPriceType,
  privacy: false,
  privacySetting: false,
  flipToHide: false,
  readOnly: false,
  translate: () => '',
  backgroundSyncInfo: {
    batches: 0,
    message: '',
    date: 0,
    dateEnd: 0,
  } as BackgroundType,
  backgroundError: { title: '', error: '' },
  setBackgroundError: () => {},
  lastError: '',
  setLastError: () => {},
  orchardPool: true,
  saplingPool: true,
  transparentPool: true,
  addLastSnackbar: () => {},
  addActionSnackbar: () => {},
  restartApp: () => {},
  scrollToTop: false,
  setScrollToTop: () => {},
  scrollToNewest: false,
  setScrollToNewest: () => {},
  setShieldingAmount: () => {},
  sendTransaction: async () => ({ kind: 'sent', receipt: '' }),
  sendSwapDeposit: async () => [],
  resumeSwapDeposit: async () => [],
  setServerOption: async () => ({ kind: 'ok' }),
  clearToAddr: () => {},
  doRescan: async () => {},
  setAddressBook: () => {},
  setLanguageOption: async () => {},
  setBiometricsOption: async () => {},
  setBlockExplorerOption: async () => {},
  setFiatCurrencyOption: async () => {},
  walletId: '',
  switchWallet: async () => ({ kind: 'failed' }),
  restoreInPlace: async () => {},
  deleteWallet: async () => {},
  addWallet: async () => ({ kind: 'failed', message: '' }),
  enterAdded: async () => {},
  importFound: async () => ({ kind: 'failed', message: '' }),
  switching: { kind: 'none' },
  wallets: [],
  refreshWallets: async () => {},
  somePending: false,
  addressBook: [] as AddressBookFileClass[],
  addressTags: {},
  saveAddressTag: async () => {},
  removeAddressTags: async () => {},
  launchAddTagModal: () => {},
  biometrics: false,
  selectServer: SelectServerEnum.auto,
  walletChainName: ChainNameEnum.noneChainName,
  shieldingAmount: 0,
  showSwipeableIcons: true,
  doRefresh: () => {},
  setZecPrice: () => {},
  zingolibVersion: '',
  setPrivacyOption: async () => {},
  setFlipToHideOption: async () => {},
  seedBackedUp: true,
  seedBackedUpAt: 0,
  setSeedBackedUp: async () => {},
  viewOnlyNoticeDismissed: false,
  dismissViewOnlyNotice: async () => {},
  blockExplorer: BlockExplorerEnum.Zcashexplorer,
  fiatCurrency: DEFAULT_FIAT,
  mixnetView: ABSENT_MIXNET_VIEW,
  reenableMixnet: async () => {},
  sendPermitNow: () => PERMITTED,
  serverHealth: INITIAL_SERVER_HEALTH_VIEW,
  reportServerProbe: () => {},
  switchServerFromHealth: async () => false,
  returnToDefaultServer: async () => {},
  avoidedServers: [],
  stayOnServer: () => {},
};

export const ContextAppLoaded = React.createContext(defaultAppContextLoaded);

type ContextProviderProps = {
  children: ReactNode;
  value: AppContextLoaded;
};

export const ContextAppLoadedProvider = ({
  children,
  value,
}: ContextProviderProps) => {
  const stableValue = useShallowMemo(value);
  return (
    <ContextAppLoaded.Provider value={stableValue}>
      {children}
    </ContextAppLoaded.Provider>
  );
};
