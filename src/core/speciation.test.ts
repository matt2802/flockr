import { describe, expect, it } from "vitest";
import {
  createWorld,
  DIVERGENCE_WEIGHTS,
  FOUNDING_MINIMUM,
  massLawsOf,
  MAX_LIVING_SPECIES,
  PLAIN_HERBIVORE_SEED,
  SPECIATION_CHECK_TICKS,
  SPECIATION_GAP_MULTIPLE,
  SPECIATION_PAUSE_TICKS,
  TRAIT_BOUNDS,
  TRAIT_NAMES,
  type BoidPlacement,
  type FoodPatch,
  type Genome,
  type InitialConditions,
  type SpeciesDefinition,
  type TraitName,
  type WorldSnapshot,
} from ".";

const EAST = 0;

// A roomy walled World, so the Boids under test meet no Wall.
const roomy = { randomSeed: 1, width: 1000, height: 1000 } as const;
const coral: SpeciesDefinition = { name: "Coral", colour: "#ff8a7a" };

// Every Boid here stands still unless it chases or flees, so where a test puts it, it stays.
const STILL: Partial<Genome> = { cruiseSpeed: 0 };

/** Boids of one exact Genome: one peak of a Species' Traits. */
interface Peak {
  readonly count: number;
  readonly genome: Partial<Genome>;
}

/** The whole Genome a Boid of `genome` has in a Species of the default Seed. */
function wholeGenome(genome: Partial<Genome>): Genome {
  return { ...PLAIN_HERBIVORE_SEED, ...STILL, ...genome };
}

/**
 * Species `speciesId`'s Boids, peak after peak, each Boid of its peak's exact Genome, in rows from
 * `top` down. Each has Energy short of Reproduction, so none reproduces while a short test runs.
 */
function speciesOf(peaks: readonly Peak[], speciesId = 0, top = 50): BoidPlacement[] {
  const placements: BoidPlacement[] = [];
  for (const { count, genome } of peaks) {
    const energy = 0.9 * massLawsOf(wholeGenome(genome)).reproductionEnergy;
    for (let k = 0; k < count; k++) {
      const n = placements.length;
      placements.push({
        x: 50 + 25 * (n % 36),
        y: top + 25 * Math.floor(n / 36),
        headingRadians: EAST,
        speciesId,
        genome: { ...STILL, ...genome },
        energy,
      });
    }
  }
  return placements;
}

/** A World of one Species, Coral, with no Mutation, at Speciation threshold `threshold`. */
function worldOf(
  boids: readonly BoidPlacement[],
  threshold: number,
  conditions: Partial<InitialConditions> = {},
) {
  return createWorld({
    ...roomy,
    species: [coral],
    environment: { mutationRate: 0, speciationThreshold: threshold },
    boids,
    ...conditions,
  });
}

// A Food Patch over the whole World, for a test that runs long enough to need feeding.
const feast: FoodPatch = { x: 500, y: 500, radius: 700 };

const SMALL = { size: 3 } as const;
const BIG = { size: 11 } as const;
// Far apart in size, and alike in everything else.
const TWO_PEAKS: readonly Peak[] = [
  { count: 30, genome: SMALL },
  { count: 20, genome: BIG },
];

/**
 * The Divergence between two Genomes: the root mean square, over every Trait, of their difference
 * as a share of the Trait's bounds, each Trait counted `weights[name]` times (1 if left out).
 */
function divergence(
  a: Genome,
  b: Genome,
  weights: Partial<Record<TraitName, number>> = DIVERGENCE_WEIGHTS,
): number {
  let total = 0;
  let counted = 0;
  for (const name of TRAIT_NAMES) {
    const times = weights[name] ?? 1;
    const { min, max } = TRAIT_BOUNDS[name];
    total += times * ((a[name] - b[name]) / (max - min)) ** 2;
    counted += times;
  }
  return Math.sqrt(total / counted);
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

function livingSpeciesOf(snapshot: WorldSnapshot) {
  return snapshot.species.filter((entry) => entry.population > 0);
}

describe("Speciation", () => {
  it("never splits a single wide Species, however low the threshold", () => {
    // A flat spread, cut in two, has a gap √12 times the spread within its halves.
    expect(Math.sqrt(12)).toBeLessThan(SPECIATION_GAP_MULTIPLE);
    const { min, max } = TRAIT_BOUNDS.size;
    const count = 100;
    const wide = Array.from({ length: count }, (_, k) => ({
      count: 1,
      genome: { size: min + ((max - min) * k) / (count - 1) },
    }));
    const world = worldOf(speciesOf(wide), 0.02);

    world.advance(SPECIATION_CHECK_TICKS);

    expect(world.snapshot().species).toHaveLength(1);
    expect(world.snapshot().species[0]?.population).toBe(count);
  });

  it("splits a Species with two peaks along the gap between them, and the smaller group becomes the new Species", () => {
    const world = worldOf(
      speciesOf([
        { count: 60, genome: SMALL },
        { count: 40, genome: BIG },
      ]),
      0.05,
    );
    const before = world.snapshot().species[0];

    world.advance(SPECIATION_CHECK_TICKS);

    const snapshot = world.snapshot();
    const [parent, founded] = snapshot.species;
    expect(snapshot.species).toHaveLength(2);
    expect(founded).toMatchObject({
      name: "Great Coral",
      parentSpeciesId: 0,
      foundedTick: SPECIATION_CHECK_TICKS - 1,
      foundingPopulation: 40,
      population: 40,
    });
    expect(boidsOf(snapshot, 1).every((boid) => boid.genome.size === BIG.size)).toBe(true);
    expect(founded?.seed).toEqual(wholeGenome(BIG));
    expect(founded?.colour).not.toBe(coral.colour);
    expect(parent).toMatchObject({
      name: before?.name,
      colour: before?.colour,
      seed: before?.seed,
      population: 60,
      foundingPopulation: null,
    });
    expect(boidsOf(snapshot, 0).every((boid) => boid.genome.size === SMALL.size)).toBe(true);
  });

  describe("the founded Species' name", () => {
    // Low enough that the groups of every case here split.
    const threshold = 0.01;

    /**
     * The last Species' name after one check of `boids`, in a World that also has a Species, with
     * no Boids, by each of the names `taken`.
     */
    function lastNameAfterACheck(boids: readonly BoidPlacement[], taken: readonly string[] = []) {
      const species = [coral, ...taken.map((name) => ({ name, colour: coral.colour }))];
      const world = worldOf(boids, threshold, { species });
      world.advance(SPECIATION_CHECK_TICKS);
      const { species: after } = world.snapshot();
      expect(after).toHaveLength(species.length + 1);
      return after.at(-1)?.name;
    }

    /** The name of the Species founded by 40 Boids of `founded`, apart from 60 of `staying`. */
    function foundedName(
      staying: Partial<Genome>,
      founded: Partial<Genome>,
      taken: readonly string[] = [],
    ) {
      return lastNameAfterACheck(
        speciesOf([
          { count: 60, genome: staying },
          { count: 40, genome: founded },
        ]),
        taken,
      );
    }

    it("says what set it apart, and which way", () => {
      expect(foundedName({ size: 4 }, { size: 2 })).toBe("Little Coral");
      expect(foundedName({ sprintRating: 6 }, { sprintRating: 16 })).toBe("Swift Coral");
      expect(foundedName({ sprintRating: 16 }, { sprintRating: 6 })).toBe("Plodding Coral");
    });

    it("compares the founded group with the staying one, whichever the check finds first", () => {
      // The one Boid at 20 is the furthest from the average, so the check groups from the staying
      // Boids first, where with two plain peaks it starts from the founded ones.
      const boids = speciesOf([
        { count: 1, genome: { sprintRating: 20 } },
        { count: 59, genome: { sprintRating: 16 } },
        { count: 40, genome: { sprintRating: 6 } },
      ]);

      expect(lastNameAfterACheck(boids)).toBe("Plodding Coral");
    });

    it("passes over a taken name for the Trait that differs next most", () => {
      // The groups differ most in sprint, then in Bite.
      const staying = { sprintRating: 6, biteRating: 8 };
      const founded = { sprintRating: 16, biteRating: 12 };

      expect(foundedName(staying, founded)).toBe("Swift Coral");
      expect(foundedName(staying, founded, ["Swift Coral"])).toBe("Fierce Coral");
    });

    it("takes the earlier of two Traits that differ as much", () => {
      // Two Ratings with the same bounds that count alike in Divergence, so equal steps tie exactly.
      expect(TRAIT_NAMES.indexOf("biteRating")).toBeLessThan(
        TRAIT_NAMES.indexOf("toughnessRating"),
      );
      const staying = { biteRating: 8, toughnessRating: 8 };
      const founded = { biteRating: 14, toughnessRating: 14 };

      expect(foundedName(staying, founded)).toBe("Fierce Coral");
      expect(foundedName(staying, founded, ["Fierce Coral"])).toBe("Stout Coral");
    });

    it("is numbered when no worded Trait sets it apart", () => {
      const staying = { playerAttitude: -4 };
      const founded = { playerAttitude: 4 };

      expect(foundedName(staying, founded)).toBe("Coral II");
      expect(foundedName(staying, founded, ["Coral II"])).toBe("Coral III");
    });

    it("numbers the first choice when every word is taken", () => {
      // Differs only in sprint.
      expect(foundedName({ sprintRating: 6 }, { sprintRating: 16 }, ["Swift Coral"])).toBe(
        "Swift Coral II",
      );
    });
  });

  it("weighs the Traits that set how a Boid lives more than the rest", () => {
    const bySize = { a: wholeGenome(SMALL), b: wholeGenome(BIG) };
    const byPlayer = {
      a: wholeGenome({ playerAttitude: -4 }),
      b: wholeGenome({ playerAttitude: 4 }),
    };
    const sizeDivergence = divergence(bySize.a, bySize.b);
    const playerDivergence = divergence(byPlayer.a, byPlayer.b);
    // With every Trait counted the same, the Player split would be the wider one.
    expect(divergence(byPlayer.a, byPlayer.b, {})).toBeGreaterThan(
      divergence(bySize.a, bySize.b, {}),
    );
    expect(sizeDivergence).toBeGreaterThan(playerDivergence);
    const threshold = (sizeDivergence + playerDivergence) / 2;
    const speciesAfterACheck = (a: Partial<Genome>, b: Partial<Genome>) => {
      const world = worldOf(
        speciesOf([
          { count: 50, genome: a },
          { count: 50, genome: b },
        ]),
        threshold,
      );
      world.advance(SPECIATION_CHECK_TICKS);
      return world.snapshot().species.length;
    };

    expect(speciesAfterACheck(SMALL, BIG)).toBe(2);
    expect(speciesAfterACheck({ playerAttitude: -4 }, { playerAttitude: 4 })).toBe(1);
  });

  it("founds a Species from a group at exactly the founding minimum, and not one Boid smaller", () => {
    const speciesAfterACheck = (total: number, smaller: number) => {
      const world = worldOf(
        speciesOf([
          { count: total - smaller, genome: SMALL },
          { count: smaller, genome: BIG },
        ]),
        0.05,
      );
      world.advance(SPECIATION_CHECK_TICKS);
      return world.snapshot().species.length;
    };
    const minimumOf = (total: number) =>
      Math.max(FOUNDING_MINIMUM.boids, Math.ceil(FOUNDING_MINIMUM.share * total));

    // 100 Boids: the count of Boids is the larger term.
    const fewer = 100;
    expect(FOUNDING_MINIMUM.share * fewer).toBeLessThan(FOUNDING_MINIMUM.boids);
    expect(speciesAfterACheck(fewer, minimumOf(fewer))).toBe(2);
    expect(speciesAfterACheck(fewer, minimumOf(fewer) - 1)).toBe(1);

    // 300 Boids: the share of the Species is the larger term.
    const more = 300;
    expect(FOUNDING_MINIMUM.share * more).toBeGreaterThan(FOUNDING_MINIMUM.boids);
    expect(speciesAfterACheck(more, minimumOf(more))).toBe(2);
    expect(speciesAfterACheck(more, minimumOf(more) - 1)).toBe(1);
  });

  it("pauses Speciation in both Species after a split, then resumes", () => {
    // These Boids cruise, to find the Food that keeps them alive this long. Lean regrowth keeps
    // their numbers, and the test, small.
    const { cruiseSpeed } = PLAIN_HERBIVORE_SEED;
    const world = worldOf(
      speciesOf([
        { count: 40, genome: { size: 2, cruiseSpeed } },
        { count: 40, genome: { size: 4, cruiseSpeed } },
        { count: 40, genome: { size: 13, cruiseSpeed } },
      ]),
      0.03,
      {
        environment: { mutationRate: 0, speciationThreshold: 0.03, foodRegrowthRate: 0.2 },
        foodPatches: [feast],
      },
    );

    // The size-13 group splits off at the first check, the furthest from the rest.
    world.advance(SPECIATION_CHECK_TICKS);
    expect(world.snapshot().species).toHaveLength(2);
    expect(boidsOf(world.snapshot(), 1).every((boid) => boid.genome.size === 13)).toBe(true);

    // The Speciation pause: a minute at normal speed, past which the next check falls.
    world.advance(SPECIATION_PAUSE_TICKS - SPECIATION_CHECK_TICKS);
    expect(world.snapshot().species).toHaveLength(2);

    world.advance(2 * SPECIATION_CHECK_TICKS);
    const snapshot = world.snapshot();
    expect(snapshot.species).toHaveLength(3);
    expect(snapshot.species[2]?.parentSpeciesId).toBe(0);
    const sizesOf = (speciesId: number) =>
      new Set(boidsOf(snapshot, speciesId).map((boid) => boid.genome.size));
    expect(sizesOf(0).size).toBe(1);
    expect(sizesOf(2).size).toBe(1);
    expect(new Set([...sizesOf(0), ...sizesOf(2)])).toEqual(new Set([2, 4]));
  });

  describe("after a split, as both Species live on", () => {
    // These Boids cruise, to find the Food that lets them reproduce; lean regrowth keeps their
    // numbers, and the test, small, and starves some. Their peaks differ only in Player Attitude,
    // which nothing steers by while the Player is away, so every peak lives alike.
    const { cruiseSpeed } = PLAIN_HERBIVORE_SEED;
    const peakAt = (count: number, playerAttitude: number): Peak => ({
      count,
      genome: { playerAttitude, cruiseSpeed },
    });
    const livingOn = (peaks: readonly Peak[], threshold: number, energyShare = 1) =>
      worldOf(
        speciesOf(peaks).map((boid) => ({ ...boid, energy: energyShare * (boid.energy ?? 0) })),
        threshold,
        {
          environment: { mutationRate: 0, speciationThreshold: threshold, foodRegrowthRate: 0.2 },
          foodPatches: [feast],
        },
      );
    const isChild = (boid: WorldSnapshot["boids"][number]) => boid.lineageDepth > 0;

    it("a Child belongs to its parent's new Species, and each Species' population is its Boids", () => {
      const placed = 100;
      const split = peakAt(2 * FOUNDING_MINIMUM.boids, 4);
      // Half the usual Energy, so no Boid reproduces before the split.
      const world = livingOn([peakAt(placed - split.count, -4), split], 0.05, 0.5);

      world.advance(SPECIATION_CHECK_TICKS);
      const atSplit = world.snapshot();
      expect(atSplit.species).toHaveLength(2);
      expect(atSplit.boids.some(isChild)).toBe(false);

      // Every check up to the end of the Speciation pause, so neither Species splits again.
      const checks = SPECIATION_PAUSE_TICKS / SPECIATION_CHECK_TICKS - 1;
      for (let k = 0; k < checks; k++) {
        world.advance(SPECIATION_CHECK_TICKS);
        const snapshot = world.snapshot();
        expect(snapshot.species).toHaveLength(2);
        for (const entry of snapshot.species) {
          expect(entry.population).toBe(boidsOf(snapshot, entry.id).length);
        }
        // No Mutation, so a Child has its parent's Genome: the peak it was born to tells its Species.
        for (const boid of snapshot.boids) {
          expect(boid.speciesId).toBe(
            boid.genome.playerAttitude === split.genome.playerAttitude ? 1 : 0,
          );
        }
      }

      const end = world.snapshot();
      expect(boidsOf(end, 1).some(isChild)).toBe(true);
      expect(boidsOf(end, 0).some(isChild)).toBe(true);
      // Some of the placed Boids have died.
      expect(end.boids.filter((boid) => !isChild(boid)).length).toBeLessThan(placed);
    });

    it("a new Species with two peaks of its own waits out its Speciation pause before it splits", () => {
      // Each of its peaks is twice the founding minimum, so either could found a Species.
      const near = peakAt(2 * FOUNDING_MINIMUM.boids, 3);
      const far = peakAt(2 * FOUNDING_MINIMUM.boids, 5);
      // Far enough apart to split, once checked.
      const threshold = divergence(wholeGenome(near.genome), wholeGenome(far.genome)) / 2;
      const world = livingOn([peakAt(8 * FOUNDING_MINIMUM.boids, -4), near, far], threshold);

      // Both of its peaks split off together at the first check, far from the parent's.
      world.advance(SPECIATION_CHECK_TICKS);
      const atSplit = world.snapshot();
      expect(atSplit.species).toHaveLength(2);
      expect(new Set(boidsOf(atSplit, 1).map((boid) => boid.genome.playerAttitude))).toEqual(
        new Set([near.genome.playerAttitude, far.genome.playerAttitude]),
      );

      // Not checked again within its Speciation pause…
      world.advance(SPECIATION_PAUSE_TICKS - SPECIATION_CHECK_TICKS);
      expect(world.snapshot().species).toHaveLength(2);

      // …and split at a check past it.
      world.advance(2 * SPECIATION_CHECK_TICKS);
      const snapshot = world.snapshot();
      expect(snapshot.species).toHaveLength(3);
      expect(snapshot.species[2]?.parentSpeciesId).toBe(1);
    });
  });

  it("never founds a Species past the most living Species, even when two could split at once", () => {
    // Species 1 and 3 each have two peaks; every other Species has a single Boid.
    const worldWith = (speciesCount: number) => {
      const species = Array.from({ length: speciesCount }, (_, id) => ({
        name: `Species ${id}`,
        colour: "#ff8a7a",
      }));
      const boids = species.flatMap((_, id) =>
        speciesOf(id === 1 || id === 3 ? TWO_PEAKS : [{ count: 1, genome: {} }], id, 50 + 100 * id),
      );
      const world = worldOf(boids, 0.05, { species });
      world.advance(SPECIATION_CHECK_TICKS);
      return world.snapshot();
    };

    const belowTheMost = worldWith(MAX_LIVING_SPECIES - 1);
    expect(livingSpeciesOf(belowTheMost)).toHaveLength(MAX_LIVING_SPECIES);
    expect(belowTheMost.species.at(-1)?.parentSpeciesId).toBe(1);
    expect(belowTheMost.species[3]?.population).toBe(50);

    const atTheMost = worldWith(MAX_LIVING_SPECIES);
    expect(atTheMost.species).toHaveLength(MAX_LIVING_SPECIES);
  });

  it("replays a split exactly from the same Random Seed", () => {
    const run = () => {
      const world = worldOf(speciesOf(TWO_PEAKS), 0.05, {
        environment: { mutationRate: 0.05, speciationThreshold: 0.05 },
        foodPatches: [feast],
      });
      world.advance(4 * SPECIATION_CHECK_TICKS);
      const { species, boids } = world.snapshot();
      return {
        species: species.map(({ name, colour, population }) => ({ name, colour, population })),
        speciesIds: boids.map((boid) => boid.speciesId),
      };
    };

    const first = run();

    expect(first.species.length).toBeGreaterThan(1);
    expect(run()).toEqual(first);
  });

  it("gives a founded Species a colour clearly different from its parent Species', but related", () => {
    // Hex rounding can move a hue by a degree or so.
    const ROUNDING_DEGREES = 2;
    for (let randomSeed = 1; randomSeed <= 12; randomSeed++) {
      const world = worldOf(speciesOf(TWO_PEAKS), 0.05, { randomSeed });
      world.advance(SPECIATION_CHECK_TICKS);
      const founded = world.snapshot().species[1]?.colour ?? "";
      const turn = hueDistanceDegrees(founded, coral.colour);

      // Turned far enough round the colour wheel to tell apart, near enough to see they're related.
      expect(turn).toBeGreaterThan(40 - ROUNDING_DEGREES);
      expect(turn).toBeLessThan(100 + ROUNDING_DEGREES);
    }
  });

  it("starts a new Species' population history at the first sample after its founding, with its group's size", () => {
    const world = worldOf(speciesOf(TWO_PEAKS), 0.05);
    const interval = world.snapshot().populationSampleIntervalTicks;
    const end = SPECIATION_CHECK_TICKS + 2 * interval;

    world.advance(end);

    const [parent, founded] = world.snapshot().species;
    const foundedTick = founded?.foundedTick ?? NaN;
    expect(foundedTick).toBe(SPECIATION_CHECK_TICKS - 1);
    // Samples fall at ticks 0, I, 2I…; the founded Species has only those after its founding.
    const samplesIn = (from: number) =>
      Array.from({ length: end / interval + 1 }, (_, k) => k * interval).filter((t) => t >= from)
        .length;
    expect(parent?.populationHistory).toHaveLength(samplesIn(0));
    expect(founded?.populationHistory).toHaveLength(samplesIn(foundedTick + 1));
    expect(founded?.populationHistory[0]).toBe(founded?.foundingPopulation);
  });

  it("goes on counting Lineage Depth in the new Species", () => {
    const boids = speciesOf(TWO_PEAKS);
    const last = boids.length - 1;
    const reproducer = boids[last];
    if (!reproducer) throw new Error("expected Boids");
    // One Boid of the smaller peak reproduces at once, before the split.
    boids[last] = {
      ...reproducer,
      energy: 2 * massLawsOf(wholeGenome(BIG)).reproductionEnergy,
    };
    const world = worldOf(boids, 0.05);

    world.advance(SPECIATION_CHECK_TICKS);

    const snapshot = world.snapshot();
    const depths = boidsOf(snapshot, 1).map((boid) => boid.lineageDepth);
    expect(depths.filter((depth) => depth === 1)).toHaveLength(1);
    expect(snapshot.species[1]?.deepestLineageDepth).toBe(1);
    expect(snapshot.species[0]?.deepestLineageDepth).toBe(0);
  });

  it("follows a Speciation threshold change from the tick it is stamped with", () => {
    const speciesWhenStamped = (tick: number) => {
      const world = worldOf(speciesOf(TWO_PEAKS), 1);
      world.submit({ type: "setEnvironment", tick, environment: { speciationThreshold: 0.05 } });
      world.advance(SPECIATION_CHECK_TICKS);
      return world.snapshot().species.length;
    };

    // Stamped with the check's own tick, the check reads it; a tick later, it doesn't.
    expect(speciesWhenStamped(SPECIATION_CHECK_TICKS - 1)).toBe(2);
    expect(speciesWhenStamped(SPECIATION_CHECK_TICKS)).toBe(1);
  });

  it("keeps the Speciation threshold inside its bounds", () => {
    const world = createWorld(roomy);
    world.submit({ type: "setEnvironment", tick: 0, environment: { speciationThreshold: 5 } });

    world.advance(1);

    expect(world.snapshot().environment.speciationThreshold).toBe(1);
  });

  describe("a new Species and its parent Species", () => {
    // A carnivore: chases and Bites Boids its size and smaller, standing still so it stays
    // touching.
    const CHASER: Partial<Genome> = {
      sprintRating: 0,
      biteRating: 20,
      smallerAttitude: 5,
      similarAttitude: 5,
    };
    // A Boid of the parent Species' Seed, alone in a corner of the World, heading east.
    const watcher: BoidPlacement = {
      x: 200,
      y: 800,
      headingRadians: EAST,
      genome: STILL,
      energy: 0.9 * massLawsOf(wholeGenome({})).reproductionEnergy,
    };

    /**
     * The watcher one tick after the chasers split off as a new Species, the tick a Boid of Species
     * `speciesId` was Spawned `ahead` units in front of it. Every run Spawns one Boid, so all draw
     * the same random numbers.
     */
    function watcherBeside(speciesId: number, ahead: number) {
      const world = worldOf(
        [
          watcher,
          ...speciesOf([
            { count: 30, genome: {} },
            { count: 20, genome: CHASER },
          ]),
        ],
        0.05,
        { species: [{ ...coral, seed: { diet: "carnivore" } }] },
      );
      world.advance(SPECIATION_CHECK_TICKS);
      const before = world.snapshot();
      expect(before.species[1]?.parentSpeciesId).toBe(0);
      const { x, y, headingRadians } = before.boids[0] ?? watcher;
      world.submit({
        type: "spawn",
        tick: SPECIATION_CHECK_TICKS,
        speciesId,
        x: x + ahead * Math.cos(headingRadians),
        y: y + ahead * Math.sin(headingRadians),
      });
      world.advance(1);
      const boid = world.snapshot().boids[0];
      if (!boid) throw new Error("expected the watcher to live");
      return boid;
    }

    it("do not flock together", () => {
      const alone = watcherBeside(1, 600).headingRadians;

      // Just ahead of the watcher, in its Sight: only its own Species turns it.
      expect(watcherBeside(1, 15).headingRadians).toBe(alone);
      expect(watcherBeside(0, 15).headingRadians).not.toBe(alone);
    });

    it("can Bite one another", () => {
      // Touching the watcher from behind: a chaser of the new Species Bites it.
      const bitten = watcherBeside(1, -3).health;
      const untouched = watcherBeside(0, -3).health;

      expect(bitten).toBeLessThan(untouched);
    });
  });
});
