import { describe, expect, it } from "vitest";
import { createWorld, massLawsOf, PLAIN_HERBIVORE_SEED, ratingOf } from ".";

describe("The Genome query", () => {
  it("gives what Mass sets for a Genome just as a Boid grown from it has it in a World", () => {
    const genome = {
      sprintRating: ratingOf("sprintRating", 3),
      size: 6,
      toughnessRating: ratingOf("toughnessRating", 0.5),
    };
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 400,
      boids: [{ x: 200, y: 200, headingRadians: 0, genome }],
    });
    const snapshot = world.snapshot();
    const boid = snapshot.boids[0];
    const averages = snapshot.species[0]?.averages;
    const laws = massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...genome });

    // A Boid is born whole, and its lone Species' averages are its own.
    expect(boid?.health).toBe(laws.maxHealth);
    expect(averages?.mass).toBe(laws.mass);
    expect(averages?.energyCapacity).toBe(laws.energyCapacity);
  });
});
