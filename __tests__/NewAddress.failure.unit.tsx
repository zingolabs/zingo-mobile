import 'react-native';
import React from 'react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import { AppContextLoaded, SnackbarDurationEnum } from '@app/AppState';
import RPCModule from '@app/RPCModule';
import NewAddress from '@screens/Receive/components/NewAddress';

jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

const GAP =
  'Transparent address generation failed. Latest transparent address has not received funds.';

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
});

test.each([
  ['orchard', 'createNewUnifiedAddressProcess'],
  ['transparent', 'createNewTransparentAddressProcess'],
] as const)(
  'Tests that the toast carries the backend error when a new %s address fails',
  async (kind, method) => {
    jest
      .mocked(RPCModule[method])
      .mockRejectedValue(Object.assign(new Error(GAP), { code: 'Wallet' }));
    const addLastSnackbar = jest.fn();
    const context: AppContextLoaded = {
      ...defaultAppContextLoaded,
      translate: (key: string) =>
        key === 'receive.new-error' ? 'Not created. {error}' : key,
      addLastSnackbar,
    };
    const closeSheet = jest.fn();
    render(
      <ContextAppLoadedProvider value={context}>
        <NewAddress closeSheet={closeSheet} />
      </ContextAppLoadedProvider>,
    );
    fireEvent.press(screen.getByTestId(`receive.new-kind.${kind}`));
    fireEvent.press(screen.getByTestId('receive.new-create'));
    await waitFor(() => expect(closeSheet).toHaveBeenCalled());
    expect(addLastSnackbar).toHaveBeenCalledWith(
      `Not created. ${GAP}`,
      SnackbarDurationEnum.longer,
    );
  },
);
