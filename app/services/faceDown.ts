import { AppState, NativeEventEmitter, NativeModules } from 'react-native';

type FlipDetectorAPI = {
  isAvailable(): Promise<boolean>;
  start(): void;
  stop(): void;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
};

type Facing = 'up' | 'down' | 'side';

type FacingSample = {
  facing: Facing;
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
  let last: Facing = 'side';
  let leftUpAt = -Infinity;
  let turned = false;

  const subscription = emitter.addListener(
    'facing',
    ({ facing }: FacingSample) => {
      if (last === 'up') {
        leftUpAt = Date.now();
        turned = false;
      }
      last = facing;
      if (facing === 'down') {
        turned = true;
        return;
      }
      if (facing === 'up') {
        const flipped = turned && Date.now() - leftUpAt <= FLIP_MS;
        leftUpAt = -Infinity;
        turned = false;
        if (flipped) {
          onFlip();
        }
      }
    },
  );

  const appState = AppState.addEventListener('change', status => {
    if (status === 'active') {
      flip.start();
    } else {
      last = 'side';
      leftUpAt = -Infinity;
      turned = false;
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
