import { useEffect, useRef, useState } from 'react';

// One coarse wall-clock tick per second, re-rendered only when the arc
// would visibly move: a per-frame Animated.timing on the JS driver cost
// a bridge write every 16 ms for minutes to move the arc by well under
// a pixel.
const TICK_MS = 1_000;
const STEP = 1 / 64;

const clamp = (fraction: number | undefined) =>
  Math.min(Math.max(fraction ?? 0, 0), 1);

/**
 * The elapsed fraction of a countdown that runs over `durationMs`, starts again
 * at `startProgress` whenever `resetKey` changes, and holds while `paused`.
 */
export default function useCountdownProgress(
  resetKey: number | string,
  durationMs: number,
  startProgress: number | undefined,
  paused: boolean | undefined,
): number {
  const [progress, setProgress] = useState(() => clamp(startProgress));
  // Refs, so a re-render's fresher phase never restarts the countdown:
  // only resetKey (and a changed duration) may.
  const startProgressRef = useRef(clamp(startProgress));
  const progressRef = useRef(clamp(startProgress));
  const keyRef = useRef(resetKey);

  useEffect(() => {
    startProgressRef.current = clamp(startProgress);
  });

  useEffect(() => {
    if (keyRef.current !== resetKey) {
      keyRef.current = resetKey;
      progressRef.current = startProgressRef.current;
    }
    const from = progressRef.current;
    const startedAt = Date.now();
    setProgress(from);
    if (paused || from >= 1 || durationMs <= 0) return;
    const tick = setInterval(() => {
      const now = Math.min(from + (Date.now() - startedAt) / durationMs, 1);
      progressRef.current = now;
      // The functional update returns the previous value for sub-step
      // movement, so React bails out of those re-renders.
      setProgress(prev => (now >= 1 || now - prev >= STEP ? now : prev));
      if (now >= 1) clearInterval(tick);
    }, TICK_MS);
    return () => clearInterval(tick);
  }, [resetKey, durationMs, paused]);

  return progress;
}
