import { describe, expect, it } from "vitest";
import {
  createWorld,
  TRAIT_BOUNDS,
  TRAIT_NAMES,
  type BoidPlacement,
  type Genome,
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

describe("Speciation", () => {
  it("founds a new Species from a lineage pushed past the Speciation threshold over two Reproductions", () => {
    const world = createWorld({
      ...roomy,
      species: [coral],
      environment: { mutationRate: 0.5, speciationThreshold: THRESHOLD },
      boids: [parent(), ...crowd()],
    });
    // From the second Reproduction on, every Child is an exact copy of its parent.
    world.submit({ type: "setEnvironment", tick: 1, environment: { mutationRate: 0 } });

    // The first Child is past the threshold, but its parent, a Boid of the Seed, isn't.
    world.advance(1);
    const first = world.snapshot();
    const seed = first.species[0]?.seed;
    const child = first.boids.at(-1);
    if (!seed || !child) throw new Error("expected the parent to reproduce");
    expect(divergence(child.genome, seed)).toBeGreaterThan(1.5 * THRESHOLD);
    expect(first.species).toHaveLength(1);

    // Now that Child reproduces in turn: it and its own Child are both past the threshold.
    world.advance(1);
    const { species } = world.snapshot();
    expect(species).toHaveLength(2);
    const [founder, ...others] = boidsOf(world.snapshot(), 1);
    expect(others).toHaveLength(0);
    expect(founder?.genome).toEqual(child.genome);
    expect(species[1]).toMatchObject({
      name: "Coral II",
      parentSpeciesId: 0,
      foundedTick: 1,
      seed: founder?.genome,
      population: 1,
      extinct: false,
    });
    expect(species[1]?.colour).not.toBe(coral.colour);
    expect(species[0]).toMatchObject({ parentSpeciesId: null, foundedTick: 0 });
  });
});
