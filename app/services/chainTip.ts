/** Lag behind the tip of a round, as block time, past which a server is behind. */
export const BEHIND_MS = 10 * 60_000;

export const ROUND_MS = 5 * 60_000;

/** The least time between two rounds. */
export const ROUND_REST_MS = 60_000;

export type TipAnswer =
  | { kind: 'answered'; uri: string; height: number }
  | { kind: 'unanswered'; uri: string };

/** One request to every Recommended server, agreed when two of them answered. */
export type Round =
  | { kind: 'agreed'; height: number; answers: readonly TipAnswer[] }
  | { kind: 'unagreed' };

/** Agrees on the second-highest height, the highest one that two servers confirm. */
export const roundOf = (answers: readonly TipAnswer[]): Round => {
  const heights = answers
    .flatMap(answer => (answer.kind === 'answered' ? [answer.height] : []))
    .sort((a, b) => b - a);
  const height = heights[1];
  if (height === undefined) {
    return { kind: 'unagreed' };
  }
  return { kind: 'agreed', height, answers };
};

/** Whether `height` is more than `BEHIND_MS` of blocks under `tip`. */
export const trails = (
  height: number,
  tip: number,
  spacingMs: number,
): boolean => height < tip - Math.ceil(BEHIND_MS / spacingMs);

export type Standing = 'atTip' | 'behind' | 'unanswered';

/** Where `uri` stood in an agreed round. */
export const standingOf = (
  round: Extract<Round, { kind: 'agreed' }>,
  uri: string,
  spacingMs: number,
): Standing => {
  const answer = round.answers.find(given => given.uri === uri);
  if (answer === undefined || answer.kind === 'unanswered') {
    return 'unanswered';
  }
  return trails(answer.height, round.height, spacingMs) ? 'behind' : 'atTip';
};
