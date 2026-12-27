import { describe, expect, it } from "vitest";
import {
  createWorld,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  TRAIT_BOUNDS,
  TRAIT_NAMES,
  type BoidPlacement,
  type Genome,
  type InitialConditions,
} from ".";

const EAST = 0;

// A roomy walled World, so a Boid in its middle meets no Wall for a while.
const roomy = { randomSeed: 1, width: 1000, height: 1000 } as const;

const species = [
  { name: "Blue", colour: "#7fd4ff" },
  { name: "Coral", colour: "#ff8a7a" },
];

/** A Boid in the middle of the World with `energy`, far more than Reproduction needs if large. */
function boidWith(energy: number, placement: Partial<BoidPlacement> = {}): BoidPlacement {
  return { x: 500, y: 500, headingRadians: EAST, energy, ...placement };
}

/**
 * The Energy a default Boid spends in one tick, learnt from the World itself. Its Upkeep depends on
 * the Genome and the Environment alone, so it is the same for a parent about to reproduce.
 */
function upkeepPerTick(conditions: Partial<InitialConditions> = {}): number {
  const world = createWorld({ ...roomy, ...conditions, boids: [boidWith(50)] });
  world.advance(1);
  return 50 - (world.snapshot().boids[0]?.energy ?? NaN);
}

describe("Reproduction", () => {
  it("splits a Boid with enough Energy into itself and a Child of its Species, sharing the Energy", () => {
    // No Mutation, so the parent starts as its Seed, the same as the Boid whose Upkeep is learnt.
    const unvaried = { species, environment: { mutationRate: 0 } };
    const world = createWorld({ ...roomy, ...unvaried, boids: [boidWith(1000, { speciesId: 1 })] });

    world.advance(1);

    const boids = world.snapshot().boids;
    expect(boids).toHaveLength(2);
    for (const boid of boids) expect(boid.speciesId).toBe(1);
    const total = boids.reduce((sum, boid) => sum + boid.energy, 0);
    expect(total).toBeCloseTo(1000 - upkeepPerTick(unvaried), 9);
    expect(boids[0]?.energy).toBeCloseTo(boids[1]?.energy ?? NaN, 9);
  });

  it("waits until a Boid has gathered more Energy than it was Spawned with", () => {
    const world = createWorld({ ...roomy, boids: [{ x: 500, y: 500, headingRadians: EAST }] });

    world.advance(100);

    expect(world.snapshot().boids).toHaveLength(1);
  });

  it("goes on tick after tick while Boids have Energy enough, with no generations", () => {
    // No Mutation, so every Child has its parent's Mass and needs the same Energy to reproduce.
    const { reproductionEnergy } = massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 });
    const world = createWorld({
      ...roomy,
      environment: { mutationRate: 0 },
      boids: [boidWith(15 * reproductionEnergy)],
    });

    const populations: number[] = [];
    for (let t = 0; t < 5; t++) {
      world.advance(1);
      populations.push(world.snapshot().boids.length);
    }

    // 15 times what Reproduction needs halves to 7.5, 3.75, 1.875 and then 0.9375 times, short of it.
    expect(populations).toEqual([2, 4, 8, 16, 16]);
  });
});

describe("Lineage Depth", () => {
  it("is zero for a Boid that was placed or Spawned", () => {
    // No Mutation, so no starting Spread gives the placed Boid a Mass cheap enough to reproduce.
    const world = createWorld({
      ...roomy,
      environment: { mutationRate: 0 },
      boids: [boidWith(50)],
    });
    world.submit({ type: "spawn", tick: 0, speciesId: 0, x: 200, y: 200, count: 3, radius: 20 });

    world.advance(1);

    expect(world.snapshot().boids.map((boid) => boid.lineageDepth)).toEqual([0, 0, 0, 0]);
  });

  it("is the parent's plus one for a Child, and its parent's stays as it was", () => {
    const world = createWorld({ ...roomy, boids: [boidWith(1000)] });

    world.advance(1);
    expect(world.snapshot().boids.map((boid) => boid.lineageDepth)).toEqual([0, 1]);

    // Each now has 500, enough to reproduce again: the first Child's Child is two Reproductions on.
    world.advance(1);
    expect(
      world
        .snapshot()
        .boids.map((boid) => boid.lineageDepth)
        .sort(),
    ).toEqual([0, 1, 1, 2]);
  });

  it("is shown per Species as the deepest among its living Boids", () => {
    const world = createWorld({
      ...roomy,
      species,
      boids: [boidWith(1000, { speciesId: 1 }), boidWith(50, { speciesId: 0, x: 200 })],
    });
    const deepest = () => world.snapshot().species.map((entry) => entry.deepestLineageDepth);
    expect(deepest()).toEqual([0, 0]);

    world.advance(2);
    expect(deepest()).toEqual([0, 2]);

    world.submit({ type: "removeBoids", tick: 2, x: 500, y: 500, radius: 100 });
    world.advance(1);
    expect(deepest()).toEqual([0, 0]);
  });
});

/** The Genomes of a lone parent and of the Child it splits off in its first tick. */
function parentAndChild(conditions: Partial<InitialConditions>): { parent: Genome; child: Genome } {
  const world = createWorld({ ...roomy, ...conditions, boids: [boidWith(1000)] });
  world.advance(1);
  const [parent, child] = world.snapshot().boids;
  if (!parent || !child) throw new Error("expected the parent to reproduce");
  return { parent: parent.genome, child: child.genome };
}

/** How far each Trait of `child` is from `parent`'s, as a fraction of the range the Trait can take. */
function mutationSizes(parent: Genome, child: Genome): number[] {
  return TRAIT_NAMES.map((name) => {
    const { min, max } = TRAIT_BOUNDS[name];
    return Math.abs(child[name] - parent[name]) / (max - min);
  });
}

describe("Mutation", () => {
  it("gives a Child Traits that differ from its parent's, each by at most the mutation rate", () => {
    const { parent, child } = parentAndChild({ environment: { mutationRate: 0.1 } });

    const sizes = mutationSizes(parent, child);
    expect(sizes.filter((size) => size > 0).length).toBeGreaterThan(TRAIT_NAMES.length / 2);
    for (const size of sizes) expect(size).toBeLessThanOrEqual(0.1);
    for (const name of TRAIT_NAMES) {
      expect(child[name]).toBeGreaterThanOrEqual(TRAIT_BOUNDS[name].min);
      expect(child[name]).toBeLessThanOrEqual(TRAIT_BOUNDS[name].max);
    }
  });

  it("makes a Child an exact copy of its parent at a mutation rate of zero", () => {
    const { parent, child } = parentAndChild({ environment: { mutationRate: 0 } });

    expect(child).toEqual(parent);
  });

  it("changes Traits more at a higher mutation rate", () => {
    const total = (sizes: number[]) => sizes.reduce((sum, size) => sum + size, 0);
    const gentle = parentAndChild({ environment: { mutationRate: 0.02 } });
    const wild = parentAndChild({ environment: { mutationRate: 0.2 } });

    expect(total(mutationSizes(wild.parent, wild.child))).toBeGreaterThan(
      3 * total(mutationSizes(gentle.parent, gentle.child)),
    );
  });

  it("follows a mutation rate change from the tick it is stamped with", () => {
    const world = createWorld({
      ...roomy,
      environment: { mutationRate: 0.2 },
      boids: [boidWith(1000)],
    });
    world.submit({ type: "setEnvironment", tick: 1, environment: { mutationRate: 0 } });

    world.advance(1);
    const [first, second] = world.snapshot().boids;
    expect(second?.genome).not.toEqual(first?.genome);

    // Both reproduce again, now with no Mutation: Children are added after their parents in order.
    world.advance(1);
    const boids = world.snapshot().boids;
    expect(world.snapshot().environment.mutationRate).toBe(0);
    expect(boids[2]?.genome).toEqual(boids[0]?.genome);
    expect(boids[3]?.genome).toEqual(boids[1]?.genome);
  });

  it("keeps the mutation rate inside its bounds", () => {
    const world = createWorld(roomy);
    world.submit({ type: "setEnvironment", tick: 0, environment: { mutationRate: -1 } });

    world.advance(1);

    expect(world.snapshot().environment.mutationRate).toBe(0);
  });
});
