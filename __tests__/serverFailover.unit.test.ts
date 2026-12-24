import { Failover, failoverOf } from '@app/services/serverFailover';
import { Round } from '@app/services/chainTip';
import { IndexerLink } from '@app/walletBackend/transforms/indexerLink';

const ZEC_GLOBAL = 'https://zec.global:443';
const ZEC_ROCKS = 'https://zero.zec.rocks:443';
const FASTZ = 'https://caution.fastz.cash:443';
const ORDER = [ZEC_GLOBAL, ZEC_ROCKS, FASTZ];
const SPACING_MS = 75_000;

test.each<[IndexerLink, Failover]>([
  ['server_offline', { kind: 'switch', uri: ZEC_ROCKS }],
  ['server_overloaded', { kind: 'hold' }],
  ['degraded', { kind: 'hold' }],
  ['no_connection', { kind: 'hold' }],
  ['slow', { kind: 'hold' }],
  ['connecting', { kind: 'hold' }],
  ['connected', { kind: 'hold' }],
  ['fast', { kind: 'hold' }],
])(
  'Tests that the wallet leaves the home server only for a server that zingolib reports offline when the link reads %s and no round ran.',
  (link, expected) => {
    expect(
      failoverOf({
        order: ORDER,
        current: ZEC_GLOBAL,
        down: [],
        link,
        recent: [],
        spacingMs: SPACING_MS,
        spending: false,
      }),
    ).toEqual(expected);
  },
);

test.each<[string, readonly string[], boolean, Failover]>([
  [ZEC_ROCKS, [ZEC_GLOBAL], false, { kind: 'switch', uri: FASTZ }],
  [FASTZ, [ZEC_GLOBAL, ZEC_ROCKS], false, { kind: 'offline' }],
  [ZEC_ROCKS, [], false, { kind: 'switch', uri: ZEC_GLOBAL }],
  [FASTZ, [ZEC_GLOBAL, ZEC_ROCKS], true, { kind: 'hold' }],
])(
  'Tests that an offline server gives way to the first server in order that is not down, and to Offline after the last one, when the current server is %s, the down servers are %j and a spend in flight is %s.',
  (current, down, spending, expected) => {
    expect(
      failoverOf({
        order: ORDER,
        current,
        down,
        link: 'server_offline',
        recent: [],
        spacingMs: SPACING_MS,
        spending,
      }),
    ).toEqual(expected);
  },
);

test('Tests that a round moves the wallet off a server that is behind the tip, picks a server at the tip over the next in order, and returns home after three rounds with home at the tip.', () => {
  const homeBehind: Round = {
    kind: 'agreed',
    height: 3_000_000,
    answers: [
      { kind: 'answered', uri: ZEC_GLOBAL, height: 2_999_991 },
      { kind: 'unanswered', uri: ZEC_ROCKS },
      { kind: 'answered', uri: FASTZ, height: 3_000_000 },
    ],
  };
  const homeNearTip: Round = {
    kind: 'agreed',
    height: 3_000_000,
    answers: [
      { kind: 'answered', uri: ZEC_GLOBAL, height: 2_999_992 },
      { kind: 'answered', uri: ZEC_ROCKS, height: 3_000_000 },
      { kind: 'answered', uri: FASTZ, height: 3_000_001 },
    ],
  };
  const input = {
    order: ORDER,
    current: ZEC_GLOBAL,
    down: [],
    link: 'connected' as const,
    spacingMs: SPACING_MS,
    spending: false,
  };

  expect(failoverOf({ ...input, recent: [homeBehind] })).toEqual({
    kind: 'switch',
    uri: FASTZ,
  });
  expect(failoverOf({ ...input, recent: [homeNearTip] })).toEqual({
    kind: 'hold',
  });
  expect(
    failoverOf({ ...input, link: 'server_offline', recent: [homeBehind] }),
  ).toEqual({ kind: 'switch', uri: FASTZ });
  expect(
    failoverOf({
      ...input,
      link: 'server_offline',
      down: [FASTZ],
      recent: [homeBehind],
    }),
  ).toEqual({ kind: 'switch', uri: ZEC_ROCKS });

  const away = { ...input, current: FASTZ };
  expect(failoverOf({ ...away, recent: [homeNearTip, homeNearTip] })).toEqual({
    kind: 'hold',
  });
  expect(
    failoverOf({ ...away, recent: [homeBehind, homeNearTip, homeNearTip] }),
  ).toEqual({ kind: 'hold' });
  expect(
    failoverOf({ ...away, recent: [homeNearTip, homeNearTip, homeNearTip] }),
  ).toEqual({ kind: 'switch', uri: ZEC_GLOBAL });
  expect(
    failoverOf({
      ...away,
      spending: true,
      recent: [homeNearTip, homeNearTip, homeNearTip],
    }),
  ).toEqual({ kind: 'hold' });
});
