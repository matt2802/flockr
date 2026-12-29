import { describe, expect, it } from "vitest";
import { sightOf } from "../../tests/seamHelpers";
import {
  createWorld,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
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

// Mass 0.25 and 4: a sixteenfold difference.
const SMALL: Partial<Genome> = { size: 2, toughnessRating: 0 };
const BIG: Partial<Genome> = { size: 8, toughnessRating: 0 };

/** A Food Patch so small that it holds a single Food, right at (500, 500). */
const loneFood = { x: 500, y: 500, radius: 0.01 };

/** A Boid of `genome` placed right on the lone Food, too hungry for even a small one to reproduce. */
function onTheFood(genome: Partial<Genome>): BoidPlacement {
  // No Toughness unless a test gives some, so a Boid's Mass is set by its size alone.
  return {
    x: 500,
    y: 500,
    headingRadians: EAST,
    genome: { toughnessRating: 0, ...genome },
    energy: 10,
  };
}

describe("Mouthfuls", () => {
  it("a small Boid takes part of a Food and leaves the rest, while a big one eats it whole", () => {
    function foodAfterOneMouthful(genome: Partial<Genome>) {
      const world = createWorld({ ...roomy, foodPatches: [loneFood], boids: [onTheFood(genome)] });
      const [grown] = world.snapshot().food;
      world.advance(1);
      return { grown, left: world.snapshot().food };
    }

    const small = foodAfterOneMouthful(SMALL);
    expect(small.grown?.energy).toBeGreaterThan(0);
    expect(small.grown?.energy).toBe(small.grown?.energyWhenGrown);
    expect(small.left).toHaveLength(1);
    expect(small.left[0]?.energy).toBeGreaterThan(0);
    expect(small.left[0]?.energy).toBeLessThan(small.grown?.energy ?? NaN);
    expect(small.left[0]?.energyWhenGrown).toBe(small.grown?.energyWhenGrown);

    expect(foodAfterOneMouthful(BIG).left).toHaveLength(0);
  });

  it("puts each Mouthful into the Gut as it is taken, in proportion to the eater's Mass", () => {
    /** What a Boid of `genome` took from the lone Food in its first tick. */
    function mouthfulOf(genome: Partial<Genome>): number {
      const world = createWorld({ ...roomy, foodPatches: [loneFood], boids: [onTheFood(genome)] });
      const grown = world.snapshot().food[0]?.energy ?? NaN;
      world.advance(1);
      return grown - (world.snapshot().food[0]?.energy ?? 0);
    }

    const small = mouthfulOf(SMALL);
    // Mass 1, four times the small Boid's.
    const plain = mouthfulOf({ size: 4 });
    expect(small).toBeGreaterThan(0);
    expect(plain).toBeCloseTo(4 * small, 9);
  });
});

describe("Eating Time", () => {
  /**
   * Places a Boid of `genome` on a lone Food, of `richness` if given, and follows its first Mouthful: what it took, and how
   * many ticks it then stood still before it took another or moved off.
   */
  function firstMouthful(genome: Partial<Genome>, richness?: number) {
    const world = createWorld({
      ...roomy,
      foodPatches: [{ ...loneFood, ...(richness !== undefined && { richness }) }],
      boids: [onTheFood(genome)],
    });
    const grown = world.snapshot().food[0]?.energy ?? NaN;
    world.advance(1);
    const eating = world.snapshot().boids[0]?.eating;
    const leftAfterFirst = world.snapshot().food[0]?.energy ?? 0;
    const { x, y } = world.snapshot().boids[0] ?? { x: NaN, y: NaN };
    let heldTicks = 0;
    for (; heldTicks < 1000; heldTicks++) {
      world.advance(1);
      const boid = world.snapshot().boids[0];
      if (boid?.x !== x || boid.y !== y) break;
      if ((world.snapshot().food[0]?.energy ?? 0) < leftAfterFirst) {
        heldTicks++;
        break;
      }
    }
    return { taken: grown - leftAfterFirst, heldTicks, eating };
  }

  /**
   * Whether a Boid of `genome` on a lone Food has moved since its first Mouthful by `ticks`, and the
   * snapshot's `eating`.
   */
  function afterEating(genome: Partial<Genome>, ticks: number) {
    const world = createWorld({ ...roomy, foodPatches: [loneFood], boids: [onTheFood(genome)] });
    world.advance(1);
    const { x, y } = world.snapshot().boids[0] ?? { x: NaN, y: NaN };
    world.advance(ticks - 1);
    const boid = world.snapshot().boids[0];
    return {
      moved: boid?.x !== x || boid.y !== y,
      eating: boid?.eating,
      foodLeft: world.snapshot().food.length,
    };
  }

  it("holds a Boid still after each Mouthful, then lets it move on once the Food is gone", () => {
    const first = firstMouthful({});
    expect(first.eating).toBe(true);
    expect(first.heldTicks).toBeGreaterThan(1);
    // A default Boid's Mouthful is half a Food, so the second finishes it.
    expect(afterEating({}, 2 * first.heldTicks)).toEqual({
      moved: false,
      eating: true,
      foodLeft: 0,
    });
    expect(afterEating({}, 2 * first.heldTicks + 3)).toEqual({
      moved: true,
      eating: false,
      foodLeft: 0,
    });
  });

  it("holds a big Boid still longer than a small one, though it takes in more per tick held", () => {
    const small = firstMouthful(SMALL);
    const big = firstMouthful(BIG);
    expect(small.heldTicks).toBeGreaterThan(0);
    expect(big.heldTicks).toBeGreaterThan(small.heldTicks);
    expect(big.taken / big.heldTicks).toBeGreaterThan(small.taken / small.heldTicks);
  });

  it("holds a Boid for the whole fixed part of its Eating Time and its share of the rest, for a part Mouthful", () => {
    const { mouthful } = massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 });
    // A Food of two Mouthfuls, and one of half a Mouthful, which it eats in one go.
    const whole = firstMouthful({}, 2 * mouthful);
    const half = firstMouthful({}, mouthful / 2);

    expect(whole.taken).toBeCloseTo(mouthful, 9);
    expect(half.taken).toBeCloseTo(mouthful / 2, 9);
    // A Mass-1 Boid's whole Eating Time stays 10 ticks: 5 fixed and 5 that scale.
    expect(Math.abs(whole.heldTicks - 10)).toBeLessThanOrEqual(1);
    expect(Math.abs(half.heldTicks - (5 + 5 / 2))).toBeLessThanOrEqual(1);
  });

  it("holds even the smallest Boid for the whole fixed part on a sliver of Food, and never for a negative time", () => {
    // The poorest Food is 0.1 of a Mass-1 Mouthful, a sliver of a big Boid's, held for the fixed part and a little more.
    const sliver = firstMouthful(BIG, 1e-6);
    expect(sliver.taken).toBeLessThan(
      0.05 * massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...BIG }).mouthful,
    );
    expect(sliver.heldTicks).toBeGreaterThanOrEqual(4);
    expect(sliver.heldTicks).toBeLessThanOrEqual(7);
    // The smallest Boid takes the poorest Food whole: a finite hold of at least the fixed part, within its whole Eating Time.
    const tiny = firstMouthful({ size: 1, toughnessRating: 0 }, 1e-6);
    expect(tiny.heldTicks).toBeGreaterThanOrEqual(4);
    expect(tiny.heldTicks).toBeLessThanOrEqual(8);
  });

  it("makes a small Boid take in less per tick held at a bush, for its Digestion, than a plain Boid", () => {
    // A rich Food the small Boid takes many Mouthfuls of: the fixed part weighs on each.
    const small = firstMouthful({ size: 2, toughnessRating: 0 }, 1000);
    const plain = firstMouthful({ toughnessRating: 0 }, 1000);
    const smallLaws = massLawsOf({ ...PLAIN_HERBIVORE_SEED, size: 2, toughnessRating: 0 });
    const plainLaws = massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 });
    expect(small.taken / small.heldTicks / smallLaws.digestionEnergyPerTick).toBeLessThan(
      plain.taken / plain.heldTicks / plainLaws.digestionEnergyPerTick,
    );
  });

  it("charges a held Boid nothing for moving", () => {
    /**
     * Energy a Boid of `genome` spends in the 3 ticks after its first Mouthful, at the movement cost
     * given, counting its Gut, which Digestion only moves into its Energy.
     */
    function spentWhileEating(genome: Partial<Genome>, movementCost: number): number {
      const world = createWorld({
        ...roomy,
        environment: { ...roomy.environment, movementCost },
        foodPatches: [loneFood],
        boids: [onTheFood(genome)],
      });
      /** Its Energy and what is in its Gut. */
      function held(): number {
        const boid = world.snapshot().boids[0];
        return (boid?.energy ?? NaN) + (boid?.gut ?? NaN);
      }
      world.advance(1);
      const before = held();
      world.advance(3);
      expect(world.snapshot().boids[0]?.eating).toBe(true);
      return before - held();
    }
    // Fast and big, so moving would cost it plenty.
    const heavy = { size: 8, sprintRating: ratingOf("sprintRating", 3) };
    expect(spentWhileEating(heavy, 5)).toBeCloseTo(spentWhileEating(heavy, 0), 9);
  });
});

describe("what an eating Boid is eating", () => {
  it("a Boid eating Food reports Food and the Food Richness it grew with, even once it has eaten it all, and nothing once it stops", () => {
    /** A Boid of `genome` on a lone Food of `richness`, after `ticks` ticks. */
    function boidAfter(genome: Partial<Genome>, richness: number, ticks: number) {
      const world = createWorld({
        ...roomy,
        foodPatches: [{ ...loneFood, richness }],
        boids: [onTheFood(genome)],
      });
      world.advance(ticks);
      return { boid: world.snapshot().boids[0], foodLeft: world.snapshot().food.length };
    }

    // A small Boid takes part of a rich Food.
    expect(boidAfter(SMALL, 100, 1).boid?.eatingWhat).toEqual({ type: "food", richness: 100 });
    // A big Boid eats a poor Food whole, and still says what it was while it is held.
    const big = boidAfter(BIG, 5, 1);
    expect(big.foodLeft).toBe(0);
    expect(big.boid?.eatingWhat).toEqual({ type: "food", richness: 5 });

    // Before it touches the Food, and once its Eating Time is over with none left.
    expect(boidAfter(BIG, 5, 0).boid?.eatingWhat).toBeNull();
    const done = boidAfter(BIG, 5, 30).boid;
    expect(done?.eating).toBe(false);
    expect(done?.eatingWhat).toBeNull();
  });
});

describe("a Bite on an eating Boid", () => {
  const GRAZERS = 0;
  const BITERS = 1;
  const twoSpecies = {
    ...roomy,
    species: [
      { name: "Grazers", colour: "#7fd4ff" },
      { name: "Biters", colour: "#ff7f7f" },
    ],
  } as const;
  // Bigger than the grazer, so its smaller Attitude makes it chase it, and slow, so it stays touching
  // the grazer it starts just behind. It ignores Food.
  const BITER: Partial<Genome> = {
    size: 6,
    sprintRating: 0,
    smallerAttitude: 5,
    smallFoodAttitude: 0,
    richFoodAttitude: 0,
  };

  /**
   * A grazer of `genome` placed on a lone Food, with or without a biter of `biterGenome` touching it
   * from behind: whether the grazer moved on the tick after its first Mouthful, and its Gut then.
   */
  function grazerAfterAMouthful(genome: Partial<Genome>, biterGenome: Partial<Genome> | null) {
    const world = createWorld({
      ...twoSpecies,
      foodPatches: [loneFood],
      boids: [
        { ...onTheFood(genome), speciesId: GRAZERS },
        ...(biterGenome
          ? [{ x: 492, y: 500, headingRadians: EAST, speciesId: BITERS, genome: biterGenome }]
          : []),
      ],
    });
    const grown = world.snapshot().food[0]?.energy ?? NaN;
    world.advance(1);
    const tookAMouthful = (world.snapshot().food[0]?.energy ?? 0) < grown;
    const { x, y } = world.snapshot().boids[0] ?? { x: NaN, y: NaN };
    world.advance(1);
    const grazer = world.snapshot().boids[0];
    return { tookAMouthful, moved: grazer?.x !== x || grazer.y !== y, gut: grazer?.gut ?? NaN };
  }

  it("ends its Eating Time at once, so it moves off, keeping the Mouthful it took", () => {
    const alone = grazerAfterAMouthful({}, null);
    expect(alone.tookAMouthful).toBe(true);
    expect(alone.moved).toBe(false);

    const bitten = grazerAfterAMouthful({}, BITER);
    expect(bitten.tookAMouthful).toBe(true);
    expect(bitten.moved).toBe(true);
    expect(bitten.gut).toBeGreaterThan(0);
  });

  it("interrupts it even when its Toughness absorbs the whole Bite", () => {
    const bitten = grazerAfterAMouthful(
      { toughnessRating: 20 },
      { ...BITER, biteRating: ratingOf("biteRating", 1) },
    );
    expect(bitten.tookAMouthful).toBe(true);
    expect(bitten.moved).toBe(true);
  });
});

describe("Eating Time and hunting", () => {
  it("lets a hunter catch a faster grazer while it is eating, but not in open chase", () => {
    const GRAZERS = 0;
    const HUNTERS = 1;
    /** The closest the hunter came to the grazer, edge to edge, chasing it towards `foodPatches`. */
    function closestApproach(foodPatches: { x: number; y: number; radius: number }[]): number {
      const world = createWorld({
        ...roomy,
        width: 2000,
        species: [
          { name: "Grazers", colour: "#7fd4ff" },
          { name: "Hunters", colour: "#ff8a7a" },
        ],
        foodPatches,
        boids: [
          // A default herbivore, half as fast again as its hunter.
          { x: 300, y: 500, headingRadians: EAST, speciesId: GRAZERS },
          {
            x: 260,
            y: 500,
            headingRadians: EAST,
            speciesId: HUNTERS,
            // Chases what is smaller than itself, seeing far ahead, and ignores Food.
            genome: {
              sprintRating: ratingOf("sprintRating", 1),
              size: 5,
              diet: 1,
              smallerAttitude: 5,
              smallFoodAttitude: 0,
              richFoodAttitude: 0,
              ...sightOf(100, Math.PI / 2),
            },
          },
        ],
      });
      let closest = Infinity;
      for (let t = 0; t < 400; t++) {
        world.advance(1);
        const [grazer, hunter] = world.snapshot().boids;
        if (!grazer || !hunter) break;
        const gap = Math.hypot(grazer.x - hunter.x, grazer.y - hunter.y) - 4 - 5;
        closest = Math.min(closest, gap);
      }
      return closest;
    }

    expect(closestApproach([])).toBeGreaterThan(20);
    // A Food Patch in the grazer's way, big enough that it is still eating when the hunter arrives.
    expect(closestApproach([{ x: 450, y: 500, radius: 50 }])).toBeLessThanOrEqual(0);
  });
});
