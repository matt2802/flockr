import { describe, expect, it } from "vitest";
import {
  createWorld,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  type FoodPatch,
  type Genome,
  type InitialConditions,
} from ".";

const EAST = 0;

// A roomy walled World, so a Boid in its middle meets no Wall for a while.
const roomy = { randomSeed: 1, width: 1000, height: 1000 } as const;

const SMALL: Partial<Genome> = { size: 2, toughnessRating: 0 };
const BIG: Partial<Genome> = { size: 8, toughnessRating: 0 };

/** A World holding one Boid of `genome` in its middle, starting with the Energy a Spawned one does. */
function lone(genome: Partial<Genome>, conditions: Partial<InitialConditions> = {}) {
  return createWorld({
    ...roomy,
    environment: { mutationRate: 0 },
    ...conditions,
    boids: [{ x: 500, y: 500, headingRadians: EAST, genome }],
  });
}

/** A Food Patch round the middle of the World, rich enough to feed a Boid for a long while. */
const feast = { foodPatches: [{ x: 500, y: 500, radius: 300 }] };

/** Ticks until the lone Boid of a World first reproduces, or Infinity if it hasn't by `limit`. */
function ticksToFirstChild(world: ReturnType<typeof createWorld>, limit = 5000): number {
  for (let t = 1; t <= limit; t++) {
    world.advance(1);
    if (world.snapshot().boids.length > 1) return t;
  }
  return Infinity;
}

describe("Reproduction threshold", () => {
  it("lets a smaller Boid reproduce no more than a few times sooner than a bigger one on the same Food", () => {
    const small = ticksToFirstChild(lone(SMALL, feast));
    const big = ticksToFirstChild(lone(BIG, feast));

    expect(small).toBeLessThan(Infinity);
    expect(big).toBeLessThan(Infinity);
    // 16 times the Mass, yet the wait differs far less than the Mass does.
    expect(big / small).toBeLessThan(4);
    expect(small / big).toBeLessThan(4);
  });

  it("starts a Child with Energy growing with its parent's Mass to the power 0.75", () => {
    /** The Energy the first Child of a lone Boid of `genome`, fed on a feast, is born with. */
    const firstChildEnergy = (genome: Partial<Genome>) => {
      const world = lone(genome, feast);
      expect(ticksToFirstChild(world)).toBeLessThan(Infinity);
      return world.snapshot().boids.at(-1)?.energy ?? NaN;
    };
    // Mass 0.25 and Mass 4: a size 8 Boid has 16 times the Mass of a size 2 one.
    const small = firstChildEnergy(SMALL);
    const big = firstChildEnergy(BIG);

    expect(small).toBeGreaterThan(0);
    expect(big / small).toBeCloseTo(8, 0); // 16 ** 0.75
  });

  it("starts a Spawned Boid of any size short of it, with more Energy the bigger it is", () => {
    const world = createWorld({
      ...roomy,
      species: [
        { name: "Small", colour: "#ff8a7a", seed: SMALL },
        { name: "Big", colour: "#7fd4ff", seed: BIG },
      ],
    });
    world.submit({ type: "spawn", tick: 0, speciesId: 0, x: 300, y: 500, count: 1 });
    world.submit({ type: "spawn", tick: 0, speciesId: 1, x: 700, y: 500, count: 1 });

    world.advance(1);

    const [small, big] = world.snapshot().boids;
    expect(world.snapshot().boids).toHaveLength(2);
    expect(big?.energy).toBeGreaterThan(small?.energy ?? Infinity);
  });
});

/**
 * How much more Energy a Boid of `genome` placed with `energy` right on a Food, and its Child if it
 * reproduces, hold after one tick than the same Boid in a World with no Food: the Energy it has
 * digested from eating, not counting what still waits in its Gut.
 */
function energyKeptFromFood(genome: Partial<Genome>, energy: number): number {
  const patch = { x: 500, y: 500, radius: 100 };
  const meal = createWorld({ ...roomy, foodPatches: [patch] }).snapshot().food[0];
  if (!meal) throw new Error("expected a Food to place the Boid on");
  const familyEnergyAfterATick = (foodPatches: readonly FoodPatch[]) => {
    const world = createWorld({
      ...roomy,
      environment: { mutationRate: 0 },
      foodPatches,
      boids: [{ x: meal.x, y: meal.y, headingRadians: EAST, genome, energy }],
    });
    const foodEnergy = () => world.snapshot().food.reduce((total, f) => total + f.energy, 0);
    const foodBefore = foodEnergy();
    world.advance(1);
    const { boids } = world.snapshot();
    if (foodPatches.length > 0 && foodEnergy() >= foodBefore) {
      throw new Error("expected the Boid to eat");
    }
    return boids.reduce((total, boid) => total + boid.energy, 0);
  };
  return familyEnergyAfterATick([patch]) - familyEnergyAfterATick([]);
}

describe("Energy Capacity", () => {
  it("is never digested past, and is bigger for a bigger Boid", () => {
    // Plenty of room under a small Boid's capacity: it keeps what it eats.
    expect(energyKeptFromFood(SMALL, 10)).toBeGreaterThan(0);
    // Placed beyond a small Boid's capacity, but well within a big one's.
    expect(energyKeptFromFood(SMALL, 100)).toBeCloseTo(0, 9);
    expect(energyKeptFromFood(BIG, 100)).toBeGreaterThan(0);
  });
});

describe("a famine", () => {
  it("is outlived by a big Boid's line, not a small one's", () => {
    // No Food anywhere: each starts as a Spawned Boid of its size does, and lives on what it holds.
    const small = lone(SMALL);
    const big = lone(BIG);

    let ticks = 0;
    while (small.snapshot().boids.length > 0 && ticks < 50_000) {
      small.advance(100);
      big.advance(100);
      ticks += 100;
    }

    expect(small.snapshot().boids).toHaveLength(0);
    expect(big.snapshot().boids.length).toBeGreaterThan(0);
  });
});

describe("the Energy Reproduction needs", () => {
  it("grows with Mass as Digestion does, so a small Boid breeds no faster for its size", () => {
    const small = massLawsOf({ ...PLAIN_HERBIVORE_SEED, size: 2, toughnessRating: 0 });
    const plain = massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 });
    // Ticks of full Digestion to earn the Energy to reproduce: the same at Mass 1/4 as at Mass 1.
    expect(small.reproductionEnergy / small.digestionEnergyPerTick).toBeCloseTo(
      plain.reproductionEnergy / plain.digestionEnergyPerTick,
      6,
    );
    expect(plain.reproductionEnergy).toBeCloseTo(60, 9); // unchanged at Mass 1
  });

  it("lets every Boid hold the Energy it needs to reproduce, at the smallest and largest sizes", () => {
    for (const size of [1, 15]) {
      const laws = massLawsOf({ ...PLAIN_HERBIVORE_SEED, size, toughnessRating: 0 });
      expect(laws.energyCapacity).toBeGreaterThanOrEqual(laws.reproductionEnergy);
    }
  });
});
