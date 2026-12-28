import { describe, expect, it } from "vitest";
import { livingSpecies } from "../../tests/seamHelpers";
import { createWorld, landscapeConditions, landscapeNamed } from ".";

// A seeded scenario test for Canyons. The Balance Bar runs it for ten minutes at normal speed over
// more Random Seeds (npm run balance -- --landscape canyons); this is a shorter guard, with coarse
// assertions so that retuning the balance doesn't break it while Canyons still works.

describe("Canyons", () => {
  const canyons = landscapeNamed("canyons");
  if (!canyons) throw new Error("Canyons is missing from the Landscapes");

  it.each([1, 2])(
    "keeps at least 2 Species alive among its Ridges, without intervention, at Random Seed %i",
    (randomSeed) => {
      const world = createWorld(landscapeConditions(canyons, randomSeed));

      world.advance(20_000);

      const end = world.snapshot();
      expect(livingSpecies(end), `Random Seed ${randomSeed}`).toBeGreaterThanOrEqual(2);
    },
  );
});
