jest.mock('@ui/widgets/priceFetcherStore', () => ({
  __esModule: true,
  PRICE_REFRESH_MAX_MS: 75_000,
  PRICE_STALE_MS: 75_000 + 30_000,
  priceFetcherStore: {
    setDeps: jest.fn(),
    attach: jest.fn(() => () => {}),
    subscribe: jest.fn(() => () => {}),
    snapshot: jest.fn(() => ({
      loading: false,
      nextFetchAt: 0,
      nextFetchDelayMs: 0,
      surfaceActive: false,
    })),
    foregroundReturned: jest.fn(),
    fetch: jest.fn(),
  },
  usePriceFetcherStore: jest.fn(() => ({
    loading: false,
    nextFetchAt: 0,
    nextFetchDelayMs: 0,
    surfaceActive: false,
  })),
  usePriceHealth: jest.fn(() => 'live'),
}));

const mockRecheck = jest.fn();
jest.mock('@app/uris/recheckZnsContact', () => ({
  ...jest.requireActual('@app/uris/recheckZnsContact'),
  recheckZnsContact: (...args: unknown[]) => mockRecheck(...args),
}));

jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

jest.mock('@app/uris', () => ({
  ...jest.requireActual('@app/uris'),
  fetchServerList: jest.fn(),
  parseZcashURI: async (uri: string) => ({
    kind: 'target',
    target: { address: uri.replace(/^zcash:/, '') },
  }),
}));

jest.mock('@app/services/selectingServer', () => ({
  __esModule: true,
  default: jest.fn(),
}));

// The sending screen is still on top when the send settles.
jest.mock('@app/navigation/navigate', () => ({
  ...jest.requireActual('@app/navigation/navigate'),
  isOnTop: () => true,
}));

/**
 * The Confirm screen holds the confirm handler of the render that opened it.
 * These tests change the app state after that render and then confirm.
 */

import AddressBookFileImpl from '@app/services/AddressBookFileImpl';
import 'react-native';
import React from 'react';

import {
  act,
  fireEvent,
  render,
  waitFor,
  screen,
} from '@testing-library/react-native';
import { deliver } from '@app/navigation/results';
import { useNavigation } from '@react-navigation/native';
import Send from '@screens/Send';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import {
  AddressBookFileClass,
  Route,
  SendPageStateClass,
  ToAddrClass,
} from '@app/AppState';
import type { TranslateType } from '@app/AppState';
import { HomeTabScreenProps } from '@app/types';
import Utils from '@app/utils';
import RPCModule from '@app/RPCModule';
import {
  SendPermitInputs,
  sendPermit,
} from '@app/walletBackend/transforms/sendPermit';
import { mockAddresses } from '../__mocks__/dataMocks/mockAddresses';
import { mockInfo } from '../__mocks__/dataMocks/mockInfo';
import mockNavigation from '../__mocks__/dataMocks/mockNavigation';
import { mockOnline } from '../__mocks__/dataMocks/mockOnline';
import { mockTotalBalance } from '../__mocks__/dataMocks/mockTotalBalance';
import { mockValueTransfers } from '../__mocks__/dataMocks/mockValueTransfers';

/** Send mounts its sheet once its container is measured; jest never lays out. */
const layoutSend = () => {
  const container = screen.queryByTestId('send.container');
  if (container) {
    fireEvent(container, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } },
    });
  }
};

const FEE_ZATOSHIS = 10_000;
const SPENDABLE_ZATOSHIS = 100_000_000;
const previewMock = RPCModule.previewSendProcess as jest.Mock;
const spendableMock = RPCModule.getSpendableBalanceWithAddressInfo as jest.Mock;
const navigate = mockNavigation.navigate as jest.Mock;

const sendPageState = new SendPageStateClass(new ToAddrClass(0));
sendPageState.toaddr.to = 'UA-12345678901234567890';
sendPageState.toaddr.amount = '0.1';
sendPageState.toaddr.znsAlias = 'pepe.zec';

const pasted = new SendPageStateClass(new ToAddrClass(0));
pasted.toaddr.to = 'UA-12345678901234567890';
pasted.toaddr.amount = '0.1';

function makeDrawerProps(): HomeTabScreenProps<'Send'> {
  return {
    navigation: mockNavigation,
    route: {
      key: 'Key-1',
      name: Route.Send,
      params: undefined,
    },
  };
}

const translate = (key: string): TranslateType => key;

const online = mockOnline;

// The state that LoadedApp holds. `sendPermitNow` reads it at call time.
let appState = online;

const setAddressBook = jest.fn();

const sendUi = (
  inputs: SendPermitInputs,
  sendTransaction: jest.Mock,
  addLastSnackbar: jest.Mock,
  page: SendPageStateClass = sendPageState,
  book: AddressBookFileClass[] = [],
) => {
  appState = inputs;
  const state = { ...defaultAppContextLoaded };
  state.valueTransfers = mockValueTransfers;
  state.addresses = mockAddresses;
  state.translate = translate;
  state.info = mockInfo;
  state.totalBalance = mockTotalBalance;
  state.sendPageState = page;
  state.addressBook = book;
  state.addLastSnackbar = addLastSnackbar;
  state.server = inputs.server;
  state.netInfo = inputs.netInfo;
  state.mixnetView = inputs.mixnetView;
  state.sendPermitNow = () => sendPermit(appState);
  state.sendTransaction = sendTransaction;
  state.setAddressBook = setAddressBook;
  return (
    <ContextAppLoadedProvider value={state}>
      <Send {...makeDrawerProps()} />
    </ContextAppLoadedProvider>
  );
};

// Presses Send on a valid form and returns what the Confirm screen's button
// does: deliver the confirmation to the form beneath it. The button enables
// only once the address check, the fee proposal and the spendable balance
// settle, which on a cold CI runner can take longer than waitFor's default
// second.
const openConfirmScreen = async (view: ReturnType<typeof render>) => {
  const sendButton = await waitFor(() => view.getByTestId('send.button'), {
    timeout: 5000,
  });
  fireEvent.press(sendButton);
  await waitFor(() => {
    const call = navigate.mock.calls.find(([route]) => route === Route.Confirm);
    expect(call).toBeDefined();
  });
  return async () => {
    await act(async () => {
      deliver('send.confirm', '');
    });
  };
};

beforeEach(() => {
  jest.clearAllMocks();
  (useNavigation as jest.Mock).mockReturnValue(mockNavigation);
  jest
    .spyOn(Utils, 'isValidAddress')
    .mockResolvedValue({ isValid: true, shieldedOnlyUA: '', reach: 'payable' });
  previewMock.mockResolvedValue(JSON.stringify({ fee: FEE_ZATOSHIS }));
  spendableMock.mockResolvedValue(
    JSON.stringify({ spendable_balance: SPENDABLE_ZATOSHIS }),
  );
});

afterEach(() => {
  jest.restoreAllMocks();
});

const sent = { kind: 'sent', receipt: 'txid' };

describe('Send ZNS name check', () => {
  test('Tests that the review does not open when nobody holds the name of the contact any more', async () => {
    mockRecheck.mockResolvedValue({ kind: 'gone', alias: 'pepe.zec' });
    const addLastSnackbar = jest.fn();
    const view = render(sendUi(online, jest.fn(), addLastSnackbar));
    layoutSend();
    const sendButton = await waitFor(() => view.getByTestId('send.button'), {
      timeout: 5000,
    });
    await act(async () => {
      fireEvent.press(sendButton);
    });
    await waitFor(() =>
      expect(addLastSnackbar).toHaveBeenCalledWith(
        'send.zns-gone',
        expect.anything(),
      ),
    );
    expect(
      navigate.mock.calls.find(([route]) => route === Route.Confirm),
    ).toBeUndefined();
  });

  test('Tests that the payment goes to the new address and the contact follows it when the owner moved the name', async () => {
    const check = {
      kind: 'changed',
      alias: 'pepe.zec',
      previous: sendPageState.toaddr.to,
      address: 'u1new',
    };
    mockRecheck.mockResolvedValue(check);
    const followed = [{ label: 'Pepe' }];
    const follow = jest
      .spyOn(AddressBookFileImpl, 'followZnsAlias')
      .mockResolvedValue(followed as never);
    const sendTransaction = jest.fn().mockResolvedValue(sent);
    const view = render(sendUi(online, sendTransaction, jest.fn()));
    layoutSend();
    const confirm = await openConfirmScreen(view);
    const [, params] = navigate.mock.calls.find(
      ([route]) => route === Route.Confirm,
    );
    expect(params.znsCheck).toEqual(check);
    expect(params.sendPageState.toaddr.to).toBe('u1new');
    await confirm();
    await waitFor(() =>
      expect(follow).toHaveBeenCalledWith(
        online.server.chainName,
        'pepe.zec',
        'u1new',
      ),
    );
    expect(setAddressBook).toHaveBeenCalledWith(followed);
  });

  test('Tests that a pasted address is paid as it is when the check names a contact saved from another name.', async () => {
    mockRecheck.mockResolvedValue({
      kind: 'changed',
      alias: 'pepe.zec',
      previous: pasted.toaddr.to,
      address: 'u1attacker',
    });
    const view = render(sendUi(online, jest.fn(), jest.fn(), pasted));
    layoutSend();
    await openConfirmScreen(view);
    const [, params] = navigate.mock.calls.find(
      ([route]) => route === Route.Confirm,
    );
    expect(params.sendPageState.toaddr.to).toBe(pasted.toaddr.to);
    expect(params.sendPageState.toaddr.znsAlias).toBe('');
    expect(params.znsCheck).toEqual({ kind: 'none' });
  });

  test('Tests that the name of a contact the user sends to is checked when the Send screen opens with it.', async () => {
    mockRecheck.mockResolvedValue({ kind: 'none' });
    const view = render(sendUi(online, jest.fn(), jest.fn()));
    layoutSend();
    await openConfirmScreen(view);
    expect(mockRecheck).toHaveBeenCalledWith(
      sendPageState.toaddr.to,
      'pepe.zec',
      expect.anything(),
      online.server.chainName,
    );
  });

  const checkedName = () => mockRecheck.mock.calls.at(-1)?.[1];

  test('Tests that the name of an entry picked from the book is checked when Send asked the book for it.', async () => {
    mockRecheck.mockResolvedValue({ kind: 'none' });
    const view = render(sendUi(online, jest.fn(), jest.fn(), pasted));
    layoutSend();
    await act(async () => {
      deliver('send.contact-name', 'pepe.zec');
      deliver('send.contact', pasted.toaddr.to);
    });
    await openConfirmScreen(view);
    expect(checkedName()).toBe('pepe.zec');
  });

  test('Tests that a typed address is paid as it is when it is the address a name gave before.', async () => {
    mockRecheck.mockResolvedValue({ kind: 'none' });
    const view = render(sendUi(online, jest.fn(), jest.fn()));
    layoutSend();
    const field = () => {
      const [input] = view
        .getAllByTestId('send.addressplaceholder')
        .filter(element => !!element.props.onChangeText);
      return input;
    };
    await act(async () => {
      fireEvent.changeText(field(), 'p');
    });
    await act(async () => {
      fireEvent.changeText(field(), sendPageState.toaddr.to);
    });
    await openConfirmScreen(view);
    expect(checkedName()).toBe('');
  });

  test('Tests that a scanned address is paid as it is when it is the address a name gave before.', async () => {
    mockRecheck.mockResolvedValue({ kind: 'none' });
    const view = render(sendUi(online, jest.fn(), jest.fn()));
    layoutSend();
    await act(async () => {
      deliver('send.address', sendPageState.toaddr.to);
    });
    await openConfirmScreen(view);
    expect(checkedName()).toBe('');
  });

  const pepeAtUa = new AddressBookFileClass(
    'Pepe',
    sendPageState.toaddr.to,
    '#e35f36',
    false,
    online.server.chainName,
    'ZEC',
    'pepe.zec',
  );

  test('Tests that an address arriving again from elsewhere drops a name picked since then.', async () => {
    mockRecheck.mockResolvedValue({ kind: 'none' });
    const view = render(
      sendUi(online, jest.fn(), jest.fn(), pasted, [pepeAtUa]),
    );
    layoutSend();
    await act(async () => {
      deliver('send.contact-name', 'pepe.zec');
      deliver('send.contact', pasted.toaddr.to);
    });
    const again = new SendPageStateClass(new ToAddrClass(0));
    again.toaddr.to = pasted.toaddr.to;
    again.toaddr.amount = pasted.toaddr.amount;
    view.rerender(sendUi(online, jest.fn(), jest.fn(), again, [pepeAtUa]));
    await openConfirmScreen(view);
    expect(checkedName()).toBe('');
  });

  const pressSend = async (view: ReturnType<typeof render>) => {
    const sendButton = await waitFor(() => view.getByTestId('send.button'), {
      timeout: 5000,
    });
    await act(async () => {
      fireEvent.press(sendButton);
    });
  };

  test('Tests that the review does not open when the name was claimed again by someone else', async () => {
    mockRecheck.mockResolvedValue({ kind: 'newOwner', alias: 'pepe.zec' });
    const addLastSnackbar = jest.fn();
    const view = render(sendUi(online, jest.fn(), addLastSnackbar));
    layoutSend();
    await pressSend(view);
    await waitFor(() =>
      expect(addLastSnackbar).toHaveBeenCalledWith(
        'send.zns-new-owner',
        expect.anything(),
      ),
    );
    expect(
      navigate.mock.calls.find(([route]) => route === Route.Confirm),
    ).toBeUndefined();
  });

  test('Tests that the review opens on the new address when the name moved to a transparent address. The review shows the public payment warning.', async () => {
    mockRecheck.mockResolvedValue({
      kind: 'changed',
      alias: 'pepe.zec',
      previous: sendPageState.toaddr.to,
      address: 't1new',
    });
    const view = render(sendUi(online, jest.fn(), jest.fn()));
    layoutSend();
    await pressSend(view);
    await waitFor(() => {
      const call = navigate.mock.calls.find(
        ([route]) => route === Route.Confirm,
      );
      expect(call?.[1].sendPageState.toaddr.to).toBe('t1new');
    });
  });

  test('Tests that the review does not open when the name moved to an address of another network', async () => {
    mockRecheck.mockResolvedValue({
      kind: 'changed',
      alias: 'pepe.zec',
      previous: sendPageState.toaddr.to,
      address: 'utest1new',
    });
    jest
      .spyOn(Utils, 'isValidAddress')
      .mockImplementation(async (address: string) => ({
        isValid: !address.startsWith('utest'),
        shieldedOnlyUA: '',
        reach: 'payable',
      }));
    const addLastSnackbar = jest.fn();
    const view = render(sendUi(online, jest.fn(), addLastSnackbar));
    layoutSend();
    await pressSend(view);
    await waitFor(() =>
      expect(addLastSnackbar).toHaveBeenCalledWith(
        'send.zns-bad-address',
        expect.anything(),
      ),
    );
    expect(
      navigate.mock.calls.find(([route]) => route === Route.Confirm),
    ).toBeUndefined();
  });

  test('Tests that the review does not open when the recipient changes during the lookup', async () => {
    let answer: (check: { kind: 'none' }) => void = () => undefined;
    mockRecheck.mockImplementationOnce(
      () =>
        new Promise(done => {
          answer = done;
        }),
    );
    const addLastSnackbar = jest.fn();
    const view = render(sendUi(online, jest.fn(), addLastSnackbar));
    layoutSend();
    await pressSend(view);
    await act(async () => {
      fireEvent.press(view.getByTestId('send.address.clear'));
    });
    await act(async () => {
      answer({ kind: 'none' });
    });
    expect(mockRecheck).toHaveBeenCalledTimes(1);
    expect(
      navigate.mock.calls.find(([route]) => route === Route.Confirm),
    ).toBeUndefined();
    expect(addLastSnackbar).toHaveBeenCalledWith(
      'send.zns-recipient-edited',
      expect.anything(),
    );
  });
});
