import { foodRichnessOfMouthfuls } from "./mass";
import { DEFAULT_WORLD_IN_MOUTHFULS } from "./tunables";
import type { InitialConditions } from "./world";

/**
 * The World that opens with the page, everything but its Random Seed: DEFAULT_WORLD_IN_MOUTHFULS,
 * with its Food richness turned from Mouthfuls into Energy. The tunables can't do that themselves,
 * since the Mass laws that set a Mouthful are worked out from them.
 */
export const DEFAULT_WORLD: Omit<InitialConditions, "randomSeed"> = {
  ...DEFAULT_WORLD_IN_MOUTHFULS,
  foodPatches: DEFAULT_WORLD_IN_MOUTHFULS.foodPatches.map(
    ({ x, y, radius, richnessMouthfuls }) => ({
      x,
      y,
      radius,
      richness: foodRichnessOfMouthfuls(richnessMouthfuls),
    }),
  ),
};
