import { describe, expect, it } from "vitest";
import { createWorld, type BoidPlacement, type Genome } from ".";

const EAST = 0;

// A roomy walled World where Food never regrows, so every Food gone is one a Boid ate.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  environment: { foodRegrowthRate: 0, mutationRate: 0 },
} as const;

// Mass 0.25 and 4: a sixteenfold difference.
const SMALL: Partial<Genome> = { size: 2 };
const BIG: Partial<Genome> = { size: 8 };

/** A Food Patch so small that it holds a single Food, right at (500, 500). */
const loneFood = { x: 500, y: 500, radius: 0.01 };

/** A Boid of `genome` placed right on the lone Food, too hungry for even a small one to reproduce. */
function onTheFood(genome: Partial<Genome>): BoidPlacement {
  return { x: 500, y: 500, headingRadians: EAST, genome, energy: 10 };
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
   * Places a Boid of `genome` on a lone Food and follows its first Mouthful: what it took, and how
   * many ticks it then stood still before it took another or moved off.
   */
  function firstMouthful(genome: Partial<Genome>) {
    const world = createWorld({ ...roomy, foodPatches: [loneFood], boids: [onTheFood(genome)] });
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
    const heavy = { size: 8, speed: 3 };
    expect(spentWhileEating(heavy, 5)).toBeCloseTo(spentWhileEating(heavy, 0), 9);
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
  // Bigger than the grazer, so its size Attitude makes it chase it, and slow, so it stays touching
  // the grazer it starts just behind. It ignores Food.
  const BITER: Partial<Genome> = { size: 6, speed: 0.2, sizeAttitude: -5, foodAttitude: 0 };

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
    const bitten = grazerAfterAMouthful({ toughness: 10 }, { ...BITER, bite: 1 });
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
              speed: 1,
              size: 5,
              diet: 1,
              sizeAttitude: -5,
              foodAttitude: 0,
              sightRange: 100,
              sightConeWidthRadians: Math.PI / 2,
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

describe("Eating Time and size", () => {
  it("shrinks a fast, small Boid's lead over a slow, big one in Energy from a Food Patch", () => {
    const FLIES = 0;
    const GRAZERS = 1;
    // Mass 0.56 at twice the speed, against Mass 2.25.
    const FLY: Partial<Genome> = { speed: 3, size: 3 };
    const GRAZER: Partial<Genome> = { speed: 1, size: 6 };

    /** Energy each Species gained from a Food Patch in `randomSeed`'s run, counting Guts. */
    function gains(randomSeed: number): [number, number] {
      const boids: BoidPlacement[] = [];
      for (let n = 0; n < 6; n++) {
        const y = 440 + n * 20;
        boids.push({ x: 500, y, headingRadians: EAST, speciesId: FLIES, genome: FLY, energy: 20 });
        boids.push({
          x: 500,
          y: y + 10,
          headingRadians: EAST,
          speciesId: GRAZERS,
          genome: GRAZER,
          energy: 20,
        });
      }
      const conditions = {
        ...roomy,
        randomSeed,
        species: [
          { name: "Flies", colour: "#ffffff" },
          { name: "Grazers", colour: "#7fd4ff" },
        ],
        boids,
        environment: { foodRegrowthRate: 2, mutationRate: 0 },
      };
      const fed = createWorld({ ...conditions, foodPatches: [{ x: 500, y: 500, radius: 120 }] });
      const unfed = createWorld(conditions);
      fed.advance(600);
      unfed.advance(600);
      /** What the Boids of `speciesId` hold in `world`, in Energy and in their Guts. */
      const held = (world: typeof fed, speciesId: number) =>
        world
          .snapshot()
          .boids.filter((boid) => boid.speciesId === speciesId)
          .reduce((total, boid) => total + boid.energy + boid.gut, 0);
      return [held(fed, FLIES) - held(unfed, FLIES), held(fed, GRAZERS) - held(unfed, GRAZERS)];
    }

    let flies = 0;
    let grazers = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const [fromFlies, fromGrazers] = gains(seed);
      flies += fromFlies;
      grazers += fromGrazers;
    }
    // Before Eating Time and the Gut, when touching Food ate it whole, the flies gained 1.33 times
    // what the grazers did over these runs.
    expect(flies / grazers).toBeLessThan(1.1);
  });
});
