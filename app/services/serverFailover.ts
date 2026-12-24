import { IndexerLink } from '@app/walletBackend/transforms/indexerLink';
import { Round, standingOf } from './chainTip';

/** Agreed rounds in a row with the home server at the tip before the wallet returns to it. */
export const RETURN_ROUNDS = 3;

export type Failover =
  { kind: 'hold' } | { kind: 'switch'; uri: string } | { kind: 'offline' };

/** `order` holds the home server first, `down` the servers reported offline in a row, `recent` the rounds oldest first. */
export type FailoverInput = {
  order: readonly string[];
  current: string;
  down: readonly string[];
  link: IndexerLink;
  recent: readonly Round[];
  spacingMs: number;
  spending: boolean;
};

/** Decides whether the wallet holds its server, moves to another one, returns home, or goes Offline. */
export const failoverOf = (input: FailoverInput): Failover => {
  const { order, current, down, link, recent, spacingMs, spending } = input;
  if (spending) {
    return { kind: 'hold' };
  }
  const round = recent[recent.length - 1];
  const agreed =
    round !== undefined && round.kind === 'agreed' ? round : undefined;
  const atTip = (uri: string): boolean =>
    agreed !== undefined && standingOf(agreed, uri, spacingMs) === 'atTip';

  if (link === 'server_offline') {
    const tried = [...down, current];
    const next =
      order.find(uri => !tried.includes(uri) && atTip(uri)) ??
      order.find(uri => !tried.includes(uri));
    if (next === undefined) {
      return { kind: 'offline' };
    }
    return { kind: 'switch', uri: next };
  }

  if (
    agreed !== undefined &&
    standingOf(agreed, current, spacingMs) === 'behind'
  ) {
    const next = order.find(uri => uri !== current && atTip(uri));
    if (next === undefined) {
      return { kind: 'hold' };
    }
    return { kind: 'switch', uri: next };
  }

  const home = order[0];
  if (home === undefined || home === current) {
    return { kind: 'hold' };
  }
  const last = recent.slice(-RETURN_ROUNDS);
  const homeIsBack =
    last.length === RETURN_ROUNDS &&
    last.every(
      past =>
        past.kind === 'agreed' && standingOf(past, home, spacingMs) === 'atTip',
    );
  if (homeIsBack) {
    return { kind: 'switch', uri: home };
  }
  return { kind: 'hold' };
};
