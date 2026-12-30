import type { WalletEntry } from '@app/walletBackend';

/** Up or down one place among the wallets of the same network. */
export type WalletMove = 'up' | 'down';

/** A network's wallet ids in their new order, or nothing to change. */
export type OrderChange = { kind: 'none' } | { kind: 'ids'; ids: string[] };

/** The wallet written with the order it takes. */
export type OrderPatch = { id: string; order: number };

/** The network's wallet ids with one moved a place up or down. */
export function movedIds(
  list: WalletEntry[],
  id: string,
  move: WalletMove,
): OrderChange {
  const from = list.findIndex(w => w.id === id);
  return from < 0
    ? { kind: 'none' }
    : placedIds(list, id, from + (move === 'up' ? -1 : 1));
}

/** The network's wallet ids with one dropped at another place. */
export function placedIds(
  list: WalletEntry[],
  id: string,
  to: number,
): OrderChange {
  const ids = list.map(w => w.id);
  const from = ids.indexOf(id);
  if (from < 0 || to < 0 || to >= ids.length || to === from) {
    return { kind: 'none' };
  }
  ids.splice(from, 1);
  ids.splice(to, 0, id);
  return { kind: 'ids', ids };
}

/**
 * The orders the network's wallets take, from the values they already hold
 * so the other networks keep theirs. Equal values are spread apart first,
 * since the list sorts by them.
 */
export function orderPatches(list: WalletEntry[], ids: string[]): OrderPatch[] {
  const values = list
    .map(w => w.meta.order)
    .sort((a, b) => a - b)
    .reduce<number[]>(
      (acc, v) => [
        ...acc,
        acc.length > 0 ? Math.max(v, acc[acc.length - 1] + 1) : v,
      ],
      [],
    );
  return ids.flatMap((id, i) => {
    const wallet = list.find(w => w.id === id);
    return wallet && wallet.meta.order !== values[i]
      ? [{ id, order: values[i] }]
      : [];
  });
}
