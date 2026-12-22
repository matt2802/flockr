import type { Landscape } from "./landscapes";
import { foodRichnessOfMouthfuls } from "./mass";
import { CLASSIC_IN_MOUTHFULS } from "./tunables";

/**
 * The Landscape with a fixed layout: CLASSIC_IN_MOUTHFULS, with its Food richness turned from Mouthfuls
 * into Energy. Its layout doesn't move with the Random Seed, which only scatters its Boids. The
 * tunables can't turn Mouthfuls into Energy themselves, since the Mass laws that set a Mouthful are
 * worked out from them.
 */
export const CLASSIC: Landscape = {
  name: "classic",
  label: "Classic",
  layOut: () => ({
    species: CLASSIC_IN_MOUTHFULS.species,
    foodPatches: CLASSIC_IN_MOUTHFULS.foodPatches.map(({ x, y, radius, richnessMouthfuls }) => ({
      x,
      y,
      radius,
      richness: foodRichnessOfMouthfuls(richnessMouthfuls),
    })),
  }),
};
