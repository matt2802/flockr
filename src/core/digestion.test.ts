import { describe, expect, it } from "vitest";
import {
  createWorld,
  gutAndDigestionOf,
  reproductionAndCapacityOf,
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
// the Food of a small Patch.
const SMALL: Partial<Genome> = { size: 2, speed: 0.5 };
const BIG: Partial<Genome> = { size: 8, speed: 0.5 };

/** A small Food Patch round the middle of the World: about a dozen Food. */
const smallPatch = { x: 500, y: 500, radius: 40 };

describe("the Gut", () => {
  it("stops a small Boid stripping a Food Patch that a big Boid strips", () => {
    // Each starts with too little Energy to reproduce in this time, however much it eats.
    function foodLeftAfter(genome: Partial<Genome>, energy: number, ticks: number): number {
      const world = createWorld({
        ...roomy,
        foodPatches: [smallPatch],
        boids: [{ x: 500, y: 500, headingRadians: EAST, genome, energy }],
      });
      expect(world.snapshot().food.length).toBeGreaterThan(8);
      world.advance(ticks);
      expect(world.snapshot().boids).toHaveLength(1);
      return world.snapshot().food.length;
    }

    expect(foodLeftAfter(BIG, 100, 300)).toBe(0);
    expect(foodLeftAfter(SMALL, 1, 300)).toBeGreaterThan(4);
  });
});

describe("Digestion", () => {
  /**
   * The Energy a Boid of `genome` placed right on a lone Food digests in its first tick: its Energy
   * against the same Boid in a World with no Food. A Food holds more than any of them digests in a
   * tick, so the Gut never runs dry.
   */
  function digestedInATick(genome: Partial<Genome>): number {
    const boid: BoidPlacement = { x: 500, y: 500, headingRadians: EAST, genome, energy: 20 };
    const conditions = { ...roomy, boids: [boid] };
    const fed = createWorld({ ...conditions, foodPatches: [{ x: 500, y: 500, radius: 0.01 }] });
    const unfed = createWorld(conditions);
    fed.advance(1);
    unfed.advance(1);
    expect(fed.snapshot().food).toHaveLength(0);
    return (fed.snapshot().boids[0]?.energy ?? NaN) - (unfed.snapshot().boids[0]?.energy ?? NaN);
  }

  it("turns what is in the Gut into Energy a little at a time", () => {
    const fed = createWorld({
      ...roomy,
      foodPatches: [{ x: 500, y: 500, radius: 0.01 }],
      boids: [{ x: 500, y: 500, headingRadians: EAST, energy: 20 }],
    });
    fed.advance(1);
    const eater = fed.snapshot().boids[0];
    // A whole Food went in, and only part of it has been digested.
    expect(eater?.gut).toBeGreaterThan(0);
    expect(eater?.gut).toBeLessThan(10);
    expect(digestedInATick({})).toBeCloseTo(10 - (eater?.gut ?? NaN), 9);
  });

  it("digests more per tick in a bigger Boid, but less than in proportion to its Mass", () => {
    const small = digestedInATick(SMALL);
    const big = digestedInATick(BIG);

    expect(small).toBeGreaterThan(0);
    expect(big).toBeGreaterThan(small);
    // The big Boid has 16 times the small one's Mass.
    expect(big).toBeLessThan(16 * small);
  });

  it("leaves Food it touches for others once its Gut is full", () => {
    // A Boid in a dense Patch, where it finds Food faster than it digests it.
    const world = createWorld({
      ...roomy,
      foodPatches: [{ x: 500, y: 500, radius: 100 }],
      boids: [{ x: 500, y: 500, headingRadians: EAST, energy: 20 }],
    });
    const { gutCapacity } = gutAndDigestionOf({ size: 4, toughness: 0 });
    // Food it touched while its Gut had no room for a whole one, tick by tick.
    let touchedUneaten = 0;
    for (let t = 0; t < 150; t++) {
      world.advance(1);
      const { boids, food } = world.snapshot();
      const boid = boids[0];
      if (!boid || boid.gut + 10 <= gutCapacity) continue;
      // Within reach of its body: its size plus a Food's radius.
      const reach = boid.genome.size + 1.5;
      touchedUneaten += food.filter((f) => Math.hypot(f.x - boid.x, f.y - boid.y) < reach).length;
    }

    expect(touchedUneaten).toBeGreaterThan(0);
  });

  it("pauses while a Boid is at its Energy Capacity, so its Gut stays full", () => {
    /** What is in the Gut of a Boid placed with `energy` on a lone Food, a tick later. */
    function gutAfterEatingWith(energy: number): number {
      const world = createWorld({
        ...roomy,
        foodPatches: [{ x: 500, y: 500, radius: 0.01 }],
        boids: [{ x: 500, y: 500, headingRadians: EAST, energy }],
      });
      world.advance(1);
      return world.snapshot().boids[0]?.gut ?? NaN;
    }
    const { energyCapacity } = reproductionAndCapacityOf({ size: 4, toughness: 0 });

    // A pure herbivore puts a whole Food's 10 Energy in its Gut.
    expect(gutAfterEatingWith(20)).toBeLessThan(10);
    expect(gutAfterEatingWith(energyCapacity + 50)).toBeCloseTo(10, 9);
  });
});

describe("Bites into the Gut", () => {
  const PREY = 0;
  const BITER = 1;
  const twoSpecies = {
    ...roomy,
    species: [
      { name: "Prey", colour: "#7fd4ff" },
      { name: "Biters", colour: "#ff7f7f" },
    ],
  } as const;
  // Slow, so the biter just behind its prey stays touching it; the prey Bites nothing back. It
  // starts short of reproducing, with more than the Bites drain in this time.
  const prey: BoidPlacement = {
    x: 500,
    y: 500,
    headingRadians: EAST,
    speciesId: PREY,
    genome: { speed: 0.2, bite: 0 },
    energy: 190,
  };
  // A hungry carnivore that chases what retreats from it, as prey fleeing ahead of it does.
  const biterGenome = { speed: 0.2, size: 4, toughness: 0, diet: 1, bite: 5, approachAttitude: -5 };
  const { gutCapacity, digestionEnergyPerTick } = gutAndDigestionOf(biterGenome);

  /**
   * The prey's Energy, and the biter's Energy counting its Gut, after each of `ticks` ticks, with the
   * biter touching its prey or far from it.
   */
  function bitingFor(ticks: number, touching: boolean) {
    const world = createWorld({
      ...twoSpecies,
      boids: [
        prey,
        {
          x: touching ? 494 : 100,
          y: touching ? 500 : 100,
          headingRadians: EAST,
          speciesId: BITER,
          genome: biterGenome,
          energy: 20,
        },
      ],
    });
    const history = [];
    for (let t = 0; t < ticks; t++) {
      world.advance(1);
      const [preyBoid, biter] = world.snapshot().boids;
      history.push({
        prey: preyBoid?.energy ?? NaN,
        biter: (biter?.energy ?? NaN) + (biter?.gut ?? NaN),
        gut: biter?.gut ?? NaN,
      });
    }
    return history;
  }

  it("drain their victim exactly as before, and a biter keeps only what its Gut has room for", () => {
    const together = bitingFor(30, true);
    const apart = bitingFor(30, false);
    const drained = (apart[29]?.prey ?? NaN) - (together[29]?.prey ?? NaN);
    const kept = (together[29]?.biter ?? NaN) - (apart[29]?.biter ?? NaN);

    // A Bite of 5 a tick for 30 ticks, far more than the biter's Gut holds.
    expect(drained).toBeCloseTo(150, 9);
    // Full, less what it has digested since this tick's Bite: Digestion runs after eating.
    expect(together[29]?.gut).toBeCloseTo(gutCapacity - digestionEnergyPerTick, 9);
    // What is in its Gut, and what it digested to make room each tick: no more.
    expect(kept).toBeCloseTo(gutCapacity - digestionEnergyPerTick + 30 * digestionEnergyPerTick, 9);
  });

  it("gain a biter whose Gut is full only the room Digestion makes, though it drains as much", () => {
    const together = bitingFor(30, true);
    const apart = bitingFor(30, false);
    // Its Gut is full by tick 20 and stays full, less what it has digested since this tick's Bite.
    expect(together[19]?.gut).toBeCloseTo(gutCapacity - digestionEnergyPerTick, 9);

    const drained = (together[19]?.prey ?? NaN) - (together[29]?.prey ?? NaN);
    const kept =
      (together[29]?.biter ?? NaN) -
      (together[19]?.biter ?? NaN) -
      ((apart[29]?.biter ?? NaN) - (apart[19]?.biter ?? NaN));
    expect(drained).toBeGreaterThan(45);
    expect(kept).toBeCloseTo(10 * digestionEnergyPerTick, 9);
    expect(kept).toBeLessThan(drained / 5);
  });
});
