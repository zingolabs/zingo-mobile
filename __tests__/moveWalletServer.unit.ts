import { ChainNameEnum, SelectServerEnum } from '@app/AppState';
import { offlineServer, remoteServer } from '@app/AppState/types/ServerType';
import { moveWalletServer } from '@app/services/moveWalletServer';
import { changeServer, loadWallet } from '@app/walletBackend';

jest.mock('@app/walletBackend', () => ({
  __esModule: true,
  changeServer: jest.fn(),
  loadWallet: jest.fn(),
}));

const change = changeServer as jest.Mock;
const load = loadWallet as jest.Mock;
const silent = { ok: false, error: { message: 'no answer' } };
const ok = { ok: true, value: 'done' };

const ours = remoteServer(
  'https://zec.global:443',
  ChainNameEnum.mainChainName,
);
const other = remoteServer(
  'https://other.zec:443',
  ChainNameEnum.mainChainName,
);

const move = (over: Partial<Parameters<typeof moveWalletServer>[0]> = {}) => {
  const stopSync = jest.fn(async () => {});
  return {
    stopSync,
    result: moveWalletServer({
      walletId: 'w1',
      from: other,
      to: ours,
      mode: SelectServerEnum.auto,
      spending: false,
      stopSync,
      ...over,
    }),
  };
};

beforeEach(() => {
  change.mockReset();
  load.mockReset();
});

test('Tests that the wallet moves in place when the server answers', async () => {
  change.mockResolvedValue(ok);
  const { result, stopSync } = move();
  expect(await result).toEqual({ kind: 'moved' });
  expect(load).not.toHaveBeenCalled();
  expect(stopSync).not.toHaveBeenCalled();
});

test('Tests that Automatic reopens the wallet on the default server when it does not answer', async () => {
  change.mockResolvedValue(silent);
  load.mockResolvedValue(ok);
  const { result, stopSync } = move();
  expect(await result).toEqual({ kind: 'reopened' });
  expect(stopSync).toHaveBeenCalledTimes(1);
  expect(load).toHaveBeenCalledTimes(1);
  expect(load.mock.calls[0].slice(0, 3)).toEqual([
    'w1',
    'https://zec.global:443',
    ChainNameEnum.mainChainName,
  ]);
});

test('Tests that leaving Offline for Automatic reopens the wallet when the default server does not answer', async () => {
  change.mockResolvedValue(silent);
  load.mockResolvedValue(ok);
  const { result } = move({
    from: offlineServer(ChainNameEnum.mainChainName),
  });
  expect(await result).toEqual({ kind: 'reopened' });
});

test.each([SelectServerEnum.list, SelectServerEnum.custom])(
  'Tests that a %s server is refused when it does not answer',
  async mode => {
    change.mockResolvedValue(silent);
    const { result } = move({ to: other, from: ours, mode });
    expect(await result).toEqual({
      kind: 'error',
      message: 'no answer',
      reopened: false,
    });
    expect(load).not.toHaveBeenCalled();
  },
);

test('Tests that Automatic is refused when a transaction is on its way', async () => {
  change.mockResolvedValue(silent);
  const { result } = move({ spending: true });
  expect(await result).toEqual({
    kind: 'error',
    message: 'no answer',
    reopened: false,
  });
  expect(load).not.toHaveBeenCalled();
});

test('Tests that the wallet reopens where it was when the reopen fails', async () => {
  change.mockResolvedValue(silent);
  load
    .mockResolvedValueOnce({ ok: false, error: { message: 'bad file' } })
    .mockResolvedValueOnce(ok);
  const { result } = move();
  expect(await result).toEqual({
    kind: 'error',
    message: 'bad file',
    reopened: true,
  });
  expect(load.mock.calls[1].slice(0, 2)).toEqual([
    'w1',
    'https://other.zec:443',
  ]);
});
