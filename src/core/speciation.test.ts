import { describe, expect, it } from "vitest";
import {
  createWorld,
  TRAIT_BOUNDS,
  TRAIT_NAMES,
  type BoidPlacement,
  type Genome,
  type InitialConditions,
  type SpeciesDefinition,
  type WorldSnapshot,
} from ".";

const EAST = 0;
const THRESHOLD = 0.1;

// A roomy walled World, so the Boids under test meet no Wall for a while.
const roomy = { randomSeed: 1, width: 1000, height: 1000 } as const;
const coral: SpeciesDefinition = { name: "Coral", colour: "#ff8a7a" };

/**
 * Boids of the Species' Seed, in a row well away from the middle of the World, that set its
 * average Traits. Too short of Energy to reproduce while a test runs.
 */
function crowd(count = 20, speciesId = 0): BoidPlacement[] {
  return Array.from({ length: count }, (_, i) => ({
    x: 50 + 40 * i,
    y: 100,
    headingRadians: EAST,
    speciesId,
    energy: 150,
  }));
}

/** A Boid in the middle of the World, with Energy enough to reproduce more than once. */
function parent(placement: Partial<BoidPlacement> = {}): BoidPlacement {
  return { x: 500, y: 500, headingRadians: EAST, energy: 1000, ...placement };
}

/**
 * A Genome's Divergence from `average`: the root mean square, over every Trait, of its difference
 * from the average as a share of the Trait's bounds. Worked out here from the snapshot, to check
 * that a test's Boids are past the threshold it sets.
 */
function divergence(genome: Genome, average: Genome): number {
  let total = 0;
  for (const name of TRAIT_NAMES) {
    const { min, max } = TRAIT_BOUNDS[name];
    total += ((genome[name] - average[name]) / (max - min)) ** 2;
  }
  return Math.sqrt(total / TRAIT_NAMES.length);
}

function boidsOf(snapshot: WorldSnapshot, speciesId: number) {
  return snapshot.boids.filter((boid) => boid.speciesId === speciesId);
}

/**
 * A World where a lineage's first Child is pushed past the Speciation threshold by a wild
 * Mutation, and every Child after that is an exact copy of its parent.
 */
function divergingLineage() {
  const world = createWorld({
    ...roomy,
    species: [coral],
    environment: { mutationRate: 0.5, speciationThreshold: THRESHOLD },
    boids: [parent(), ...crowd()],
  });
  world.submit({ type: "setEnvironment", tick: 1, environment: { mutationRate: 0 } });
  return world;
}

/** A Genome far from the default Seed in Traits a test can watch: a slow, hard-Biting chaser. */
const DIVERGENT: Partial<Genome> = {
  speed: 0.2,
  bite: 10,
  diet: 0,
  approachAttitude: -5,
  sizeAttitude: -5,
};

/**
 * A World whose Species has a Boid of the DIVERGENT Genome among a crowd of its Seed, already past
 * the threshold, so its first Child founds a new Species on tick 0.
 */
function splitting(conditions: Partial<InitialConditions> = {}) {
  return createWorld({
    ...roomy,
    species: [coral],
    environment: { mutationRate: 0, speciationThreshold: THRESHOLD },
    boids: [parent({ genome: DIVERGENT }), ...crowd()],
    ...conditions,
  });
}

describe("Speciation", () => {
  it("does not found a Species from one Child past the threshold whose parent isn't", () => {
    const world = divergingLineage();

    world.advance(1);

    const { boids, species } = world.snapshot();
    const seed = species[0]?.seed;
    const child = boids.at(-1);
    if (!seed || !child) throw new Error("expected the parent to reproduce");
    expect(divergence(child.genome, seed)).toBeGreaterThan(1.5 * THRESHOLD);
    expect(child.speciesId).toBe(0);
    expect(species).toHaveLength(1);
  });

  it("founds a new Species from a lineage pushed past the Speciation threshold over two Reproductions", () => {
    const world = divergingLineage();
    world.advance(1);
    const child = world.snapshot().boids.at(-1);

    // That Child reproduces in turn: it and its own Child are both past the threshold.
    world.advance(1);

    const snapshot = world.snapshot();
    const { species } = snapshot;
    expect(species).toHaveLength(2);
    const [founder, ...others] = boidsOf(snapshot, 1);
    expect(others).toHaveLength(0);
    expect(founder?.genome).toEqual(child?.genome);
    expect(species[1]).toMatchObject({
      name: "Coral II",
      parentSpeciesId: 0,
      foundedTick: 1,
      seed: founder?.genome,
      population: 1,
      extinct: false,
    });
    expect(species[1]?.colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(species[1]?.colour).not.toBe(coral.colour);
    expect(species[0]).toMatchObject({ parentSpeciesId: null, foundedTick: 0 });
  });

  it("never splits a Species whose Boids all drift together", () => {
    const drifted = Array.from({ length: 8 }, (_, i) =>
      parent({ x: 100 + 100 * i, genome: DIVERGENT }),
    );
    const world = createWorld({
      ...roomy,
      species: [coral],
      environment: { mutationRate: 0, speciationThreshold: THRESHOLD },
      boids: drifted,
    });
    const { seed } = world.snapshot().species[0] ?? {};
    const genome = world.snapshot().boids[0]?.genome;
    if (!seed || !genome) throw new Error("expected a Species with Boids");
    expect(divergence(genome, seed)).toBeGreaterThan(2 * THRESHOLD);

    world.advance(3);

    expect(world.snapshot().boids.length).toBeGreaterThan(drifted.length);
    expect(world.snapshot().species).toHaveLength(1);
  });

  it("keeps a parent where it was, and goes on counting Lineage Depth in the new Species", () => {
    const world = splitting();
    world.submit({ type: "setEnvironment", tick: 1, environment: { speciationThreshold: 1 } });

    world.advance(1);
    const founder = boidsOf(world.snapshot(), 1)[0];
    expect(boidsOf(world.snapshot(), 0)[0]).toMatchObject({ lineageDepth: 0 });
    expect(founder?.lineageDepth).toBe(1);

    // The founder reproduces in turn, into its own Species.
    world.advance(1);
    const { species } = world.snapshot();
    expect(boidsOf(world.snapshot(), 1).map((boid) => boid.lineageDepth)).toEqual([1, 2]);
    expect(species[1]?.deepestLineageDepth).toBe(2);
  });
});
