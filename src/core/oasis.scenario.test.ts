import { describe, expect, it } from "vitest";
import { createWorld, landscapeConditions, landscapeNamed, type WorldSnapshot } from ".";

// A seeded scenario test for Oasis. The Balance Bar runs it for ten minutes at normal speed over
// more Random Seeds (npm run balance -- --landscape oasis); this is a shorter guard, with coarse
// assertions so that retuning the balance doesn't break it while Oasis still works.

const oasis = landscapeNamed("oasis");
if (!oasis) throw new Error("Oasis is missing from the Landscapes");

/** How many Species Families have a living Boid: each traced to the Species that founded it. */
function livingFamilies({ species }: WorldSnapshot): number {
  const byId = new Map(species.map((entry) => [entry.id, entry]));
  const founderOf = (id: number): number => {
    const parent = byId.get(id)?.parentSpeciesId ?? null;
    return parent === null ? id : founderOf(parent);
  };
  return new Set(species.filter((entry) => entry.population > 0).map(({ id }) => founderOf(id)))
    .size;
}

describe("Oasis", () => {
  it("keeps at least 2 Species Families alive around its ringed bush, without intervention", () => {
    for (const randomSeed of [1, 2]) {
      const world = createWorld(landscapeConditions(oasis, randomSeed));
      const start = world.snapshot();

      world.advance(5_000);
      // Enough Food, near enough, for the population it starts with: it doesn't crash.
      expect(world.snapshot().boids.length).toBeGreaterThan(start.boids.length / 2);
      world.advance(15_000);

      const end = world.snapshot();
      expect(livingFamilies(end), `Random Seed ${randomSeed}`).toBeGreaterThanOrEqual(2);
      // Its ring is in play: Boids spend some of their time in Thicket.
      expect(end.tallies.boidTicksInThicket, `Random Seed ${randomSeed}`).toBeGreaterThan(
        end.tallies.boidTicks / 100,
      );
    }
  });
});
