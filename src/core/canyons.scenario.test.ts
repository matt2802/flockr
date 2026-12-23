import { describe, expect, it } from "vitest";
import {
  CARNIVORE_DIET_THRESHOLD,
  createWorld,
  landscapeConditions,
  landscapeNamed,
  type WorldSnapshot,
} from ".";

// A seeded scenario test for Canyons. The balance bar runs it for ten minutes at normal speed over
// more Random Seeds (npm run balance -- --landscape canyons); this is a shorter guard, with coarse
// assertions so that retuning the balance doesn't break it while Canyons still works.

/** The Boids alive whose Species' Seed sits at the carnivore end of Diet, or the herbivore end. */
function population(snapshot: WorldSnapshot, carnivores: boolean): number {
  return snapshot.species
    .filter((entry) => entry.seed.diet > CARNIVORE_DIET_THRESHOLD === carnivores)
    .reduce((total, entry) => total + entry.population, 0);
}

describe("Canyons", () => {
  const canyons = landscapeNamed("canyons");
  if (!canyons) throw new Error("Canyons is missing from the Landscapes");

  it("keeps both herbivores and carnivores alive among its ridges, without intervention", () => {
    for (const randomSeed of [1, 2]) {
      const world = createWorld(landscapeConditions(canyons, randomSeed));

      world.advance(20_000);

      const end = world.snapshot();
      expect(population(end, false), `herbivores, Random Seed ${randomSeed}`).toBeGreaterThan(0);
      expect(population(end, true), `carnivores, Random Seed ${randomSeed}`).toBeGreaterThan(0);
    }
  });
});
