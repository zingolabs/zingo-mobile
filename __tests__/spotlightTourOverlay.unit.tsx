import { fitOf } from '@ui/widgets/SpotlightTourOverlay';
import { tourShapes } from '@ui/widgets/SpotlightTourShapes';

const rect = (width: number, height: number) => ({
  x: 20,
  y: 100,
  width,
  height,
});

test('Tests that the brush keeps its reference size when the target fits inside it', () => {
  expect(fitOf(tourShapes.balance, rect(150, 60), 390)).toEqual({
    cx: 95,
    cy: 130,
    sx: 1,
    sy: 1,
  });
});

test('Tests that the brush grows evenly when the target is wider than the reference', () => {
  const fit = fitOf(tourShapes.sync, rect(182, 20), 390);
  expect(fit.sx).toBeCloseTo(1.5);
  expect(fit.sy).toBe(fit.sx);
});

test('Tests that a tab’s brush shrinks to the tab when the tab is smaller than the reference', () => {
  const fit = fitOf(tourShapes.receive, rect(86, 48), 390);
  expect(fit.sx).toBeCloseTo(0.8);
  expect(fit.sy).toBe(fit.sx);
});

test('Tests that a notice’s brush takes the notice’s size plus its margins when the notice wraps', () => {
  const fit = fitOf(tourShapes.seedCard, rect(350, 134), 390);
  expect(fit.sx).toBeCloseTo(366 / 366);
  expect(fit.sy).toBeCloseTo(154 / 114);
});

test('Tests that a notice’s brush stops at the screen’s edge when the notice is as wide as the screen', () => {
  const fit = fitOf(tourShapes.transparent, rect(380, 84), 390);
  expect(fit.sx).toBeCloseTo(382 / 366);
});
