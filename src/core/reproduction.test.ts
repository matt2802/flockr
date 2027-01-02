import { describe, expect, it } from "vitest";
import {
  createWorld,
  massLawsOf,
  physiqueOf,
  PLAIN_HERBIVORE_SEED,
  POWER_PRICE_EXPONENT,
  POWER_PULL_AT_DEFAULT_MUTATION,
  RATING_NAMES,
  STAMINA_POWER,
  TRAIT_BOUNDS,
  TRAIT_NAMES,
  type BoidPlacement,
  type Genome,
  type InitialConditions,
  type TraitName,
  type World,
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

/** The ticks until every Boid in `world` is past its Gestation, as its snapshot shows them. */
function ticksToEndGestation(world: World): number {
  return Math.ceil(Math.max(...world.snapshot().boids.map((boid) => boid.gestationTicksLeft)));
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

    // Each has about 500, enough to reproduce again once its Gestation ends: the first Child's
    // Child is two Reproductions on.
    world.advance(ticksToEndGestation(world));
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
      // No Mutation, so the 50-Energy Boid is a plain one that cannot afford to reproduce.
      environment: { mutationRate: 0 },
      boids: [boidWith(1000, { speciesId: 1 }), boidWith(50, { speciesId: 0, x: 200 })],
    });
    const deepest = () => world.snapshot().species.map((entry) => entry.deepestLineageDepth);
    expect(deepest()).toEqual([0, 0]);

    world.advance(1);
    world.advance(ticksToEndGestation(world));
    expect(deepest()).toEqual([0, 2]);

    // The Coral line has wandered from where it started in its Gestation, the longer the Gestation
    // the further, so the brush reaches its furthest Boid, wherever that is.
    const { tick, boids } = world.snapshot();
    const radius =
      Math.max(
        ...boids
          .filter((boid) => boid.speciesId === 1)
          .map((boid) => Math.hypot(boid.x - 500, boid.y - 500)),
      ) + 1;
    world.submit({ type: "removeBoids", tick, x: 500, y: 500, radius });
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

/**
 * What the pull towards a plain Boid's Power multiplied every Rating of `child` by, at
 * `mutationRate`, worked back from the Child's Power. It holds while no Rating is at its bounds.
 */
function pullScaleOf(child: Genome, mutationRate: number): number {
  const defaultRate = createWorld(roomy).snapshot().environment.mutationRate;
  const share = (POWER_PULL_AT_DEFAULT_MUTATION * mutationRate) / defaultRate;
  const plainPower = physiqueOf(PLAIN_HERBIVORE_SEED).power;
  const { power } = physiqueOf(child);
  const powerBefore = (power - share * plainPower) / (1 - share);
  return ((power - STAMINA_POWER) / (powerBefore - STAMINA_POWER)) ** (1 / POWER_PRICE_EXPONENT);
}

describe("Mutation", () => {
  it("gives a Child Traits that differ from its parent's, each by at most the mutation rate", () => {
    const { parent, child } = parentAndChild({ environment: { mutationRate: 0.1 } });

    const sizes = mutationSizes(parent, child);
    expect(sizes.filter((size) => size > 0).length).toBeGreaterThan(TRAIT_NAMES.length / 2);
    const isRating = (name: TraitName) => (RATING_NAMES as readonly TraitName[]).includes(name);
    sizes.forEach((size, t) => {
      const name = TRAIT_NAMES[t];
      if (name !== undefined && !isRating(name)) expect(size, name).toBeLessThanOrEqual(0.1);
    });
    // The pull towards a plain Boid's Power then scales the Ratings together. Undone, each Rating
    // is within the mutation rate of its parent's too.
    const scale = pullScaleOf(child, 0.1);
    for (const name of RATING_NAMES) {
      const most = 0.1 * (TRAIT_BOUNDS[name].max - TRAIT_BOUNDS[name].min);
      expect(Math.abs(child[name] / scale - parent[name]), name).toBeLessThanOrEqual(most);
    }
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

    // Both reproduce again once their Gestation ends, now with no Mutation: each Child is a copy of
    // its parent. Their gestation times differ with their Mass, so either may reproduce first.
    world.advance(ticksToEndGestation(world));
    const boids = world.snapshot().boids;
    expect(world.snapshot().environment.mutationRate).toBe(0);
    expect(boids).toHaveLength(4);
    expect([boids[2]?.genome, boids[3]?.genome]).toEqual(
      expect.arrayContaining([boids[0]?.genome, boids[1]?.genome]),
    );
  });

  it("keeps the mutation rate inside its bounds", () => {
    const world = createWorld(roomy);
    world.submit({ type: "setEnvironment", tick: 0, environment: { mutationRate: -1 } });

    world.advance(1);

    expect(world.snapshot().environment.mutationRate).toBe(0);
  });
});

/** The Genomes of the Children 200 parents with `genome` split off in one tick, and the parents' Power. */
function childrenOfParents(
  genome: Partial<Genome>,
  environment: Partial<InitialConditions["environment"]> = {},
): { children: Genome[]; parentPower: number } {
  const full = { ...PLAIN_HERBIVORE_SEED, ...genome };
  const energy = 2 * massLawsOf(full).reproductionEnergy;
  const world = createWorld({
    ...roomy,
    environment: { movementCost: 0, ...environment },
    boids: Array.from({ length: 200 }, () => boidWith(energy, { genome })),
  });
  world.advance(1);
  const boids = world.snapshot().boids;
  if (boids.length !== 400) throw new Error(`expected 400 Boids, got ${boids.length}`);
  return {
    children: boids.slice(200).map((boid) => boid.genome),
    parentPower: physiqueOf(full).power,
  };
}

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
const everyRating = (rating: number): Partial<Genome> => ({
  sprintRating: rating,
  sightRating: rating,
  biteRating: rating,
  toughnessRating: rating,
});

describe("The pull to the middle", () => {
  it("Mutation pulls a Child's Power part of the way towards 100", () => {
    const { children, parentPower } = childrenOfParents(everyRating(15));

    const expected = parentPower + 0.1 * (100 - parentPower);
    expect(Math.abs(mean(children.map((c) => physiqueOf(c).power)) - expected)).toBeLessThan(3);
  });

  it("the pull keeps the shape of a Boid's Ratings", () => {
    const { children } = childrenOfParents({
      sprintRating: 18,
      sightRating: 10,
      biteRating: 4,
      toughnessRating: 4,
    });

    const ratio =
      mean(children.map((c) => c.sprintRating)) / mean(children.map((c) => c.sightRating));
    expect(Math.abs(ratio / 1.8 - 1)).toBeLessThan(0.05);
  });

  it("a weak Boid is pulled up towards 100", () => {
    const { children, parentPower } = childrenOfParents(everyRating(5));

    expect(mean(children.map((c) => physiqueOf(c).power))).toBeGreaterThan(parentPower);
  });

  it("a Boid with every Rating at 0 reproduces without a NaN", () => {
    const { children } = childrenOfParents(everyRating(0));

    for (const child of children) {
      for (const name of TRAIT_NAMES) expect(Number.isFinite(child[name]), name).toBe(true);
    }
  });

  it("at the highest Mutation rate no Child's Power overshoots 100", () => {
    const { children } = childrenOfParents(everyRating(15), { mutationRate: 0.5 });

    for (const child of children)
      expect(physiqueOf(child).power).toBeGreaterThanOrEqual(100 - 1e-9);
  });
});
