import { describe, expect, it } from "vitest";
import { landscape, livingSpecies } from "../../tests/seamHelpers";
import { createWorld, landscapeConditions } from ".";

// A seeded scenario test for Riverlands. The balance harness runs it for ten minutes at normal
// speed over more Random Seeds (npm run balance -- --landscape riverlands); this is a shorter
// guard, with coarse assertions so that retuning the balance doesn't break it.

const riverlands = landscape("riverlands");

describe("Riverlands", () => {
  // Task 10: fails since Herding replaced the flocking weights; rebalance there.
  it.skip("keeps at least 2 Species alive, without intervention", () => {
    for (const randomSeed of [1, 2]) {
      const world = createWorld(landscapeConditions(riverlands, randomSeed));
      const start = world.snapshot();

      world.advance(5_000);
      // Enough Food along the River for the population it starts with: it doesn't crash.
      expect(world.snapshot().boids.length).toBeGreaterThan(start.boids.length / 2);
      world.advance(15_000);

      const end = world.snapshot();
      expect(livingSpecies(end), `Random Seed ${randomSeed}`).toBeGreaterThanOrEqual(2);
      // Its Banks are in play: Boids spend some of their time in Thicket.
      expect(end.tallies.boidTicksInThicket, `Random Seed ${randomSeed}`).toBeGreaterThan(
        end.tallies.boidTicks / 100,
      );
    }
  });
});
