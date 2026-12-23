import type { Landscape } from "./landscapes";
import { foodRichnessOfMouthfuls } from "./mass";
import { CLASSIC_IN_MOUTHFULS } from "./tunables";

/**
 * The Landscape with a fixed layout and line-up: CLASSIC_IN_MOUTHFULS, its Food Patches, Thicket and
 * Obstacles, with its Food richness turned from Mouthfuls into Energy. Neither layout nor line-up
 * moves with the Random Seed, which only scatters its Boids and draws their starting Spread. The tunables can't turn Mouthfuls into Energy themselves, since the
 * Mass laws that set a Mouthful are worked out from them.
 */
export const CLASSIC: Landscape = {
  name: "classic",
  label: "Classic",
  layOut: () => ({
    foodPatches: CLASSIC_IN_MOUTHFULS.foodPatches.map(({ x, y, radius, richnessMouthfuls }) => ({
      x,
      y,
      radius,
      richness: foodRichnessOfMouthfuls(richnessMouthfuls),
    })),
    thickets: CLASSIC_IN_MOUTHFULS.thickets,
    obstacles: CLASSIC_IN_MOUTHFULS.obstacles,
  }),
  // Its fixed line-up, which the Random Seed never changes: the one the tunables were tuned on.
  lineUp: () => CLASSIC_IN_MOUTHFULS.species,
};
