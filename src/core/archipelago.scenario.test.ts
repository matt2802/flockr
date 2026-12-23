import { describe, expect, it } from "vitest";
import { createWorld, landscapeConditions, landscapeNamed, type WorldSnapshot } from ".";

// A seeded scenario test for Archipelago. The balance harness runs it for ten minutes at normal
// speed over more Random Seeds (npm run balance -- --landscape archipelago); this is a shorter
// guard, with coarse assertions so that retuning the balance doesn't break it.

const archipelago = landscapeNamed("archipelago");
if (!archipelago) throw new Error("Archipelago is missing from the Landscapes");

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

describe("Archipelago", () => {
  it("keeps at least 2 Species Families alive, without intervention", () => {
    for (const randomSeed of [1, 2]) {
      const world = createWorld(landscapeConditions(archipelago, randomSeed));
      const start = world.snapshot();

      world.advance(5_000);
      // Enough Food, near enough, for the population it starts with: it doesn't crash.
      expect(world.snapshot().boids.length).toBeGreaterThan(start.boids.length / 2);
      world.advance(15_000);

      expect(livingFamilies(world.snapshot()), `Random Seed ${randomSeed}`).toBeGreaterThanOrEqual(
        2,
      );
    }
  });
});
