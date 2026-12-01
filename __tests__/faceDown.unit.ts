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

test('Tests that a flip fires when the phone turns face up within the flip window.', () => {
  const onFlip = jest.fn();
  const stop = watchFlip(onFlip);

  DeviceEventEmitter.emit('faceDown', { down: true });
  expect(onFlip).not.toHaveBeenCalled();

  jest.advanceTimersByTime(1000);
  DeviceEventEmitter.emit('faceDown', { down: false });
  expect(onFlip).toHaveBeenCalledTimes(1);

  stop();
});

test('Tests that no flip fires when the phone lies face down past the flip window.', () => {
  const onFlip = jest.fn();
  const stop = watchFlip(onFlip);

  DeviceEventEmitter.emit('faceDown', { down: true });
  jest.advanceTimersByTime(1001);
  DeviceEventEmitter.emit('faceDown', { down: false });

  expect(onFlip).not.toHaveBeenCalled();

  stop();
});

test('Tests that no flip fires when the first sample is face up.', () => {
  const onFlip = jest.fn();
  const stop = watchFlip(onFlip);

  DeviceEventEmitter.emit('faceDown', { down: false });

  expect(onFlip).not.toHaveBeenCalled();

  stop();
});

test('Tests that no flip fires when the app leaves the foreground while the phone is face down.', () => {
  const onFlip = jest.fn();
  const stop = watchFlip(onFlip);
  const [[, onAppState]] = jest
    .mocked(AppState.addEventListener)
    .mock.calls.slice(-1);

  DeviceEventEmitter.emit('faceDown', { down: true });
  onAppState('background');
  onAppState('active');
  DeviceEventEmitter.emit('faceDown', { down: false });

  expect(onFlip).not.toHaveBeenCalled();
  expect(NativeModules.FlipDetector.stop).toHaveBeenCalledTimes(1);
  expect(NativeModules.FlipDetector.start).toHaveBeenCalledTimes(2);

  stop();
});

test('Tests that the sensor stops and the listener leaves when the watch ends.', () => {
  const onFlip = jest.fn();
  const stop = watchFlip(onFlip);

  stop();
  DeviceEventEmitter.emit('faceDown', { down: true });
  DeviceEventEmitter.emit('faceDown', { down: false });

  expect(NativeModules.FlipDetector.stop).toHaveBeenCalled();
  expect(onFlip).not.toHaveBeenCalled();
});
