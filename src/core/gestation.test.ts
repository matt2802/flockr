import { describe, expect, it } from "vitest";
import {
  createWorld,
  FOOD_RICHNESS_BOUNDS,
  GESTATION_MASS_EXPONENT,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  type BoidPlacement,
  type Genome,
} from ".";

const EAST = 0;

// A roomy walled World, so a Boid in its middle meets no Wall for a while.
const roomy = { randomSeed: 1, width: 1000, height: 1000 } as const;
// A Boid of Mass 1: the default Seed's size with no Toughness.
const MASS_1: Genome = { ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 };
const { gestationTicks, reproductionEnergy, energyCapacity } = massLawsOf(MASS_1);

/** A Mass-1 Boid in the middle of the World with `energy`. */
function boidWith(energy: number): BoidPlacement {
  return { x: 500, y: 500, headingRadians: EAST, genome: MASS_1, energy };
}

/** A World of one Mass-1 Boid with `energy`, no Food and no Mutation, so every Child is its Mass. */
function lineFrom(energy: number) {
  return createWorld({ ...roomy, environment: { mutationRate: 0 }, boids: [boidWith(energy)] });
}

describe("Gestation", () => {
  it("spaces each Boid's Reproductions by its gestation time, a Child's and a Child of a Child's too", () => {
    // Enough Energy for three doublings, with the Upkeep of two gestation times spent between them.
    const world = lineFrom(20 * reproductionEnergy);
    const k = Math.ceil(gestationTicks);
    const populationAt = (tick: number): number => {
      world.advance(tick - world.snapshot().tick);
      return world.snapshot().boids.length;
    };

    expect(populationAt(1)).toBe(2);
    expect(populationAt(k)).toBe(2);
    expect(populationAt(k + 1)).toBe(4);
    expect(populationAt(2 * k)).toBe(4);
    expect(populationAt(2 * k + 1)).toBe(8);
  });

  it("starts a placed Boid with no gestation left, and a Child with its own", () => {
    const world = lineFrom(20 * reproductionEnergy);

    world.advance(1);

    const boids = world.snapshot().boids;
    const parent = boids.find((boid) => boid.lineageDepth === 0);
    const child = boids.find((boid) => boid.lineageDepth === 1);
    expect(parent?.gestationTicksLeft).toBeCloseTo(gestationTicks, 9);
    expect(child?.gestationTicksLeft).toBeCloseTo(gestationTicks, 9);
  });

  it("grows gestation time with Mass to GESTATION_MASS_EXPONENT", () => {
    const small = massLawsOf({ ...MASS_1, size: 2 });
    const large = massLawsOf({ ...MASS_1, size: 8 });

    expect(large.gestationTicks / small.gestationTicks).toBeCloseTo(
      (large.mass / small.mass) ** GESTATION_MASS_EXPONENT,
      9,
    );
  });

  it("a Boid waiting on Gestation banks Energy past its Reproduction Energy, up to its Energy Capacity", () => {
    const world = createWorld({
      ...roomy,
      environment: { mutationRate: 0 },
      foodPatches: [{ x: 500, y: 500, radius: 300, richness: FOOD_RICHNESS_BOUNDS.max }],
      boids: [boidWith(1.05 * reproductionEnergy)],
    });

    world.advance(Math.ceil(gestationTicks));

    const { boids, tallies } = world.snapshot();
    const parent = boids.find((boid) => boid.lineageDepth === 0);
    expect(parent?.energy).toBeGreaterThan(reproductionEnergy);
    expect(parent?.energy).toBeLessThanOrEqual(energyCapacity);
    expect(tallies.gestationWaits).toBeGreaterThan(0);
  });
});
