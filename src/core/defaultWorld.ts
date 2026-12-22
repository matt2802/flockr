import { CLASSIC } from "./classic";
import { landscapeWorld } from "./landscapes";
import type { InitialConditions } from "./world";

/**
 * The World tests and `npm run balance`'s baseline run on, everything but its Random Seed: Classic,
 * whose layout is the same whatever the Random Seed.
 */
export const DEFAULT_WORLD: Omit<InitialConditions, "randomSeed"> = landscapeWorld(CLASSIC, 0);
