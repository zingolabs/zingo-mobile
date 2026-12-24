import { TipAnswer, roundOf, standingOf } from '@app/services/chainTip';

const ZEC_GLOBAL = 'https://zec.global:443';
const ZEC_ROCKS = 'https://zero.zec.rocks:443';
const FASTZ = 'https://caution.fastz.cash:443';

test.each<[string, TipAnswer[], number | 'unagreed']>([
  [
    'three servers answer near each other',
    [
      { kind: 'answered', uri: ZEC_GLOBAL, height: 100 },
      { kind: 'answered', uri: ZEC_ROCKS, height: 101 },
      { kind: 'answered', uri: FASTZ, height: 99 },
    ],
    100,
  ],
  [
    'one server reports an inflated height',
    [
      { kind: 'answered', uri: ZEC_GLOBAL, height: 100 },
      { kind: 'answered', uri: ZEC_ROCKS, height: 5000 },
      { kind: 'answered', uri: FASTZ, height: 100 },
    ],
    100,
  ],
  [
    'one server stalled far below the others',
    [
      { kind: 'answered', uri: ZEC_GLOBAL, height: 40 },
      { kind: 'answered', uri: ZEC_ROCKS, height: 100 },
      { kind: 'answered', uri: FASTZ, height: 100 },
    ],
    100,
  ],
  [
    'two servers answer and one does not',
    [
      { kind: 'answered', uri: ZEC_GLOBAL, height: 100 },
      { kind: 'unanswered', uri: ZEC_ROCKS },
      { kind: 'answered', uri: FASTZ, height: 97 },
    ],
    97,
  ],
  [
    'one server answers alone',
    [
      { kind: 'answered', uri: ZEC_GLOBAL, height: 100 },
      { kind: 'unanswered', uri: ZEC_ROCKS },
      { kind: 'unanswered', uri: FASTZ },
    ],
    'unagreed',
  ],
  ['no server answers', [], 'unagreed'],
])(
  'Tests that a round agrees on the highest block two servers confirm when %s.',
  (_case, answers, expected) => {
    expect(roundOf(answers)).toEqual(
      expected === 'unagreed'
        ? { kind: 'unagreed' }
        : { kind: 'agreed', height: expected, answers },
    );
  },
);

test.each<[number, number, 'atTip' | 'behind']>([
  [75_000, 2_999_992, 'atTip'],
  [75_000, 2_999_991, 'behind'],
  [25_000, 2_999_976, 'atTip'],
  [25_000, 2_999_975, 'behind'],
])(
  'Tests that a server stands behind the tip once it trails by more than ten minutes of blocks when the spacing is %i ms and its height is %i.',
  (spacingMs, height, expected) => {
    const round = {
      kind: 'agreed' as const,
      height: 3_000_000,
      answers: [
        { kind: 'answered' as const, uri: ZEC_GLOBAL, height },
        { kind: 'unanswered' as const, uri: ZEC_ROCKS },
      ],
    };
    expect(standingOf(round, ZEC_GLOBAL, spacingMs)).toBe(expected);
    expect(standingOf(round, ZEC_ROCKS, spacingMs)).toBe('unanswered');
    expect(standingOf(round, FASTZ, spacingMs)).toBe('unanswered');
  },
);
