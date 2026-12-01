import 'react-native';
import { watchFlip } from '@app/services/faceDown';

const { AppState, DeviceEventEmitter, NativeModules } =
  jest.requireActual<typeof import('react-native')>('react-native');

beforeEach(() => {
  NativeModules.FlipDetector = {
    isAvailable: jest.fn(async () => true),
    start: jest.fn(),
    stop: jest.fn(),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  };
  jest.useFakeTimers();
});

afterEach(() => {
  delete NativeModules.FlipDetector;
  jest.useRealTimers();
});

const face = (facing: 'up' | 'down' | 'side') =>
  DeviceEventEmitter.emit('facing', { facing });

test('Tests that a flip fires when the phone turns face down and back face up within the flip window.', () => {
  const onFlip = jest.fn();
  const stop = watchFlip(onFlip);

  face('up');
  face('side');
  face('down');
  expect(onFlip).not.toHaveBeenCalled();

  jest.advanceTimersByTime(1000);
  face('side');
  face('up');
  expect(onFlip).toHaveBeenCalledTimes(1);

  stop();
});

test('Tests that no flip fires when the turn to face down is slow.', () => {
  const onFlip = jest.fn();
  const stop = watchFlip(onFlip);

  face('up');
  face('side');
  jest.advanceTimersByTime(1001);
  face('down');
  face('side');
  face('up');

  expect(onFlip).not.toHaveBeenCalled();

  stop();
});

test('Tests that no flip fires when the phone lies face down past the flip window.', () => {
  const onFlip = jest.fn();
  const stop = watchFlip(onFlip);

  face('up');
  face('side');
  face('down');
  jest.advanceTimersByTime(1001);
  face('side');
  face('up');

  expect(onFlip).not.toHaveBeenCalled();

  stop();
});

test('Tests that no flip fires when the phone tilts to its side and back.', () => {
  const onFlip = jest.fn();
  const stop = watchFlip(onFlip);

  face('up');
  face('side');
  face('up');

  expect(onFlip).not.toHaveBeenCalled();

  stop();
});

test('Tests that no flip fires when the first sample is face down.', () => {
  const onFlip = jest.fn();
  const stop = watchFlip(onFlip);

  face('down');
  face('side');
  face('up');

  expect(onFlip).not.toHaveBeenCalled();

  stop();
});

test('Tests that no flip fires when the app leaves the foreground while the phone is face down.', () => {
  const onFlip = jest.fn();
  const stop = watchFlip(onFlip);
  const [[, onAppState]] = jest
    .mocked(AppState.addEventListener)
    .mock.calls.slice(-1);

  face('up');
  face('side');
  face('down');
  onAppState('background');
  onAppState('active');
  face('side');
  face('up');

  expect(onFlip).not.toHaveBeenCalled();
  expect(NativeModules.FlipDetector.stop).toHaveBeenCalledTimes(1);
  expect(NativeModules.FlipDetector.start).toHaveBeenCalledTimes(2);

  stop();
});

test('Tests that the sensor stops and the listener leaves when the watch ends.', () => {
  const onFlip = jest.fn();
  const stop = watchFlip(onFlip);

  stop();
  face('up');
  face('side');
  face('down');
  face('side');
  face('up');

  expect(NativeModules.FlipDetector.stop).toHaveBeenCalled();
  expect(onFlip).not.toHaveBeenCalled();
});
