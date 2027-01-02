jest.mock('@app/swap/swapStorage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

jest.mock('@app/walletBackend', () => ({
  __esModule: true,
  readOpenWalletId: jest.fn(async () => 'wallet-1'),
  createNewUnifiedAddress: jest.fn(),
}));

jest.mock('@app/services/WalletLocalData', () => ({
  __esModule: true,
  adoptWalletOnFile: jest.fn(async () => undefined),
}));

jest.mock('@app/swap', () => {
  const actual = jest.requireActual('@app/swap');
  return {
    __esModule: true,
    ...actual,
    createSwapService: jest.fn(() => ({
      startPolling: jest.fn(),
      stopPolling: jest.fn(),
    })),
  };
});

import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import { ChainNameEnum } from '@app/AppState';
import { SwapServiceProvider } from '@app/context';
import { SwapStore, createSwapService } from '@app/swap';

describe('SwapServiceProvider', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('Tests that no swap service is built when the wallet is Offline', async () => {
    const bind = jest.spyOn(SwapStore, 'bindToWallet');
    render(
      <SwapServiceProvider
        chainName={ChainNameEnum.mainChainName}
        offline
        apiKey="test"
      >
        {null}
      </SwapServiceProvider>,
    );
    await waitFor(() => expect(bind).toHaveBeenCalledWith('wallet-1'));
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(createSwapService).not.toHaveBeenCalled();
  });

  test('Tests that the swap service is built when a mainnet wallet has a server', async () => {
    render(
      <SwapServiceProvider
        chainName={ChainNameEnum.mainChainName}
        apiKey="test"
      >
        {null}
      </SwapServiceProvider>,
    );
    await waitFor(() => expect(createSwapService).toHaveBeenCalledTimes(1));
  });
});
