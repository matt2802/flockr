import { describe, expect, it } from "vitest";
import {
  createWorld,
  MAX_LIVING_SPECIES,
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
    energy: 45,
  }));
}

/** A Boid in the middle of the World, with Energy enough to reproduce more than once. */
function parent(placement: Partial<BoidPlacement> = {}): BoidPlacement {
  return { x: 500, y: 500, headingRadians: EAST, energy: 300, ...placement };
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

/** The hue, in degrees round the colour wheel, of a "#rrggbb" colour. */
function hueOf(colour: string): number {
  const [r = NaN, g = NaN, b = NaN] = [1, 3, 5].map(
    (start) => parseInt(colour.slice(start, start + 2), 16) / 255,
  );
  const max = Math.max(r, g, b);
  const chroma = max - Math.min(r, g, b);
  if (chroma === 0) return NaN;
  const sector =
    max === r ? (g - b) / chroma : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4;
  return (sector * 60 + 360) % 360;
}

/** How far apart two colours' hues are round the colour wheel, the shorter way: 0 to 180 degrees. */
function hueDistanceDegrees(a: string, b: string): number {
  const apart = Math.abs(hueOf(a) - hueOf(b)) % 360;
  return Math.min(apart, 360 - apart);
}

function boidsOf(snapshot: WorldSnapshot, speciesId: number) {
  return snapshot.boids.filter((boid) => boid.speciesId === speciesId);
}

/**
 * A World where a lineage's first Child is pushed past the Speciation threshold by a wild
 * Mutation, and every Child after that is an exact copy of its parent. The World starts with no
 * Mutation, so its Boids all start as exact copies of the Seed, and the wild Mutation comes in on
 * the first tick.
 */
function divergingLineage() {
  const world = createWorld({
    ...roomy,
    species: [coral],
    environment: { mutationRate: 0, speciationThreshold: THRESHOLD },
    boids: [parent(), ...crowd()],
  });
  world.submit({ type: "setEnvironment", tick: 0, environment: { mutationRate: 0.5 } });
  world.submit({ type: "setEnvironment", tick: 1, environment: { mutationRate: 0 } });
  return world;
}

/** A Genome far from the default Seed in Traits a test can watch: a slow, hard-Biting chaser. */
const DIVERGENT: Partial<Genome> = {
  sprintRating: 0,
  biteRating: 20,
  diet: 0,
  smallerAttitude: 5,
  similarAttitude: 5,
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

  it("gives a founded Species a colour clearly different from its parent Species', but related", () => {
    // Hex rounding can move a hue by a degree or so.
    const ROUNDING_DEGREES = 2;
    for (let randomSeed = 1; randomSeed <= 12; randomSeed++) {
      const world = splitting({ randomSeed });
      world.advance(1);
      const founded = world.snapshot().species[1]?.colour ?? "";
      const turn = hueDistanceDegrees(founded, coral.colour);

      // Turned far enough round the colour wheel to tell apart, near enough to see they're related.
      expect(turn).toBeGreaterThan(40 - ROUNDING_DEGREES);
      expect(turn).toBeLessThan(100 + ROUNDING_DEGREES);
    }
  });

  it("puts a divergent parent's later Children in the Species its first divergent Child founded", () => {
    const world = splitting();

    // The parent founds a Species on tick 0, and has Energy enough to reproduce again on tick 1.
    world.advance(2);

    const snapshot = world.snapshot();
    expect(snapshot.species).toHaveLength(2);
    const parentBoid = snapshot.boids[0];
    const founded = boidsOf(snapshot, 1);
    expect(parentBoid?.speciesId).toBe(0);
    // The founder, its own Child, and its parent's next Child.
    expect(founded).toHaveLength(3);
    expect(founded.filter((boid) => boid.lineageDepth === 1)).toHaveLength(2);
  });

  it("starts a new Species' population history at the first sample after its founding", () => {
    const world = splitting();
    world.submit({ type: "setEnvironment", tick: 1, environment: { speciationThreshold: 1 } });
    const interval = world.snapshot().populationSampleIntervalTicks;

    world.advance(2 * interval);

    // Founded on tick 0, after that tick's sample: it has only the samples at I and 2I.
    const [parentSpecies, founded] = world.snapshot().species;
    expect(parentSpecies?.populationHistory).toHaveLength(3);
    expect(founded?.foundedTick).toBe(0);
    expect(founded?.populationHistory).toHaveLength(2);
  });

  it("never splits a Species whose Boids all change together", () => {
    const together = Array.from({ length: 8 }, (_, i) =>
      parent({ x: 100 + 100 * i, genome: DIVERGENT }),
    );
    const world = createWorld({
      ...roomy,
      species: [coral],
      environment: { mutationRate: 0, speciationThreshold: THRESHOLD },
      boids: together,
    });
    const { seed } = world.snapshot().species[0] ?? {};
    const genome = world.snapshot().boids[0]?.genome;
    if (!seed || !genome) throw new Error("expected a Species with Boids");
    expect(divergence(genome, seed)).toBeGreaterThan(2 * THRESHOLD);

    world.advance(3);

    expect(world.snapshot().boids.length).toBeGreaterThan(together.length);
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

  it("follows a Speciation threshold change from the tick it is stamped with", () => {
    const world = splitting({ environment: { mutationRate: 0, speciationThreshold: 1 } });
    world.submit({
      type: "setEnvironment",
      tick: 1,
      environment: { speciationThreshold: THRESHOLD },
    });

    // The divergent Boid reproduces on tick 0, before the change: its Child stays in its Species.
    world.advance(1);
    expect(world.snapshot().species).toHaveLength(1);

    // Both divergent Boids reproduce on tick 1, after the change: each new Child founds a Species.
    world.advance(1);
    const { environment, species } = world.snapshot();
    expect(environment.speciationThreshold).toBe(THRESHOLD);
    expect(species.map((entry) => entry.foundedTick)).toEqual([0, 1, 1]);
  });

  it("keeps the Speciation threshold inside its bounds", () => {
    const world = createWorld(roomy);
    world.submit({ type: "setEnvironment", tick: 0, environment: { speciationThreshold: 5 } });

    world.advance(1);

    expect(world.snapshot().environment.speciationThreshold).toBe(1);
  });

  it("founds no Species while the World has its most living Species", () => {
    // Every Species but the first has one Boid of its own, out of the way.
    const worldWith = (speciesCount: number) => {
      const species = Array.from({ length: speciesCount }, (_, id) => ({
        name: `Species ${id}`,
        colour: "#ff8a7a",
      }));
      const others = species.slice(1).map((_, i) => ({
        x: 100 + 100 * i,
        y: 900,
        headingRadians: EAST,
        speciesId: i + 1,
        energy: 45,
      }));
      const world = splitting({
        species,
        boids: [parent({ genome: DIVERGENT }), ...crowd(), ...others],
      });
      world.submit({ type: "setEnvironment", tick: 1, environment: { speciationThreshold: 1 } });
      world.advance(2);
      return world.snapshot().species.length;
    };

    expect(worldWith(MAX_LIVING_SPECIES - 1)).toBe(MAX_LIVING_SPECIES);
    expect(worldWith(MAX_LIVING_SPECIES)).toBe(MAX_LIVING_SPECIES);
  });

  describe("a new Species and its parent Species", () => {
    // A Boid of the parent Species' Seed, alone in a corner of the World and heading east.
    const watcher = { x: 200, y: 800, headingRadians: EAST, energy: 45 };
    const WATCHER = 1 + crowd().length;

    /**
     * The watcher one tick after the new Species was founded, the tick a Boid of Species
     * `speciesId` was Spawned at `x` alongside it. Every run Spawns one Boid, so all draw the same
     * random numbers.
     */
    function watcherBeside(speciesId: number, x: number) {
      const world = splitting({ boids: [parent({ genome: DIVERGENT }), ...crowd(), watcher] });
      world.submit({ type: "setEnvironment", tick: 1, environment: { speciationThreshold: 1 } });
      world.submit({ type: "spawn", tick: 1, speciesId, x, y: watcher.y });
      world.advance(2);
      const snapshot = world.snapshot();
      expect(snapshot.species[1]?.parentSpeciesId).toBe(0);
      const boid = snapshot.boids[WATCHER];
      if (!boid) throw new Error("expected the watcher to live");
      return boid;
    }

    it("do not flock together", () => {
      const alone = watcherBeside(1, 800).headingRadians;

      // Just ahead of the watcher, in its Sight: only its own Species turns it.
      expect(watcherBeside(1, watcher.x + 15).headingRadians).toBe(alone);
      expect(watcherBeside(0, watcher.x + 15).headingRadians).not.toBe(alone);
    });

    it("can Bite one another", () => {
      // Touching the watcher from behind, as it pulls away: the DIVERGENT Seed chases and Bites.
      const bitten = watcherBeside(1, watcher.x - 3).health;
      const untouched = watcherBeside(0, watcher.x - 3).health;

      expect(bitten).toBeLessThan(untouched);
    });
  });
});
