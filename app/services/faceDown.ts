import { AppState, NativeEventEmitter, NativeModules } from 'react-native';

type FlipDetectorAPI = {
  isAvailable(): Promise<boolean>;
  start(): void;
  stop(): void;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
};

type FaceDownSample = {
  down: boolean;
};

const FLIP_MS = 1000;

const detector = (): FlipDetectorAPI | undefined =>
  NativeModules?.FlipDetector as FlipDetectorAPI | undefined;

export const faceDownAvailable = async (): Promise<boolean> => {
  const flip = detector();
  return flip ? flip.isAvailable() : false;
};

export function watchFlip(onFlip: () => void): () => void {
  const flip = detector();
  if (!flip) {
    return () => {};
  }

  const emitter = new NativeEventEmitter(flip);
  let downAt = -Infinity;

  const subscription = emitter.addListener(
    'faceDown',
    ({ down }: FaceDownSample) => {
      if (down) {
        downAt = Date.now();
        return;
      }
      const held = Date.now() - downAt;
      downAt = -Infinity;
      if (held <= FLIP_MS) {
        onFlip();
      }
    },
  );

  const appState = AppState.addEventListener('change', status => {
    if (status === 'active') {
      flip.start();
    } else {
      downAt = -Infinity;
      flip.stop();
    }
  });

  flip.start();

  return () => {
    subscription.remove();
    appState.remove();
    flip.stop();
  };
}
