jest.mock('react-native', () => {
  const RN = jest.requireActual('react-native');

  RN.NativeModules.RPCModule = {
    getLatestBlockServerInfo: jest.fn(() => '{}'),
    probeServerInfo: jest.fn(() => '{}'),
    getLatestBlockWalletInfo: jest.fn(() => '{}'),
    walletExists: jest.fn(() => 'false'),
    claimClient: jest.fn(() => ''),
    walletChainInfo: jest.fn(() => 'main'),
    walletsInfo: jest.fn(() => '{ "active": null, "wallets": [] }'),
    updateWalletMetaProcess: jest.fn(() => '{}'),
    loadWalletProcess: jest.fn(() => '{}'),
    deleteWalletProcess: jest.fn(() => 'true'),
    diskSpaceInfo: jest.fn(() => '{ "free": 0, "largest": 0 }'),
    getValueTransfersList: jest.fn(
      () => '{ "value_transfers": [], "total": 0 }',
    ),
    createNewWallet: jest.fn(
      () => '{ "seed": "seed phrase test", "birthday": 0 }',
    ),
    doSave: jest.fn(),
    pollSyncInfo: jest.fn(() => '{}'),
    runSyncProcess: jest.fn(() => '{}'),
    pauseSyncProcess: jest.fn(() => '{}'),
    stopSyncProcess: jest.fn(() => '{}'),
    syncCaughtUpInfo: jest.fn(() => '{}'),
    statusSyncInfo: jest.fn(() => '{}'),
    runRescanProcess: jest.fn(() => '{}'),
    infoServerInfo: jest.fn(() => '{}'),
    getSeedInfo: jest.fn(() => '{}'),
    getUfvkInfo: jest.fn(() => '{}'),
    changeServerProcess: jest.fn(() => '{}'),
    walletKindInfo: jest.fn(() => '{}'),
    parseAddressInfo: jest.fn(() => '{}'),
    parseUfvkInfo: jest.fn(() => '{}'),
    getVersionInfo: jest.fn(() => '{}'),
    getMessagesInfo: jest.fn(() => '{}'),
    getBalanceInfo: jest.fn(() => '{}'),
    getTotalMemobytesToAddressInfo: jest.fn(() => '{}'),
    getTotalValueToAddressInfo: jest.fn(() => '{}'),
    getTotalSpendsToAddressInfo: jest.fn(() => '{}'),
    zecPriceInfo: jest.fn(() => '{}'),
    networkStatusInfo: jest.fn(() => 'null'),
    osReportedChange: jest.fn(() => Promise.resolve()),
    nymHttpGet: jest.fn(() =>
      Promise.reject(Object.assign(new Error('Offline'), { code: 'Offline' })),
    ),
    nymHttpPost: jest.fn(() =>
      Promise.reject(Object.assign(new Error('Offline'), { code: 'Offline' })),
    ),
    nymGrpcCall: jest.fn(() =>
      Promise.reject(Object.assign(new Error('Offline'), { code: 'Offline' })),
    ),
    removeTransactionProcess: jest.fn(() => '{}'),
    getSpendableBalanceWithAddressInfo: jest.fn(() => '{}'),
    getSpendableBalanceTotalInfo: jest.fn(() => '{}'),
    getOptionWalletInfo: jest.fn(() => '{}'),
    setOptionWalletProcess: jest.fn(() => '{}'),
    getUnifiedAddressesInfo: jest.fn(() => '{}'),
    getTransparentAddressesInfo: jest.fn(() => '{}'),
    createNewUnifiedAddressProcess: jest.fn(() => '{}'),
    createNewTransparentAddressProcess: jest.fn(() => '{}'),
    checkMyAddressInfo: jest.fn(() => '{}'),
    getWalletSaveRequiredInfo: jest.fn(() => '{}'),
    setConfigWalletToProdProcess: jest.fn(() => '{}'),
    getConfigWalletPerformanceInfo: jest.fn(() => '{}'),
    getWalletVersionInfo: jest.fn(() => '{}'),
    sendProcess: jest.fn(() => '{}'),
    sendAllProcess: jest.fn(() => '{}'),
    shieldProcess: jest.fn(() => '{}'),
    confirmProcess: jest.fn(() => '{}'),
    previewSendProcess: jest.fn(() => '{}'),
    previewSendAllProcess: jest.fn(() => '{}'),
    previewShieldProcess: jest.fn(() => '{}'),
    declineProcess: jest.fn(() => '{}'),
    sendSwapDepositProcess: jest.fn(() => '{}'),
    reserveRefundAddressProcess: jest.fn(() => '{}'),
    deriveRefundAddressProcess: jest.fn(() => '{}'),
  };
  RN.NativeModules.ScreenSecurity = {
    setSecure: jest.fn(() => Promise.resolve(true)),
  };
  RN.NativeModules.DeviceAuth = {
    canAuthenticate: jest.fn(async () => ({ available: true, code: '' })),
    authenticate: jest.fn(async () => ({
      outcome: 'authenticated',
      code: '',
    })),
  };
  RN.View = jest.fn();
  RN.RefreshControl = jest.fn(() => null);

  return RN;
});
