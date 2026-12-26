jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

/**
 * ZNS resolution for the Send recipient field.
 *
 * The SDK itself is the auto-mock in `__mocks__/zcashname-sdk.js` (its real
 * CommonJS build cannot load under jest), so `resolveName` is steered per
 * test through the prototype. `answerZnsFromMock` sends the app's JSON-RPC over
 * Nym to that prototype.
 */
import RPCModule from '@app/RPCModule';
import { ZNS } from 'zcashname-sdk';
import { ChainNameEnum } from '@app/AppState';
import {
  clearZnsCache,
  isSameZnsAlias,
  isZnsAlias,
  resolveZnsName,
  znsHistory,
} from '@app/uris/resolveZnsName';

import { answerZnsFromMock } from '../__mocks__/znsOverNym';

beforeEach(() =>
  answerZnsFromMock(
    (RPCModule as unknown as Record<string, jest.Mock>).nymHttpPost,
  ),
);

const UA = 'u1abcdefghijklmnopqrstuvwxyz0123456789';

describe('isZnsAlias', () => {
  it.each([
    'alice.zcash',
    'ALICE.ZCASH',
    '  bob123.zcash  ',
    'a.zcash',
    // Edge hands out names in this form, against the same registry: the
    // indexer is asked for the bare name either way.
    'alice.zec',
    'ALICE.ZEC',
    '  bob123.zec  ',
  ])('accepts %s', text => {
    expect(isZnsAlias(text)).toBe(true);
  });

  it.each([
    ['a bare name', 'alice'],
    ['a unified address', UA],
    ['an empty name', '.zcash'],
    ['an empty name under the other suffix', '.zec'],
    ['a name with symbols', 'al_ice.zcash'],
    ['a name over 62 characters', `${'a'.repeat(63)}.zcash`],
    ['nothing', ''],
    // The list of suffixes is closed on purpose: one nobody issues is a
    // mistyped address, and resolving it would hand back someone else's.
    ['a suffix nobody issues', 'alice.zzzzzzzzzzz'],
    ['a domain', 'alice.com'],
    ['both suffixes at once', 'alice.zcash.zec'],
  ])('rejects %s', (_label, text) => {
    expect(isZnsAlias(text)).toBe(false);
  });
});

describe('resolveZnsName', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    clearZnsCache();
  });

  it('answers the address a registered name points at', async () => {
    jest
      .spyOn(ZNS.prototype, 'resolveName')
      .mockResolvedValue({ address: UA } as never);

    await expect(
      resolveZnsName('alice.zcash', ChainNameEnum.mainChainName),
    ).resolves.toEqual({ ok: true, address: UA });
  });

  it('passes on the registry action of a registered name', async () => {
    jest.spyOn(ZNS.prototype, 'resolveName').mockResolvedValue({
      address: UA,
      lastAction: 'UPDATE',
      height: 3100000,
    } as never);

    await expect(
      resolveZnsName('alice.zcash', ChainNameEnum.mainChainName),
    ).resolves.toEqual({
      ok: true,
      address: UA,
      action: 'UPDATE',
    });
  });

  it('Tests that a history reads the address the indexer sends as address or as ua. The new mint sends address.', async () => {
    const events = jest.spyOn(ZNS.prototype, 'events').mockResolvedValue({
      events: [
        {
          name: 'alice',
          action: 'claim',
          address: UA,
          height: 100,
          actionIndex: 0,
        },
        { name: 'alice', action: 'UPDATE', ua: 'u1new', height: 200 },
        { name: 'bob', action: 'claim', address: 'u1bob', height: 150 },
      ],
      total: 3,
    } as never);

    await expect(
      znsHistory('alice.zec', ChainNameEnum.mainChainName),
    ).resolves.toEqual({
      kind: 'history',
      events: [
        { action: 'CLAIM', address: UA, height: 100, index: 0 },
        { action: 'UPDATE', address: 'u1new', height: 200, index: 0 },
      ],
    });
    expect(events).toHaveBeenCalledWith({
      name: 'alice',
      limit: 100,
      offset: 0,
    });
  });

  it('Tests that a history is unread when the indexer fails', async () => {
    jest
      .spyOn(ZNS.prototype, 'events')
      .mockRejectedValue(new Error('down') as never);

    await expect(
      znsHistory('alice.zec', ChainNameEnum.mainChainName),
    ).resolves.toEqual({ kind: 'unread' });
  });

  it('Tests that the action reaches the check in upper case when the indexer sends it in lower case. The new mint sends "claim" and "sale".', async () => {
    const spy = jest.spyOn(ZNS.prototype, 'resolveName');
    const actionOf = async (lastAction: unknown) => {
      clearZnsCache();
      spy.mockResolvedValue({ address: UA, lastAction } as never);
      const answer = await resolveZnsName(
        'alice.zec',
        ChainNameEnum.mainChainName,
        { fresh: true },
      );
      return answer.ok ? answer.action : 'not-found';
    };

    expect(await actionOf('claim')).toBe('CLAIM');
    expect(await actionOf('sale')).toBe('SALE');
    expect(await actionOf('rename')).toBeUndefined();
    expect(await actionOf(42)).toBeUndefined();
  });

  it('strips the suffix before asking the indexer', async () => {
    const resolveName = jest
      .spyOn(ZNS.prototype, 'resolveName')
      .mockResolvedValue({ address: UA } as never);

    await resolveZnsName('  ALICE.zcash ', ChainNameEnum.mainChainName);

    expect(resolveName).toHaveBeenCalledWith('alice');
  });

  // The suffix never reaches the indexer, so both forms are one lookup.
  it('asks for the same name whichever suffix was written', async () => {
    const resolveName = jest
      .spyOn(ZNS.prototype, 'resolveName')
      .mockResolvedValue({ address: UA } as never);

    await resolveZnsName('  ALICE.zec ', ChainNameEnum.mainChainName);

    expect(resolveName).toHaveBeenCalledWith('alice');
  });

  it('reports an unregistered name as not-found', async () => {
    jest.spyOn(ZNS.prototype, 'resolveName').mockResolvedValue(null as never);

    await expect(
      resolveZnsName('nobody.zcash', ChainNameEnum.mainChainName),
    ).resolves.toEqual({ ok: false, reason: 'not-found' });
  });

  it('reports a registration without an address as not-found', async () => {
    jest.spyOn(ZNS.prototype, 'resolveName').mockResolvedValue({} as never);

    await expect(
      resolveZnsName('alice.zcash', ChainNameEnum.mainChainName),
    ).resolves.toEqual({ ok: false, reason: 'not-found' });
  });

  it('never throws when the indexer does', async () => {
    jest
      .spyOn(ZNS.prototype, 'resolveName')
      .mockRejectedValue(new Error('ECONNREFUSED'));

    await expect(
      resolveZnsName('alice.zcash', ChainNameEnum.mainChainName),
    ).resolves.toEqual({ ok: false, reason: 'network' });
  });

  it('does not reach the indexer on regtest, which has none', async () => {
    const resolveName = jest.spyOn(ZNS.prototype, 'resolveName');

    await expect(
      resolveZnsName('alice.zcash', ChainNameEnum.regtestChainName),
    ).resolves.toEqual({ ok: false, reason: 'unsupported-chain' });
    expect(resolveName).not.toHaveBeenCalled();
  });

  it('does not reach the indexer for a name the protocol would refuse', async () => {
    const resolveName = jest.spyOn(ZNS.prototype, 'resolveName');

    await expect(
      resolveZnsName('al_ice.zcash', ChainNameEnum.mainChainName),
    ).resolves.toEqual({ ok: false, reason: 'not-found' });
    expect(resolveName).not.toHaveBeenCalled();
  });

  it('Tests that a found name is answered from the cache when it is asked again', async () => {
    const resolveName = jest
      .spyOn(ZNS.prototype, 'resolveName')
      .mockResolvedValue({ address: UA } as never);

    await resolveZnsName('alice.zec', ChainNameEnum.mainChainName);
    await resolveZnsName('ALICE.zcash', ChainNameEnum.mainChainName);

    expect(resolveName).toHaveBeenCalledTimes(1);
  });

  it('Tests that the indexer is asked again when the lookup is fresh', async () => {
    const resolveName = jest
      .spyOn(ZNS.prototype, 'resolveName')
      .mockResolvedValue({ address: UA } as never);

    await resolveZnsName('alice.zec', ChainNameEnum.mainChainName);
    await resolveZnsName('alice.zec', ChainNameEnum.mainChainName, {
      fresh: true,
    });

    expect(resolveName).toHaveBeenCalledTimes(2);
  });

  it('Tests that a network failure is asked again on the next lookup', async () => {
    const resolveName = jest
      .spyOn(ZNS.prototype, 'resolveName')
      .mockRejectedValue(new Error('ECONNREFUSED'));

    await resolveZnsName('alice.zec', ChainNameEnum.mainChainName);
    await resolveZnsName('alice.zec', ChainNameEnum.mainChainName);

    expect(resolveName).toHaveBeenCalledTimes(2);
  });
});

describe('isSameZnsAlias', () => {
  it('Tests that one name under either suffix and any case is the same registration', () => {
    expect(isSameZnsAlias('Pepe.zcash', 'pepe.zec')).toBe(true);
    expect(isSameZnsAlias('pepe.zec', 'pepa.zec')).toBe(false);
    expect(isSameZnsAlias('pepe', 'pepe')).toBe(false);
  });
});
