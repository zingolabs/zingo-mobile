jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import { AddressBookFileClass, ChainNameEnum } from '@app/AppState';
import AddressBookFileImpl from '@app/services/AddressBookFileImpl';
import {
  changedHandsSince,
  namesRecipient,
  ownCheck,
  recheckZnsContact,
} from '@app/uris/recheckZnsContact';
import { ZnsEvent, ZnsHistory } from '@app/uris/resolveZnsName';
import RPCModule from '@app/RPCModule';
import { answerZnsFromMock } from '../__mocks__/znsOverNym';

beforeEach(() =>
  answerZnsFromMock(
    (RPCModule as unknown as Record<string, jest.Mock>).nymHttpPost,
  ),
);

const MAIN = ChainNameEnum.mainChainName;

const pepe = new AddressBookFileClass(
  'Pepe',
  'u1old',
  '#e35f36',
  false,
  MAIN,
  'ZEC',
  'pepe.zec',
);
const plain = new AddressBookFileClass(
  'Ana',
  'u1ana',
  '#e35f36',
  false,
  MAIN,
  'ZEC',
);

describe('recheckZnsContact with a contact saved from another name', () => {
  const savedPepe = new AddressBookFileClass(
    'Pepe',
    'u1ana',
    '#e35f36',
    false,
    MAIN,
    'ZEC',
    'pepe.zec',
  );
  const attacker = jest.fn(async () => ({
    ok: true as const,
    address: 'u1attacker',
  }));

  beforeEach(() => attacker.mockClear());

  test('Tests that a pasted address is paid as it is when a contact saved from a name holds it. The owner of pepe.zec pointed it elsewhere.', async () => {
    await expect(
      recheckZnsContact('u1ana', '', [savedPepe], MAIN, attacker),
    ).resolves.toEqual({ kind: 'none' });
    expect(attacker).not.toHaveBeenCalled();
  });

  test('Tests that a recipient reached by another name is paid where that name pointed when a contact saved from a name holds its address.', async () => {
    const resolve = jest.fn(async (alias: string) =>
      alias === 'ana.zec'
        ? { ok: true as const, address: 'u1ana' }
        : attacker(),
    );
    await expect(
      recheckZnsContact('u1ana', 'ana.zec', [savedPepe], MAIN, resolve),
    ).resolves.toEqual({ kind: 'current', alias: 'ana.zec', address: 'u1ana' });
    expect(resolve).not.toHaveBeenCalledWith('pepe.zec');
  });
});

describe('recheckZnsContact', () => {
  test('Tests that nothing is asked when the recipient is no contact saved from a name', async () => {
    const resolve = jest.fn();
    await expect(
      recheckZnsContact('u1ana', '', [plain], MAIN, resolve),
    ).resolves.toEqual({ kind: 'none' });
    expect(resolve).not.toHaveBeenCalled();
  });

  test('Tests that the payment keeps its address when the name still points to the saved one', async () => {
    await expect(
      recheckZnsContact('u1old', 'pepe.zec', [pepe], MAIN, async () => ({
        ok: true,
        address: 'u1old',
      })),
    ).resolves.toEqual({
      kind: 'current',
      alias: 'pepe.zec',
      address: 'u1old',
    });
  });

  test('Tests that the payment moves to the new address when the owner pointed the name elsewhere', async () => {
    await expect(
      recheckZnsContact('u1old', 'pepe.zec', [pepe], MAIN, async () => ({
        ok: true,
        address: 'u1new',
      })),
    ).resolves.toEqual({
      kind: 'changed',
      alias: 'pepe.zec',
      previous: 'u1old',
      address: 'u1new',
    });
  });

  test('Tests that the contact is found by its name when the recipient was resolved under the other suffix', async () => {
    const resolve = jest.fn(async () => ({
      ok: true as const,
      address: 'u1old',
    }));
    await recheckZnsContact('u1other', 'PEPE.zcash', [pepe], MAIN, resolve);
    expect(resolve).toHaveBeenCalledWith('pepe.zec');
  });

  test('Tests that the payment stops when nobody holds the name any more', async () => {
    await expect(
      recheckZnsContact('u1old', 'pepe.zec', [pepe], MAIN, async () => ({
        ok: false,
        reason: 'not-found',
      })),
    ).resolves.toEqual({ kind: 'gone', alias: 'pepe.zec' });
  });

  test('Tests that the saved address is paid unchecked when the resolver does not answer', async () => {
    await expect(
      recheckZnsContact('u1old', 'pepe.zec', [pepe], MAIN, async () => ({
        ok: false,
        reason: 'network',
      })),
    ).resolves.toEqual({ kind: 'unchecked', alias: 'pepe.zec' });
  });

  test('Tests that the saved address is paid unchecked when the resolver takes longer than 45 s', async () => {
    jest.useFakeTimers();
    const check = recheckZnsContact(
      'u1old',
      'pepe.zec',
      [pepe],
      MAIN,
      () => new Promise(() => {}),
    );
    let settledEarly = false;
    check.then(() => {
      settledEarly = true;
    });
    jest.advanceTimersByTime(44_999);
    await Promise.resolve();
    expect(settledEarly).toBe(false);
    jest.advanceTimersByTime(1);
    await expect(check).resolves.toEqual({
      kind: 'unchecked',
      alias: 'pepe.zec',
    });
    jest.useRealTimers();
  });
});

describe('followZnsAlias', () => {
  afterEach(() => jest.restoreAllMocks());

  test('Tests that every contact saved from the name moves to the address the payment went to', async () => {
    jest
      .spyOn(AddressBookFileImpl, 'readAddressBook')
      .mockResolvedValue([pepe, plain]);
    const write = jest
      .spyOn(AddressBookFileImpl, 'writeAddressBook')
      .mockImplementation(async book => book);

    const book = await AddressBookFileImpl.followZnsAlias(
      MAIN,
      'Pepe.zcash',
      'u1new',
    );

    expect(write).toHaveBeenCalled();
    expect(book.map(contact => contact.address)).toEqual(['u1new', 'u1ana']);
  });

  test('Tests that the book is left alone when no contact follows the name', async () => {
    jest
      .spyOn(AddressBookFileImpl, 'readAddressBook')
      .mockResolvedValue([plain]);
    const write = jest.spyOn(AddressBookFileImpl, 'writeAddressBook');

    await AddressBookFileImpl.followZnsAlias(MAIN, 'pepe.zec', 'u1new');

    expect(write).not.toHaveBeenCalled();
  });
});

describe('ownCheck', () => {
  const moved = {
    kind: 'changed' as const,
    alias: 'pepe.zec',
    previous: 'u1ana',
    address: 'u1attacker',
  };

  test('Tests that a check for another name becomes none when the payment was reached by no name.', () => {
    expect(ownCheck(moved, '')).toEqual({ kind: 'none' });
  });

  test('Tests that a check for another name becomes none when the payment was reached by a different name.', () => {
    expect(ownCheck(moved, 'ana.zec')).toEqual({ kind: 'none' });
  });

  test('Tests that the check is kept when it concerns the name the payment was reached by. The suffix may differ.', () => {
    expect(ownCheck(moved, 'pepe.zcash')).toEqual(moved);
  });

  test('Tests that a name nobody holds still stops the payment when the payment was reached by no name.', () => {
    expect(ownCheck({ kind: 'gone', alias: 'pepe.zec' }, '')).toEqual({
      kind: 'gone',
      alias: 'pepe.zec',
    });
  });
});

describe('recheckZnsContact with a typed name', () => {
  test('Tests that the payment follows the name when its owner pointed it elsewhere after it was typed. No entry is saved from it.', async () => {
    await expect(
      recheckZnsContact('u1ana', 'ana.zec', [], MAIN, async () => ({
        ok: true,
        address: 'u1ana2',
      })),
    ).resolves.toEqual({
      kind: 'changed',
      alias: 'ana.zec',
      previous: 'u1ana',
      address: 'u1ana2',
      typed: true,
    });
  });

  test('Tests that the payment stops when nobody holds a typed name any more.', async () => {
    await expect(
      recheckZnsContact('u1ana', 'ana.zec', [], MAIN, async () => ({
        ok: false,
        reason: 'not-found',
      })),
    ).resolves.toEqual({ kind: 'gone', alias: 'ana.zec' });
  });
});

describe('namesRecipient', () => {
  const savedPepe = new AddressBookFileClass(
    'Pepe',
    'u1ana',
    '#e35f36',
    false,
    MAIN,
    'ZEC',
    'pepe.zec',
  );

  test('Tests that an entry saved from a name names a recipient reached by that name at another address.', () => {
    expect(namesRecipient(savedPepe, 'u1elsewhere', 'pepe.zec')).toBe(true);
  });

  test('Tests that an entry saved from a name is false when the recipient at its address was reached by another name.', () => {
    expect(namesRecipient(savedPepe, 'u1ana', 'ana.zec')).toBe(false);
  });

  test('Tests that an entry saved without a name names a recipient reached by a name at its address.', () => {
    expect(namesRecipient(plain, 'u1ana', 'ana.zec')).toBe(true);
  });

  test('Tests that any entry holding the address names a recipient reached by no name.', () => {
    expect(namesRecipient(savedPepe, 'u1ana', '')).toBe(true);
    expect(namesRecipient(plain, 'u1ana', '')).toBe(true);
  });

  describe('recheckZnsContact and how the name changed', () => {
    test('Tests that the payment stops when the name was claimed again since the saved address', async () => {
      await expect(
        recheckZnsContact('u1old', 'pepe.zec', [pepe], MAIN, async () => ({
          ok: true,
          address: 'u1new',
          action: 'CLAIM',
          height: 3100000,
        })),
      ).resolves.toEqual({ kind: 'newOwner', alias: 'pepe.zec' });
    });

    test('Tests that the payment stops when the name was bought since the saved address', async () => {
      await expect(
        recheckZnsContact('u1old', 'pepe.zec', [pepe], MAIN, async () => ({
          ok: true,
          address: 'u1new',
          action: 'BUY',
        })),
      ).resolves.toEqual({ kind: 'newOwner', alias: 'pepe.zec' });
    });

    test('Tests that the payment stops when the new mint sold the name since the saved address', async () => {
      await expect(
        recheckZnsContact('u1old', 'pepe.zec', [pepe], MAIN, async () => ({
          ok: true,
          address: 'u1new',
          action: 'SALE',
        })),
      ).resolves.toEqual({ kind: 'newOwner', alias: 'pepe.zec' });
    });

    test('Tests that a move by the owner reads as a change when the name has no history', async () => {
      await expect(
        recheckZnsContact('u1old', 'pepe.zec', [pepe], MAIN, async () => ({
          ok: true,
          address: 'u1new',
          action: 'UPDATE',
        })),
      ).resolves.toEqual({
        kind: 'changed',
        alias: 'pepe.zec',
        previous: 'u1old',
        address: 'u1new',
      });
    });

    test('Tests that a move back to the saved address is reported against the address shown', async () => {
      await expect(
        recheckZnsContact('u1shown', 'pepe.zec', [pepe], MAIN, async () => ({
          ok: true,
          address: 'u1old',
          action: 'UPDATE',
        })),
      ).resolves.toEqual({
        kind: 'changed',
        alias: 'pepe.zec',
        previous: 'u1shown',
        address: 'u1old',
      });
    });
  });
});

describe('recheckZnsContact and the history of a name that moved', () => {
  const event = (
    action: ZnsEvent['action'],
    address: string,
    height: number,
    index = 0,
  ): ZnsEvent => ({ action, address, height, index });
  const update = async () => ({
    ok: true as const,
    address: 'u1new',
    action: 'UPDATE' as const,
  });
  const check = (events: ZnsEvent[]) =>
    recheckZnsContact('u1old', 'pepe.zec', [pepe], MAIN, update, async () => ({
      kind: 'history',
      events,
    }));

  test('Tests that the payment stops when the name was registered again and then updated. The last action reads UPDATE.', async () => {
    await expect(
      check([
        event('CLAIM', 'u1old', 100),
        event('RELEASE', 'u1old', 200),
        event('CLAIM', 'u1mid', 300),
        event('UPDATE', 'u1new', 400),
      ]),
    ).resolves.toEqual({ kind: 'newOwner', alias: 'pepe.zec' });
  });

  test('Tests that the payment stops when the name was sold and then updated', async () => {
    await expect(
      check([
        event('CLAIM', 'u1old', 100),
        event('SALE', 'u1mid', 200),
        event('UPDATE', 'u1new', 300),
      ]),
    ).resolves.toEqual({ kind: 'newOwner', alias: 'pepe.zec' });
  });

  test('Tests that the payment follows a name its owner only updated since the saved address', async () => {
    await expect(
      check([
        event('CLAIM', 'u1first', 50),
        event('UPDATE', 'u1old', 100),
        event('UPDATE', 'u1new', 200),
      ]),
    ).resolves.toMatchObject({ kind: 'changed', address: 'u1new' });
  });

  test('Tests that the history is read only when the name moved', async () => {
    const history = jest.fn();
    await recheckZnsContact(
      'u1old',
      'pepe.zec',
      [pepe],
      MAIN,
      async () => ({ ok: true, address: 'u1old', action: 'UPDATE' }),
      history,
    );
    expect(history).not.toHaveBeenCalled();
  });
});

describe('changedHandsSince', () => {
  const event = (
    action: ZnsEvent['action'],
    address: string,
    height: number,
    index = 0,
  ): ZnsEvent => ({ action, address, height, index });
  const of = (events: ZnsEvent[]): ZnsHistory => ({ kind: 'history', events });

  test('Tests that the history is read in chain order when it arrives newest first', () => {
    expect(
      changedHandsSince(
        of([event('UPDATE', 'u1new', 300), event('CLAIM', 'u1old', 100)]),
        'u1old',
      ),
    ).toBe('sameOwner');
    expect(
      changedHandsSince(
        of([event('CLAIM', 'u1new', 300), event('CLAIM', 'u1old', 100)]),
        'u1old',
      ),
    ).toBe('newOwner');
  });

  test('Tests that two entries of one block are read in their order in the block', () => {
    expect(
      changedHandsSince(
        of([event('CLAIM', 'u1new', 100, 1), event('UPDATE', 'u1old', 100, 0)]),
        'u1old',
      ),
    ).toBe('newOwner');
  });

  test('Tests that a release of the saved address counts as a new owner', () => {
    expect(
      changedHandsSince(
        of([event('CLAIM', 'u1old', 100), event('RELEASE', 'u1old', 200)]),
        'u1old',
      ),
    ).toBe('newOwner');
  });

  test('Tests that the answer is unknown when the history never held the saved address or was unread', () => {
    expect(changedHandsSince(of([event('CLAIM', 'u1new', 100)]), 'u1old')).toBe(
      'unknown',
    );
    expect(changedHandsSince({ kind: 'unread' }, 'u1old')).toBe('unknown');
  });
});
