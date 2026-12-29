import { describe, expect, it } from "vitest";
import { livingSpecies, oncePerRandomSeed } from "../../tests/seamHelpers";
import { createWorld, landscapeConditions, landscapeNamed } from ".";

// A seeded scenario test for Canyons. The Balance Bar runs it for ten minutes at normal speed over
// more Random Seeds (npm run balance -- --landscape canyons); this is a shorter guard, with coarse
// assertions so that retuning the balance doesn't break it while Canyons still works.
//
// Its Species assertion is the Balance Bar's: at least 2 Species alive in at least 4 of the 5
// Random Seeds. One seed's ending is chaotic, and the core is not bit-identical from one machine to
// another (#105), so a bar on one seed passes on one machine and fails on another: Random Seed 1
// ends with 2 Species or more on a Mac, arm64 or x64, and with 1 on CI's x64.

const RANDOM_SEEDS = [1, 2, 3, 4, 5];
const SEEDS_KEEPING_SPECIES = 4;

describe("Canyons", () => {
  const canyons = landscapeNamed("canyons");
  if (!canyons) throw new Error("Canyons is missing from the Landscapes");

  const ending = oncePerRandomSeed((randomSeed) => {
    const world = createWorld(landscapeConditions(canyons, randomSeed));
    world.advance(20_000);
    return world.snapshot();
  });

  // One World a test, so that no test runs past the timeout on CI.
  it.each(RANDOM_SEEDS)(
    "keeps a Species alive among its Ridges, without intervention, at Random Seed %i",
    (randomSeed) => {
      expect(livingSpecies(ending(randomSeed))).toBeGreaterThan(0);
    },
  );

  it(
    `keeps at least 2 Species alive among its Ridges, without intervention, in at least ${SEEDS_KEEPING_SPECIES} of ${RANDOM_SEEDS.length} Random Seeds`,
    () => {
      const keeping = RANDOM_SEEDS.filter((randomSeed) => livingSpecies(ending(randomSeed)) >= 2);

      expect(
        keeping.length,
        `kept 2 Species in Random Seeds ${keeping.join(", ")}`,
      ).toBeGreaterThanOrEqual(SEEDS_KEEPING_SPECIES);
    },
    // Run alone, it runs every World itself.
    RANDOM_SEEDS.length * 120_000,
  );
});
