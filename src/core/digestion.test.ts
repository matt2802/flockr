import { describe, expect, it } from "vitest";
import {
  createWorld,
  FOOD_RICHNESS_BOUNDS,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  TRAIT_BOUNDS,
  type BoidPlacement,
  type Genome,
} from ".";

const EAST = 0;

// A roomy walled World where Food never regrows, so every Food gone is one a Boid ate.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  environment: { foodRegrowthRate: 0, mutationRate: 0 },
} as const;

// Mass 0.25 and 4: a sixteenfold difference. Slow, so each turns tightly enough to keep finding
// the Food of a small Patch. Each cruises at its full Sprint speed, as every Boid moved before
// cruising.
const SLOW_SPEED_RATING = ratingOf("sprintRating", 0.5);
const SMALL: Partial<Genome> = {
  size: 2,
  toughnessRating: 0,
  sprintRating: SLOW_SPEED_RATING,
  cruiseSpeed: 1,
};
const BIG: Partial<Genome> = {
  size: 8,
  toughnessRating: 0,
  sprintRating: SLOW_SPEED_RATING,
  cruiseSpeed: 1,
};
// Sight all round: every Sight shape at its widest.
const ALL_ROUND = 1;

/** A small, poor Food Patch round the middle of the World: about a dozen Food. */
const smallPatch = { x: 500, y: 500, radius: 40, richness: 10 };

describe("the Gut", () => {
  it("stops a small Boid stripping a Food Patch that a big Boid strips in the same time", () => {
    // Each starts with too little Energy to reproduce in its time, however much it eats.
    function foodLeftAfter(genome: Partial<Genome>): number {
      const world = createWorld({
        ...roomy,
        foodPatches: [smallPatch],
        boids: [{ x: 500, y: 500, headingRadians: EAST, genome, energy: 1 }],
      });
      expect(world.snapshot().food).toHaveLength(12);
      world.advance(400);
      expect(world.snapshot().boids).toHaveLength(1);
      return world.snapshot().food.length;
    }

    expect(foodLeftAfter(BIG)).toBe(0);
    // Sated after a few Mouthfuls, it spends most of its time digesting: it eats under a third. Its
    // Sight and Bite at the top of their Ratings make it pay enough Power to live that it doesn't
    // reproduce while this runs, and change nothing of its Gut.
    expect(foodLeftAfter({ ...SMALL, sightRating: 20, biteRating: 20 })).toBeGreaterThan(8);
  });
});

describe("Gut fill", () => {
  it("is 0 for an empty Gut, and what the Gut holds as a part of its capacity once it has eaten", () => {
    const genome = { size: 8, toughnessRating: 0 };
    const world = createWorld({
      ...roomy,
      foodPatches: [{ x: 500, y: 500, radius: 0.01, richness: FOOD_RICHNESS_BOUNDS.max }],
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome, energy: 20 }],
    });
    expect(world.snapshot().boids[0]?.gutFill).toBe(0);

    world.advance(1);
    const eater = world.snapshot().boids[0];
    const { gutCapacity } = massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...genome });
    expect(eater?.gut).toBeGreaterThan(0);
    expect(eater?.gutFill).toBeCloseTo((eater?.gut ?? NaN) / gutCapacity, 12);
  });
});

describe("Sated", () => {
  // The Gut's one rule allows a hair of rounding; a Gut this close to room for a whole Mouthful is
  // left out of the checks below.
  const NEAR_EDGE = 1e-6;

  it("a generalist with room for what it keeps of a Mouthful, but not a whole one, is Sated and takes no Mouthful", () => {
    // A tiny, slow generalist on a pile of the richest Food, which keeps about half of each
    // Mouthful by its Diet. It sees all round, so it circles back to the pile once it has room
    // again. It starts hungry, and is followed only until it reproduces, so it eats alone.
    const generalist = {
      size: 1.5,
      toughnessRating: 0,
      sprintRating: 0,
      sightShape: ALL_ROUND,
      diet: 0.3,
    };
    const world = createWorld({
      ...roomy,
      foodPatches: Array.from({ length: 5 }, () => ({
        x: 500,
        y: 500,
        radius: 0.01,
        richness: FOOD_RICHNESS_BOUNDS.max,
      })),
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome: generalist, energy: 1 }],
    });
    const { gutCapacity, mouthful } = massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...generalist });
    const foodEnergy = () => world.snapshot().food.reduce((total, food) => total + food.energy, 0);

    let mouthfuls = 0;
    let withRoomForWhatItKeepsOnly = 0;
    for (let t = 0; t < 1000; t++) {
      const before = world.snapshot();
      const boid = before.boids[0];
      const foodBefore = foodEnergy();
      world.advance(1);
      if (world.snapshot().boids.length > 1 || boid === undefined) break;
      const tookAMouthful = foodBefore - foodEnergy() > 1e-9;
      if (tookAMouthful) mouthfuls++;
      if (before.tallies.foodTaken === 0) continue;
      // What it keeps of each Mouthful by its Diet, from what it has eaten so far.
      const kept = (mouthful * before.tallies.foodKept) / before.tallies.foodTaken;
      const room = gutCapacity - boid.gut;
      if (room >= kept && room < mouthful - NEAR_EDGE) {
        withRoomForWhatItKeepsOnly++;
        expect(boid.sated).toBe(true);
        expect(tookAMouthful).toBe(false);
      }
    }
    expect(mouthfuls).toBeGreaterThan(3);
    expect(withRoomForWhatItKeepsOnly).toBeGreaterThan(10);
  });

  it("a generalist is Sated by the same test whatever it eats: no room for a whole Mouthful", () => {
    // Tiny, slow generalists, each followed as the first Boid. One eats only Food, from a pile of
    // the richest; the other only Carcasses, from the Carcass of a big Boid of another Species,
    // which dies of its wounds on the first tick and lasts far longer than the run. Each keeps a
    // different part of what it takes by its Diet: the Carcass eater only about a fifth, so it
    // fills slowly, and may reproduce first.
    const generalist = {
      size: 1.5,
      toughnessRating: 0,
      sprintRating: 0,
      sightShape: ALL_ROUND,
      diet: 0.45,
    };
    const eatsFood = { ...generalist, carcassAttitude: 0 };
    const eatsCarcasses = {
      ...generalist,
      smallFoodAttitude: 0,
      richFoodAttitude: 0,
      carcassAttitude: 1,
    };
    const foodWorld = createWorld({
      ...roomy,
      foodPatches: Array.from({ length: 5 }, () => ({
        x: 500,
        y: 500,
        radius: 0.01,
        richness: FOOD_RICHNESS_BOUNDS.max,
      })),
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome: eatsFood, energy: 1 }],
    });
    const carcassWorld = createWorld({
      ...roomy,
      environment: { ...roomy.environment, carcassFadeTicks: 18000 },
      species: [
        { name: "Prey", colour: "#ff8a7a" },
        { name: "Scavenger", colour: "#7fd4ff" },
      ],
      boids: [
        { x: 500, y: 500, headingRadians: EAST, genome: { size: 15 }, health: 0 },
        { x: 500, y: 500, headingRadians: EAST, speciesId: 1, genome: eatsCarcasses, energy: 1 },
      ],
    });
    carcassWorld.advance(1);
    expect(carcassWorld.snapshot().carcasses).toHaveLength(1);
    const { gutCapacity, mouthful } = massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...generalist });

    for (const world of [foodWorld, carcassWorld]) {
      const speciesId = world.snapshot().boids[0]?.speciesId;
      let mouthfuls = 0;
      let satedTicks = 0;
      for (let t = 0; t < 3000 && satedTicks <= 10; t++) {
        const before = world.snapshot().boids[0];
        world.advance(1);
        const after = world.snapshot().boids[0];
        if (before === undefined || after === undefined) break;
        expect(after.speciesId).toBe(speciesId);
        // A Mouthful keeps far more than a tick digests, so it is a tick its Gut grows.
        const tookAMouthful = after.gut > before.gut;
        if (tookAMouthful) mouthfuls++;
        if (before.sated) satedTicks++;
        if (before.sated) expect(tookAMouthful).toBe(false);
        const room = gutCapacity - before.gut;
        if (Math.abs(room - mouthful) > NEAR_EDGE) expect(before.sated).toBe(room < mouthful);
      }
      expect(mouthfuls).toBeGreaterThan(3);
      expect(satedTicks).toBeGreaterThan(10);
    }
  });
});

describe("Digestion", () => {
  /**
   * The Energy a Boid of `genome` placed right on a lone Food digests in its first tick: its Energy
   * against the same Boid in a World with no Food. Each one's Mouthful holds more than it digests
   * in a tick, so the Gut never runs dry. Too hungry for even the small Boid to reproduce.
   */
  function digestedInATick(genome: Partial<Genome>): number {
    const boid: BoidPlacement = { x: 500, y: 500, headingRadians: EAST, genome, energy: 10 };
    const conditions = { ...roomy, boids: [boid] };
    const fed = createWorld({ ...conditions, foodPatches: [{ x: 500, y: 500, radius: 0.01 }] });
    const unfed = createWorld(conditions);
    fed.advance(1);
    unfed.advance(1);
    return (fed.snapshot().boids[0]?.energy ?? NaN) - (unfed.snapshot().boids[0]?.energy ?? NaN);
  }

  it("turns what is in the Gut into Energy a little at a time", () => {
    const fed = createWorld({
      ...roomy,
      foodPatches: [{ x: 500, y: 500, radius: 0.01 }],
      boids: [{ x: 500, y: 500, headingRadians: EAST, energy: 20 }],
    });
    const grown = fed.snapshot().food[0]?.energy ?? NaN;
    fed.advance(1);
    const eater = fed.snapshot().boids[0];
    // A pure herbivore's Mouthful went in whole, and only part of it has been digested.
    const eaten = grown - (fed.snapshot().food[0]?.energy ?? 0);
    expect(eater?.gut).toBeGreaterThan(0);
    expect(eater?.gut).toBeLessThan(eaten);
    expect(digestedInATick({})).toBeCloseTo(eaten - (eater?.gut ?? NaN), 9);
  });

  it("digests more per tick in a bigger Boid, but less than in proportion to its Mass", () => {
    const small = digestedInATick(SMALL);
    const big = digestedInATick(BIG);

    expect(small).toBeGreaterThan(0);
    expect(big).toBeGreaterThan(small);
    // The big Boid has 16 times the small one's Mass.
    expect(big).toBeLessThan(16 * small);
  });

  it("takes a Mouthful only when its Gut has room for a whole one, so a sated Boid stops eating until it has digested one", () => {
    // A tiny, slow Boid on a pile of the richest Food, where it eats far faster than it digests and
    // no Mouthful ever finds a Food too small for it. It sees all round, so it circles back to the
    // pile once it has room again. It starts hungry, and is followed only until it reproduces, so it
    // eats alone.
    const tiny = { size: 1.5, toughnessRating: 0, sprintRating: 0, sightShape: ALL_ROUND };
    const world = createWorld({
      ...roomy,
      foodPatches: Array.from({ length: 5 }, () => ({
        x: 500,
        y: 500,
        radius: 0.01,
        richness: FOOD_RICHNESS_BOUNDS.max,
      })),
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome: tiny, energy: 1 }],
    });
    const { gutCapacity, mouthful } = massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...tiny });
    const foodEnergy = () => world.snapshot().food.reduce((total, food) => total + food.energy, 0);

    let before = foodEnergy();
    world.advance(1);
    // Its first Mouthful, into an empty Gut, is a whole one.
    expect(before - foodEnergy()).toBeCloseTo(mouthful, 9);

    let gutBefore = world.snapshot().boids[0]?.gut ?? NaN;
    let eaten = mouthful;
    let satedAndNotEating = 0;
    for (let t = 0; t < 600; t++) {
      before = foodEnergy();
      world.advance(1);
      if (world.snapshot().boids.length > 1) break;
      const taken = before - foodEnergy();
      const boid = world.snapshot().boids[0];
      if (taken > 1e-9) {
        // Never part of one: each Mouthful is whole, and went into a Gut with room for all of it.
        expect(taken).toBeCloseTo(mouthful, 9);
        expect(gutBefore + taken).toBeLessThanOrEqual(gutCapacity + 1e-9);
        eaten += taken;
      }
      if (gutBefore > gutCapacity - mouthful && boid?.eating === false) satedAndNotEating++;
      gutBefore = boid?.gut ?? NaN;
    }
    // It filled its Gut, stopped eating for a while, and ate again once it had digested.
    expect(satedAndNotEating).toBeGreaterThan(10);
    expect(eaten).toBeGreaterThan(gutCapacity + mouthful);
  });

  it("pauses while a Boid is at its Energy Capacity, so its Gut stays full", () => {
    /**
     * What is in the Gut of a Boid placed with `energy` on a lone Food a tick later, against what it
     * ate.
     */
    function gutAfterEatingWith(energy: number): { gut: number; eaten: number } {
      const world = createWorld({
        ...roomy,
        foodPatches: [{ x: 500, y: 500, radius: 0.01 }],
        boids: [{ x: 500, y: 500, headingRadians: EAST, energy }],
      });
      const grown = world.snapshot().food[0]?.energy ?? NaN;
      world.advance(1);
      return {
        gut: world.snapshot().boids[0]?.gut ?? NaN,
        eaten: grown - (world.snapshot().food[0]?.energy ?? 0),
      };
    }
    const { energyCapacity } = massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 });

    // A pure herbivore puts all it eats in its Gut.
    const hungry = gutAfterEatingWith(20);
    expect(hungry.gut).toBeLessThan(hungry.eaten);
    const sated = gutAfterEatingWith(energyCapacity + 50);
    expect(sated.eaten).toBeGreaterThan(0);
    expect(sated.gut).toBeCloseTo(sated.eaten, 9);
  });
});

describe("the foraging design quantities", () => {
  /** A pile of `count` Food of `richness` right at (500, 500). */
  function pileOfFood(count: number, richness?: number) {
    return Array.from({ length: count }, () => ({
      x: 500,
      y: 500,
      radius: 0.01,
      ...(richness !== undefined && { richness }),
    }));
  }

  it("are scaled from the Upkeep the World charges a Boid of Mass 1, whatever shape Upkeep takes", () => {
    // The default Seed's size and speed with no Toughness: Mass 1, the Boid the foraging rates are
    // scaled from. The Power its Toughness Rating gave is made up in Bite, which adds no Mass, so its
    // Power is a plain Boid's 100. It cruises at its full Sprint speed, the speed those rates are
    // scaled at.
    const massOne = { toughnessRating: 0, biteRating: 10 * 2 ** (2 / 3), cruiseSpeed: 1 };
    expect(massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...massOne }).mass).toBe(1);
    const world = createWorld({
      ...roomy,
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome: massOne, energy: 10 }],
    });
    expect(world.snapshot().boids[0]?.power).toBeCloseTo(100, 9);
    world.advance(1);
    const upkeep = 10 - (world.snapshot().boids[0]?.energy ?? NaN);

    // Its Digestion is the design's multiple of that Upkeep, to the last few digits, so a reference
    // worked out apart from what the World charges fails here as soon as the two differ.
    const { digestionEnergyPerTick } = massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...massOne });
    expect(digestionEnergyPerTick / upkeep).toBeCloseTo(3, 9);
  });

  it("fill a default Boid's Gut several times faster while it eats than Digestion empties it once it stops", () => {
    const world = createWorld({
      ...roomy,
      foodPatches: pileOfFood(20),
      // Hungry enough that Digestion never pauses and it doesn't reproduce while this runs.
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome: { toughnessRating: 0 }, energy: 20 }],
    });
    const { gutCapacity, digestionEnergyPerTick } = massLawsOf({
      ...PLAIN_HERBIVORE_SEED,
      toughnessRating: 0,
    });
    const gut = () => world.snapshot().boids[0]?.gut ?? NaN;

    // It eats only while its Gut has room for a whole Mouthful, a fifth of it, so it fills to
    // four fifths before it has to stop.
    const filled = 0.75;
    let fillTicks = 0;
    while (gut() < filled * gutCapacity && fillTicks < 1000) {
      world.advance(1);
      fillTicks++;
    }

    world.submit({ type: "eraseFoodPatches", tick: fillTicks, x: 500, y: 500, radius: 10 });
    const full = gut();
    let emptyTicks = 0;
    while (gut() > 0 && emptyTicks < 5000) {
      world.advance(1);
      emptyTicks++;
    }
    // With nothing to eat, Digestion empties it at its rate, tick after tick.
    expect(emptyTicks).toBeCloseTo(full / digestionEnergyPerTick, -1);
    // Eating fills it, against that same Digestion, in a fraction of the time.
    expect(fillTicks).toBeGreaterThan(0);
    expect(fillTicks).toBeLessThan(emptyTicks / 4);
  });

  it("let a small Boid with modest Sight and Bite digest at least twice its Upkeep", () => {
    // Size 2 with no Toughness, a quarter of the Mass of a default-sized Boid with none, with the default Sight and half its Bite: small
    // Boids are cheap to keep alive, so being small costs being eaten, not starving.
    const small = { size: 2, toughnessRating: 0, biteRating: ratingOf("biteRating", 0.5) };
    const world = createWorld({
      ...roomy,
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome: small, energy: 10 }],
    });
    world.advance(1);
    const upkeep = 10 - (world.snapshot().boids[0]?.energy ?? NaN);

    expect(upkeep).toBeGreaterThan(0);
    expect(
      massLawsOf({ ...PLAIN_HERBIVORE_SEED, size: 2, toughnessRating: 0 }).digestionEnergyPerTick,
    ).toBeGreaterThan(2 * upkeep);
  });

  it("take in several times what Digestion moves while eating, at every Mass the Traits allow", () => {
    const { size, toughnessRating } = TRAIT_BOUNDS;
    const lightest = { size: size.min, toughnessRating: toughnessRating.min };
    const heaviest = { size: size.max, toughnessRating: toughnessRating.max };
    for (const genome of [lightest, { size: 4, toughnessRating: 0 }, heaviest]) {
      // On the richest Food there is, so that even the heaviest Boid's first Mouthful is whole.
      const world = createWorld({
        ...roomy,
        foodPatches: pileOfFood(1, FOOD_RICHNESS_BOUNDS.max),
        boids: [{ x: 500, y: 500, headingRadians: EAST, genome, energy: 20 }],
      });
      const foodEnergy = () => world.snapshot().food[0]?.energy ?? 0;
      const grown = foodEnergy();
      world.advance(1);
      const left = foodEnergy();
      expect(left).toBeGreaterThan(0);
      // The ticks until it takes its next Mouthful.
      let ticksPerMouthful = 0;
      for (; ticksPerMouthful < 1000 && foodEnergy() === left; ticksPerMouthful++) world.advance(1);
      const intakePerTick = (grown - left) / ticksPerMouthful;
      expect(intakePerTick).toBeGreaterThan(
        3 * massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...genome }).digestionEnergyPerTick,
      );
    }
  });
});
