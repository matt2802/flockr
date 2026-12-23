// The frame rate is read over about a second at a time, so the number shown holds still long
// enough to read, and a single slow frame barely moves it.
const READING_MS = 1000;

/**
 * Counts display frames to read how many the renderer draws per second. It keeps no clock of its
 * own: each frame brings the milliseconds since the last, so it reads the same however it's run.
 */
export interface FrameRateMeter {
  /** Counts one display frame, drawn this many milliseconds after the last one. */
  countFrame(elapsedMs: number): void;
  /** Display frames per second over the latest whole second counted, or undefined before one. */
  framesPerSecond(): number | undefined;
}

export function createFrameRateMeter(): FrameRateMeter {
  let countedFrames = 0;
  let countedMs = 0;
  let latest: number | undefined;
  return {
    countFrame(elapsedMs) {
      countedFrames += 1;
      countedMs += elapsedMs;
      if (countedMs < READING_MS) return;
      latest = (countedFrames * 1000) / countedMs;
      countedFrames = 0;
      countedMs = 0;
    },
    framesPerSecond: () => latest,
  };
}
