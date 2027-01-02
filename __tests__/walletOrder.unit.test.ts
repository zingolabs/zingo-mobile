import { movedIds, orderPatches, placedIds } from '@app/services/walletOrder';
import type { WalletEntry } from '@app/walletBackend';

const wallet = (id: string, order: number): WalletEntry => ({
  id,
  hasFile: true,
  meta: { v: 1, id, order, createdAt: 0, name: id },
});

const list = [wallet('a', 1), wallet('b', 3), wallet('c', 4)];

describe('walletOrder', () => {
  test('Tests that a wallet trades places with its neighbour when it moves up or down.', () => {
    expect(movedIds(list, 'b', 'up')).toEqual({
      kind: 'ids',
      ids: ['b', 'a', 'c'],
    });
    expect(movedIds(list, 'b', 'down')).toEqual({
      kind: 'ids',
      ids: ['a', 'c', 'b'],
    });
  });

  test('Tests that nothing changes when the wallet is already at the end it moves to.', () => {
    expect(movedIds(list, 'a', 'up')).toEqual({ kind: 'none' });
    expect(movedIds(list, 'c', 'down')).toEqual({ kind: 'none' });
    expect(placedIds(list, 'a', 0)).toEqual({ kind: 'none' });
  });

  test('Tests that a dropped wallet lands at the place it was dropped when it is dragged.', () => {
    expect(placedIds(list, 'c', 0)).toEqual({
      kind: 'ids',
      ids: ['c', 'a', 'b'],
    });
  });

  test('Tests that the wallets reuse the network values and only the moved ones are written when the order changes.', () => {
    expect(orderPatches(list, ['b', 'a', 'c'])).toEqual([
      { id: 'b', order: 1 },
      { id: 'a', order: 3 },
    ]);
  });

  test('Tests that equal values are spread apart when the wallets never had an order of their own.', () => {
    const flat = [wallet('a', 0), wallet('b', 0), wallet('c', 0)];
    expect(orderPatches(flat, ['c', 'a', 'b'])).toEqual([
      { id: 'a', order: 1 },
      { id: 'b', order: 2 },
    ]);
  });
});
