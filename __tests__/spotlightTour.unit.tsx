import { restep, tourSteps, TourTargetId } from '@app/context/spotlightTour';

const mounted = (...ids: TourTargetId[]) => new Set<TourTargetId>(ids);
const tabs: TourTargetId[] = [
  'balance',
  'sync',
  'receive',
  'send',
  'swap',
  'menu',
];

test('Tests that the seed step points at the seed card when the card is in front of the stack', () => {
  expect(tourSteps('initial', mounted(...tabs, 'seedCard'), false)).toEqual([
    ...tabs,
    'seedCard',
  ]);
});

test('Tests that the seed step points at the menu tile when History shows no seed card', () => {
  expect(tourSteps('initial', mounted(...tabs), false)).toEqual([
    ...tabs,
    'seed',
  ]);
});

test('Tests that the initial tour has no seed step when the wallet is view-only', () => {
  expect(
    tourSteps('initial', mounted('balance', 'sync', 'receive', 'menu'), true),
  ).toEqual(['balance', 'sync', 'receive', 'menu']);
});

test('Tests that the initial tour skips Send and Swap when their tabs are not mounted', () => {
  expect(
    tourSteps('initial', mounted('balance', 'sync', 'receive', 'menu'), false),
  ).toEqual(['balance', 'sync', 'receive', 'menu', 'seed']);
});

test('Tests that the transparent guide has one step when its notice is in front, and none otherwise', () => {
  expect(
    tourSteps('transparent', mounted(...tabs, 'transparent'), false),
  ).toEqual(['transparent']);
  expect(tourSteps('transparent', mounted(...tabs), false)).toEqual([]);
});

test('Tests that a running tour gains the Swap step and stays on its step when the Swap tab mounts after the tour starts', () => {
  const early = mounted('balance', 'sync', 'receive', 'send', 'menu');
  const run = {
    kind: 'running' as const,
    tour: 'initial' as const,
    steps: tourSteps('initial', early, false),
    index: 2,
    spot: { kind: 'measuring' as const },
  };
  const later = restep(run, mounted(...early, 'swap'), false);
  expect(later.kind === 'running' && later.steps).toEqual([
    'balance',
    'sync',
    'receive',
    'send',
    'swap',
    'menu',
    'seed',
  ]);
  expect(later.kind === 'running' && later.steps[later.index]).toBe('receive');
});
