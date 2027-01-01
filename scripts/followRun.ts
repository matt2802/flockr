// Runs a World with the story tracker reading it, as the harness's viability and long runs both do.

import type { World, WorldSnapshot } from "../src/core";
import { createStoryTracker, STORY_RULES, type StoryTracker } from "../src/story";

/**
 * Advances a new World `ticks` ticks, giving `read` its snapshot and the tracker at the start, every
 * STORY_RULES.readingTicks and at the end.
 */
export function followRun(
  world: World,
  ticks: number,
  read: (snapshot: WorldSnapshot, tracker: StoryTracker) => void,
): void {
  const tracker = createStoryTracker();
  const takeReading = (): void => {
    const snapshot = world.snapshot();
    tracker.update(snapshot);
    read(snapshot, tracker);
  };
  takeReading();
  for (let tick = 0; tick < ticks;) {
    const untilReading = Math.min(STORY_RULES.readingTicks, ticks - tick);
    world.advance(untilReading);
    tick += untilReading;
    takeReading();
  }
}
