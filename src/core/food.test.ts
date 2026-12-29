import { describe, expect, it } from "vitest";
import {
  createWorld,
  FOOD_BANDS,
  FOOD_RICHNESS_BOUNDS,
  foodBudgetShareOf,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  type BoidPlacement,
  type FoodPatch,
  type Genome,
  type WorldSnapshot,
} from ".";

const EAST = 0;

// A roomy walled World with no Boids, so nothing eats the Food.
const empty = { randomSeed: 1, width: 1000, height: 1000, boidCount: 0 } as const;

function foodInside(snapshot: WorldSnapshot, x: number, y: number, radius: number): number {
  return snapshot.food.filter((food) => Math.hypot(food.x - x, food.y - y) <= radius).length;
}

describe("Food Patches", () => {
  it("a painted Food Patch starts empty and regrows Food inside it up to its cap", () => {
    const world = createWorld(empty);
    world.submit({ type: "paintFoodPatch", tick: 0, x: 500, y: 500, radius: 40 });
    world.advance(1);

    const painted = world.snapshot();
    expect(painted.foodPatches).toEqual([expect.objectContaining({ x: 500, y: 500, radius: 40 })]);
    const foodCap = painted.foodPatches[0]?.foodCap ?? 0;
    expect(foodCap).toBeGreaterThan(1);
    expect(painted.food.length).toBeLessThan(foodCap);

    world.advance(10_000);
    const grown = world.snapshot();
    expect(grown.food).toHaveLength(foodCap);
    expect(foodInside(grown, 500, 500, 40)).toBe(foodCap);

    world.advance(10_000);
    expect(world.snapshot().food).toHaveLength(foodCap);
  });

  it("a Food Patch the World starts with is already full", () => {
    const world = createWorld({ ...empty, foodPatches: [{ x: 500, y: 500, radius: 40 }] });

    const { foodPatches, food } = world.snapshot();
    expect(foodPatches).toHaveLength(1);
    expect(food).toHaveLength(foodPatches[0]?.foodCap ?? NaN);
    expect(foodInside(world.snapshot(), 500, 500, 40)).toBe(food.length);
  });

  it("regrows Food at the Environment's regrowth rate", () => {
    // A big Patch and a short wait, so that even double regrowth stays well below its cap.
    function foodAfter100Ticks(foodRegrowthRate: number): number {
      const world = createWorld({ ...empty, environment: { foodRegrowthRate } });
      world.submit({ type: "paintFoodPatch", tick: 0, x: 500, y: 500, radius: 300 });
      world.advance(100);
      return world.snapshot().food.length;
    }

    const normal = foodAfter100Ticks(1);
    expect(normal).toBeGreaterThan(20);
    expect(foodAfter100Ticks(0)).toBe(0);
    expect(foodAfter100Ticks(2)).toBeGreaterThanOrEqual(2 * normal - 1);
    expect(foodAfter100Ticks(2)).toBeLessThanOrEqual(2 * normal + 1);
  });

  it("changes regrowth from the tick a setEnvironment action is stamped with", () => {
    const world = createWorld({ ...empty, environment: { foodRegrowthRate: 0 } });
    world.submit({ type: "paintFoodPatch", tick: 0, x: 500, y: 500, radius: 200 });
    world.submit({ type: "setEnvironment", tick: 100, environment: { foodRegrowthRate: 1 } });

    world.advance(100);
    expect(world.snapshot().food).toHaveLength(0);
    world.advance(100);
    expect(world.snapshot().food.length).toBeGreaterThan(0);
  });

  it("grows no Food inside an Obstacle or outside the World", () => {
    const world = createWorld({ ...empty, obstacles: [{ x: 500, y: 500, radius: 30 }] });
    world.submit({ type: "paintFoodPatch", tick: 0, x: 500, y: 500, radius: 60 });
    world.submit({ type: "paintFoodPatch", tick: 0, x: 0, y: 0, radius: 60 });
    world.advance(5_000);

    const { food } = world.snapshot();
    expect(food.length).toBeGreaterThan(0);
    for (const { x, y } of food) {
      expect(Math.hypot(x - 500, y - 500)).toBeGreaterThanOrEqual(30);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
    }
  });

  it("erasing removes every Food Patch the brush touches, with its Food", () => {
    const world = createWorld(empty);
    world.submit({ type: "paintFoodPatch", tick: 0, x: 200, y: 200, radius: 40 });
    world.submit({ type: "paintFoodPatch", tick: 0, x: 800, y: 800, radius: 40 });
    world.advance(2_000);
    world.submit({ type: "eraseFoodPatches", tick: 2_000, x: 250, y: 200, radius: 20 });
    world.advance(1);

    const { foodPatches, food } = world.snapshot();
    expect(foodPatches).toEqual([expect.objectContaining({ x: 800, y: 800 })]);
    expect(food.length).toBeGreaterThan(0);
    expect(foodInside(world.snapshot(), 200, 200, 40)).toBe(0);
    expect(foodInside(world.snapshot(), 800, 800, 40)).toBe(food.length);
  });
});

describe("eating Food", () => {
  // One Boid in the middle of a big, full Food Patch that doesn't regrow, so every Food it gains
  // Energy from is one it ate. It starts with little Energy and the run is short, so that eating
  // doesn't take it to the Reproduction threshold.
  function energyGainedFromFood(genome: Partial<Genome>, ticks = 150): number {
    const boid: BoidPlacement = { x: 500, y: 500, headingRadians: EAST, genome, energy: 20 };
    // Moving is free, so that standing still to eat saves the eater nothing.
    const conditions = {
      ...empty,
      boids: [boid],
      environment: { foodRegrowthRate: 0, movementCost: 0 },
    };
    const fed = createWorld({ ...conditions, foodPatches: [{ x: 500, y: 500, radius: 150 }] });
    const unfed = createWorld(conditions);
    fed.advance(ticks);
    unfed.advance(ticks);
    // Counting what is still in its Gut, waiting to be digested.
    const eater = fed.snapshot().boids[0];
    const fedEnergy = (eater?.energy ?? NaN) + (eater?.gut ?? NaN);
    return fedEnergy - (unfed.snapshot().boids[0]?.energy ?? NaN);
  }

  it("a herbivore-Diet Boid gains Energy from the Food it touches, and the Food is gone", () => {
    const world = createWorld({
      ...empty,
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome: { diet: 0 } }],
      foodPatches: [{ x: 500, y: 500, radius: 150 }],
      environment: { foodRegrowthRate: 0 },
    });
    const foodAtStart = world.snapshot().food.length;
    world.advance(600);

    expect(world.snapshot().food.length).toBeLessThan(foodAtStart);
    expect(energyGainedFromFood({ diet: 0 })).toBeGreaterThan(0);
  });

  it("a carnivore-Diet Boid gains no Energy from Food", () => {
    expect(energyGainedFromFood({ diet: 1 })).toBeCloseTo(0, 9);
  });

  it("a generalist gains less than half the Energy from Food that a herbivore does", () => {
    // Diet steers nothing here, so both Boids take the same path and eat the same Food.
    const herbivore = energyGainedFromFood({ diet: 0 });
    const generalist = energyGainedFromFood({ diet: 0.5 });
    const leaningHerbivore = energyGainedFromFood({ diet: 0.25 });
    expect(generalist).toBeGreaterThan(0);
    expect(generalist).toBeLessThan(herbivore / 2);
    expect(leaningHerbivore).toBeGreaterThan(generalist);
    expect(leaningHerbivore).toBeLessThan(herbivore);
  });

  it("a Boid that doesn't chase Food leaves it uneaten", () => {
    expect(
      energyGainedFromFood({ diet: 0, smallFoodAttitude: 0, richFoodAttitude: 0 }),
    ).toBeCloseTo(0, 9);
  });

  it("Boids taking more of one Food than is left share it in proportion to their Mouthfuls, whatever order they were placed in", () => {
    // Slow Boids either side of a single Food of 20 Energy, both touching it from the first tick:
    // Mass 1, whose Mouthful is less than the Food, and Mass 4, whose Mouthful is more, so capped
    // at all there is.
    const west: BoidPlacement = {
      x: 497,
      y: 500,
      headingRadians: EAST,
      genome: { sprintRating: 0, diet: 0, size: 4 },
    };
    const east: BoidPlacement = {
      x: 503,
      y: 500,
      headingRadians: Math.PI,
      genome: { sprintRating: 0, diet: 0, size: 8 },
    };
    /** Energy each Boid gained from the Food in one tick, counting its Gut, by its x position. */
    function gains(boids: BoidPlacement[]): Map<number, number> {
      const conditions = { ...empty, boids, environment: { foodRegrowthRate: 0, movementCost: 0 } };
      const fed = createWorld({
        ...conditions,
        foodPatches: [{ x: 500, y: 500, radius: 0.01, richness: 20 }],
      });
      const unfed = createWorld(conditions);
      expect(fed.snapshot().food).toHaveLength(1);
      fed.advance(1);
      unfed.advance(1);
      const unfedBoids = unfed.snapshot().boids;
      return new Map(
        fed
          .snapshot()
          .boids.map((boid, i) => [
            Math.round(boid.x),
            boid.energy + boid.gut - (unfedBoids[i]?.energy ?? NaN),
          ]),
      );
    }

    // A pure herbivore keeps all it takes, whatever the Diet curve.
    const mouthful = gains([west]).get(497) ?? NaN;
    expect(mouthful).toBeGreaterThan(0);
    expect(mouthful).toBeLessThan(20);
    expect(gains([east]).get(503)).toBeCloseTo(20, 9);
    // Together they ask for more than the 20 there is.
    const asked = mouthful + 20;
    for (const together of [gains([west, east]), gains([east, west])]) {
      expect(together.get(497)).toBeCloseTo((20 * mouthful) / asked, 9);
      expect(together.get(503)).toBeCloseTo((20 * 20) / asked, 9);
    }
  });
});

describe("Attitude towards Food", () => {
  // A Patch so small that it holds a single Food, within a couple of units of (x, y). Both Food
  // bands are `attitude`, so the Boid treats this Food by it whatever its Food Richness.
  function boidNearOneFood(foodX: number, foodY: number, attitude: number, ticks = 15) {
    const genome = { smallFoodAttitude: attitude, richFoodAttitude: attitude };
    const world = createWorld({
      ...empty,
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome }],
      foodPatches: [{ x: foodX, y: foodY, radius: 2 }],
    });
    expect(world.snapshot().food).toHaveLength(1);
    world.advance(ticks);
    const boid = world.snapshot().boids[0];
    return {
      x: boid?.x ?? NaN,
      y: boid?.y ?? NaN,
      distance: Math.hypot((boid?.x ?? NaN) - foodX, (boid?.y ?? NaN) - foodY),
    };
  }

  it("a Boid with a positive Attitude towards Food steers towards Food in its Sight", () => {
    // Ahead and off to one side, inside the default Sight range and cone.
    const ignoring = boidNearOneFood(530, 470, 0);
    const chasing = boidNearOneFood(530, 470, 2);
    expect(chasing.distance).toBeLessThan(ignoring.distance - 5);
  });

  it("a Boid with a negative Attitude towards Food steers away from Food in its Sight", () => {
    const ignoring = boidNearOneFood(530, 470, 0);
    const fleeing = boidNearOneFood(530, 470, -2);
    expect(fleeing.distance).toBeGreaterThan(ignoring.distance + 5);
  });

  it("a Boid doesn't react to Food outside its Sight", () => {
    // Straight behind it, outside the default Sight cone.
    const ignoring = boidNearOneFood(460, 500, 0);
    const chasing = boidNearOneFood(460, 500, 2);
    expect(chasing).toEqual(ignoring);
  });
});

describe("Food bands", () => {
  // A Mass 1 Boid's whole Mouthful, the plain Mouthful Food Richness is counted in: a Mouthful
  // grows in proportion to Mass.
  const plainLaws = massLawsOf(PLAIN_HERBIVORE_SEED);
  const plainMouthful = plainLaws.mouthful / plainLaws.mass;
  const crumb = 0.5 * plainMouthful;
  const bush = 10 * plainMouthful;
  // Sees far enough for the bush, in a cone wide enough for both.
  const farSight: Partial<Genome> = { sightRating: 20, sightShape: 0.2 };

  /** Where a lone Boid with `genome` ends up after `ticks`, among the given Food Patches. */
  function boidAmong(genome: Partial<Genome>, foodPatches: FoodPatch[], ticks: number) {
    const world = createWorld({
      ...empty,
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome }],
      foodPatches,
      environment: { foodRegrowthRate: 0 },
    });
    expect(world.snapshot().food).toHaveLength(foodPatches.length);
    world.advance(ticks);
    const boid = world.snapshot().boids[0];
    return { x: boid?.x ?? NaN, y: boid?.y ?? NaN };
  }

  /**
   * The Energy a slow Boid with `genome`, placed on a single Food of `richness`, gains from it over
   * `ticks`, counting its Gut: against the same Boid with no Food.
   */
  function energyGainedFromOneFood(genome: Partial<Genome>, richness: number, ticks = 20): number {
    const boid: BoidPlacement = {
      x: 500,
      y: 500,
      headingRadians: EAST,
      genome: { sprintRating: 0, diet: 0, ...genome },
    };
    const conditions = {
      ...empty,
      boids: [boid],
      environment: { foodRegrowthRate: 0, movementCost: 0 },
    };
    const fed = createWorld({
      ...conditions,
      foodPatches: [{ x: 500, y: 500, radius: 2, richness }],
    });
    const unfed = createWorld(conditions);
    expect(fed.snapshot().food).toHaveLength(1);
    fed.advance(ticks);
    unfed.advance(ticks);
    const eater = fed.snapshot().boids[0];
    const hungry = unfed.snapshot().boids[0];
    return (
      (eater?.energy ?? NaN) + (eater?.gut ?? NaN) - (hungry?.energy ?? NaN) - (hungry?.gut ?? NaN)
    );
  }

  it("heads for rich Food over nearer small Food when it flees small Food and chases rich Food", () => {
    // A single crumb 40 units ahead and a little to the right, and a single bush 80 units ahead
    // and further right. Fleeing the crumb turns the Boid away from the bush, so only heading for
    // the bush past the nearer crumb takes it there. A plain speed covers 1.5 units a tick, so it
    // takes 40 ticks to close most of the way.
    const crumbTowards = Math.PI / 9;
    const crumbAt = { x: 500 + 40 * Math.cos(crumbTowards), y: 500 + 40 * Math.sin(crumbTowards) };
    const bushAt = { x: 500 + 80 * Math.SQRT1_2, y: 500 + 80 * Math.SQRT1_2 };
    const patches: FoodPatch[] = [
      { ...crumbAt, radius: 2, richness: crumb },
      { ...bushAt, radius: 2, richness: bush },
    ];
    const distanceTo = (at: { x: number; y: number }, to: { x: number; y: number }) =>
      Math.hypot(at.x - to.x, at.y - to.y);

    // Both cruise at their full Sprint speed, as every Boid moved before cruising.
    const banded = boidAmong(
      { ...farSight, cruiseSpeed: 1, smallFoodAttitude: -2, richFoodAttitude: 2 },
      patches,
      40,
    );
    expect(distanceTo(banded, bushAt)).toBeLessThan(distanceTo(banded, crumbAt));
    // Fleeing the crumb alone doesn't take it there: the bush draws it.
    const fleeingOnly = boidAmong(
      { ...farSight, cruiseSpeed: 1, smallFoodAttitude: -2, richFoodAttitude: 0 },
      patches,
      40,
    );
    expect(distanceTo(banded, bushAt)).toBeLessThan(distanceTo(fleeingOnly, bushAt) - 10);
  });

  it("is drawn to Food between its bands' edges by a blend strictly between its small-Food and rich-Food Attitudes", () => {
    // Food of two of the Boid's own Mouthfuls: past the small band's edge, short of the rich one's.
    const between = 2 * plainLaws.mouthful;
    expect(between / plainLaws.mouthful).toBeGreaterThan(FOOD_BANDS.smallBelowMouthfuls);
    expect(between / plainLaws.mouthful).toBeLessThan(FOOD_BANDS.richAboveMouthfuls);
    // Ahead and off to one side, inside Sight, and too far to reach in the time.
    const foodAt = { x: 530, y: 470 };
    const patches: FoodPatch[] = [{ ...foodAt, radius: 2, richness: between }];
    const distanceAfter = (bands: Partial<Genome>) => {
      const at = boidAmong(bands, patches, 15);
      return Math.hypot(at.x - foodAt.x, at.y - foodAt.y);
    };

    // Ignoring small Food and chasing rich Food, it is drawn to this Food, but less than a Boid
    // that chases all Food as hard as it chases rich Food.
    const blended = distanceAfter({ smallFoodAttitude: 0, richFoodAttitude: 2 });
    const asSmall = distanceAfter({ smallFoodAttitude: 0, richFoodAttitude: 0 });
    const asRich = distanceAfter({ smallFoodAttitude: 2, richFoodAttitude: 2 });
    expect(blended).toBeLessThan(asSmall);
    expect(blended).toBeGreaterThan(asRich);
  });

  it("of two Food it chases, heads for the one with the higher Attitude ÷ distance, not simply the nearer", () => {
    // A crumb 40 units ahead and to the left, and a bush 70 units ahead and to the right.
    const crumbTowards = -Math.PI / 6;
    const bushTowards = Math.PI / 6;
    const crumbAt = { x: 500 + 40 * Math.cos(crumbTowards), y: 500 + 40 * Math.sin(crumbTowards) };
    const bushAt = { x: 500 + 70 * Math.cos(bushTowards), y: 500 + 70 * Math.sin(bushTowards) };
    const patches: FoodPatch[] = [
      { ...crumbAt, radius: 2, richness: crumb },
      { ...bushAt, radius: 2, richness: bush },
    ];
    const headsForBush = (bands: Partial<Genome>) => {
      const at = boidAmong({ ...farSight, ...bands }, patches, 40);
      return (
        Math.hypot(at.x - bushAt.x, at.y - bushAt.y) <
        Math.hypot(at.x - crumbAt.x, at.y - crumbAt.y)
      );
    };

    // Chasing both alike, it goes for the nearer crumb.
    expect(headsForBush({ smallFoodAttitude: 1, richFoodAttitude: 1 })).toBe(false);
    // Chasing the bush four times as hard, its Attitude ÷ distance beats the crumb's: it passes the
    // nearer crumb by.
    expect(headsForBush({ smallFoodAttitude: 0.5, richFoodAttitude: 2 })).toBe(true);
    // Chasing the bush harder, but not by enough for the extra distance, it goes for the crumb.
    expect(headsForBush({ smallFoodAttitude: 1.5, richFoodAttitude: 2 })).toBe(false);
  });

  it("doesn't eat small Food it touches when it doesn't chase small Food", () => {
    expect(
      energyGainedFromOneFood({ smallFoodAttitude: 0, richFoodAttitude: 2 }, crumb),
    ).toBeCloseTo(0, 9);
    // The same crumb, chased, is eaten.
    expect(
      energyGainedFromOneFood({ smallFoodAttitude: 2, richFoodAttitude: 2 }, crumb),
    ).toBeGreaterThan(0);
  });

  it("judges Food by its own Mouthfuls, so a crumb is rich Food to a tiny Boid", () => {
    const tiny: Partial<Genome> = { size: 1, toughnessRating: 0 };
    const tinyLaws = massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...tiny });
    // Half a plain Mouthful is eight of the tiny Boid's own, and under one of a plain Boid's.
    expect(crumb / tinyLaws.mouthful).toBeCloseTo(8, 9);
    expect(crumb / plainLaws.mouthful).toBeLessThan(1);
    const bands = { smallFoodAttitude: 0, richFoodAttitude: 2 };

    expect(energyGainedFromOneFood({ ...tiny, ...bands }, crumb)).toBeGreaterThan(0);
    expect(energyGainedFromOneFood(bands, crumb)).toBeCloseTo(0, 9);
  });

  /**
   * Each Boid's x, y, Energy and Gut after 300 ticks, in snapshot order, with
   * every Boid's Food bands set by `bands`, among Patches all of whose Food is `richness`. No
   * Mutation, so every Child keeps its parent's Food bands and size.
   */
  function whereAndHowFed(
    sizes: readonly Partial<Genome>[],
    bands: Partial<Genome>,
    richness: number,
  ): number[][] {
    const boids: BoidPlacement[] = sizes.map((size, i) => ({
      x: 200 + 110 * i,
      y: 200 + 90 * i,
      headingRadians: i,
      genome: { ...size, ...bands },
    }));
    const world = createWorld({
      randomSeed: 7,
      width: 1000,
      height: 1000,
      boidCount: 0,
      boids,
      environment: { mutationRate: 0 },
      foodPatches: [
        { x: 250, y: 250, radius: 120, richness },
        { x: 550, y: 500, radius: 150, richness },
        { x: 800, y: 750, radius: 120, richness },
      ],
    });
    world.advance(300);
    return world.snapshot().boids.map((boid) => [boid.x, boid.y, boid.energy, boid.gut]);
  }

  /** Food Richness in the plain Mouthfuls of each of `sizes`' own Mouthfuls. */
  function inOwnMouthfuls(sizes: readonly Partial<Genome>[], richness: number): number[] {
    return sizes.map(
      (size) => richness / massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...size }).mouthful,
    );
  }

  it("a Boid that ignores small Food moves and eats among rich Food exactly as one whose Food bands are equal", () => {
    // The richest Food a Patch grows is rich Food, well past the rich band's edge, to every Boid
    // here, the tiny size-1 Boid included, so the small-Food Attitude never counts.
    const sizes: Partial<Genome>[] = [
      { size: 1, toughnessRating: 0 },
      { size: 2 },
      { size: 4 },
      { size: 6 },
      { size: 3 },
    ];
    const richness = FOOD_RICHNESS_BOUNDS.max;
    for (const mouthfuls of inOwnMouthfuls(sizes, richness)) {
      expect(mouthfuls).toBeGreaterThan(1.25 * FOOD_BANDS.richAboveMouthfuls);
    }
    const ignoring = whereAndHowFed(sizes, { smallFoodAttitude: 0, richFoodAttitude: 0 }, richness);
    for (const attitude of [2, 1, -1]) {
      const equal = whereAndHowFed(
        sizes,
        { smallFoodAttitude: attitude, richFoodAttitude: attitude },
        richness,
      );
      // The Attitude counts: the Boids move or eat otherwise than with no Food Attitude at all.
      expect(equal).not.toEqual(ignoring);
      expect(
        whereAndHowFed(sizes, { smallFoodAttitude: 0, richFoodAttitude: attitude }, richness),
      ).toEqual(equal);
    }
  });

  it("a Boid that ignores rich Food moves and eats among small Food exactly as one whose Food bands are equal", () => {
    // The poorest Food a Patch grows is small Food, well short of the small band's edge, to every
    // Boid here, a size-15 Boid included, whose Mouthful is over a hundred times that Food, so the
    // rich-Food Attitude never counts.
    const sizes: Partial<Genome>[] = [
      { size: 2 },
      { size: 4 },
      { size: 6 },
      { size: 10 },
      { size: 15, toughnessRating: 20 },
    ];
    const richness = FOOD_RICHNESS_BOUNDS.min;
    for (const mouthfuls of inOwnMouthfuls(sizes, richness)) {
      expect(mouthfuls).toBeLessThan(0.5 * FOOD_BANDS.smallBelowMouthfuls);
    }
    const ignoring = whereAndHowFed(sizes, { smallFoodAttitude: 0, richFoodAttitude: 0 }, richness);
    for (const attitude of [2, 1, -1]) {
      const equal = whereAndHowFed(
        sizes,
        { smallFoodAttitude: attitude, richFoodAttitude: attitude },
        richness,
      );
      // The Attitude counts: the Boids move or eat otherwise than with no Food Attitude at all.
      expect(equal).not.toEqual(ignoring);
      expect(
        whereAndHowFed(sizes, { smallFoodAttitude: attitude, richFoodAttitude: 0 }, richness),
      ).toEqual(equal);
    }
  });
});

describe("Food richness", () => {
  it("is the Energy each Food of a Patch grows with, set when the Patch is painted", () => {
    const world = createWorld(empty);
    world.submit({ type: "paintFoodPatch", tick: 0, x: 300, y: 500, radius: 100, richness: 40 });
    world.submit({ type: "paintFoodPatch", tick: 0, x: 700, y: 500, radius: 100, richness: 4 });
    world.advance(5_000);

    const { foodPatches, food } = world.snapshot();
    expect(foodPatches.map((patch) => patch.richness)).toEqual([40, 4]);
    const rich = food.filter((one) => one.x < 500);
    const poor = food.filter((one) => one.x > 500);
    expect(rich.length).toBeGreaterThan(0);
    expect(rich.every((one) => one.energy === 40 && one.energyWhenGrown === 40)).toBe(true);
    expect(poor.every((one) => one.energy === 4 && one.energyWhenGrown === 4)).toBe(true);
    // The same area holds the same Energy, so the rich Patch grows a tenth as many Food.
    expect(poor.length).toBeGreaterThanOrEqual(9 * rich.length);
    expect(poor.length).toBeLessThanOrEqual(11 * rich.length);
  });

  it("has a default, and keeps within its bounds", () => {
    const world = createWorld({
      ...empty,
      foodPatches: [
        { x: 200, y: 200, radius: 100 },
        { x: 500, y: 500, radius: 100, richness: 1e9 },
        { x: 800, y: 800, radius: 100, richness: -5 },
      ],
    });

    const [plain, tooRich, tooPoor] = world.snapshot().foodPatches;
    expect(plain?.richness).toBeGreaterThan(0);
    expect(tooRich?.richness).toBeGreaterThan(plain?.richness ?? NaN);
    expect(tooRich?.richness).toBeLessThan(1e9);
    expect(tooPoor?.richness).toBeGreaterThan(0);
    expect(tooPoor?.richness).toBeLessThan(plain?.richness ?? NaN);
  });
});

describe("Food regrowth and richness", () => {
  it("regrows the same Energy per tick in a Patch of the same area, however rich or poor", () => {
    /** The Energy regrown in an emptied Patch of `richness` over `ticks`, with nothing eating. */
    function energyRegrown(radius: number, richness: number, foodRegrowthRate = 1, ticks = 100) {
      const world = createWorld({ ...empty, environment: { foodRegrowthRate } });
      world.submit({ type: "paintFoodPatch", tick: 0, x: 500, y: 500, radius, richness });
      world.advance(ticks);
      return world.snapshot().food.reduce((total, food) => total + food.energy, 0);
    }

    const plain = energyRegrown(300, 10);
    expect(plain).toBeGreaterThan(1_000);
    // Food grows a whole one at a time, so a rich Patch may be up to a Food short.
    expect(Math.abs(energyRegrown(300, 2) - plain)).toBeLessThanOrEqual(10);
    expect(Math.abs(energyRegrown(300, 100) - plain)).toBeLessThanOrEqual(100);
    // Area and the regrowth rate are the dials.
    expect(energyRegrown(150, 100)).toBeLessThan(0.3 * plain);
    expect(Math.abs(energyRegrown(300, 100, 2) - 2 * plain)).toBeLessThanOrEqual(200);
  });

  it("fills a Patch to the same Energy, however rich or poor, in fewer, bigger Food when rich", () => {
    function full(richness: number) {
      const world = createWorld({
        ...empty,
        foodPatches: [{ x: 500, y: 500, radius: 200, richness }],
      });
      const { food } = world.snapshot();
      return { count: food.length, energy: food.reduce((total, one) => total + one.energy, 0) };
    }

    const poor = full(2);
    const rich = full(100);
    expect(rich.count).toBeLessThan(poor.count / 10);
    expect(Math.abs(rich.energy - poor.energy)).toBeLessThanOrEqual(100);
  });

  it("counts a partly eaten Food by the Energy left in it, so eating part of it makes room for regrowth", () => {
    // A rich Patch with room for two whole Food, and a small eater on each: neither Food is finished
    // for a long while, yet a third grows as soon as a Food's worth has been eaten between them.
    const patch = { x: 500, y: 500, radius: 60, richness: 100 };
    const conditions = { ...empty, environment: { foodRegrowthRate: 5, mutationRate: 0 } };
    const grown = createWorld({ ...conditions, foodPatches: [patch] }).snapshot();
    expect(grown.foodPatches[0]?.foodCap).toBe(2);
    expect(grown.food).toHaveLength(2);

    const smallEater: Partial<Genome> = { size: 3, toughnessRating: 0, sprintRating: 0 };
    const world = createWorld({
      ...conditions,
      foodPatches: [patch],
      boids: grown.food.map(({ x, y }) => ({ x, y, headingRadians: EAST, genome: smallEater })),
    });
    let mostFood = 0;
    let crumbsWhenMost = 0;
    for (let t = 0; t < 300; t++) {
      world.advance(1);
      const { food } = world.snapshot();
      if (food.length <= mostFood) continue;
      mostFood = food.length;
      crumbsWhenMost = food.filter((one) => one.energy < one.energyWhenGrown).length;
    }
    expect(mostFood).toBeGreaterThan(2);
    expect(crumbsWhenMost).toBe(2);
  });
});

describe("Food Patches of several discs", () => {
  // Two discs of radius 100 whose centres are 100 apart. Worked out on paper, the lens they share
  // is 2r²·acos(d / 2r) − (d / 2)·√(4r² − d²) ≈ 12,284 square units, so the shape they make
  // together covers about 50,548: as much as one disc of radius about 126.85, where the two discs'
  // areas added up would match one of radius about 141.4.
  const twoDiscs = { x: 450, y: 500, radius: 100, moreDiscs: [{ x: 550, y: 500, radius: 100 }] };
  const sameArea = { x: 500, y: 500, radius: 126.85 };
  const summedAreas = { x: 500, y: 500, radius: 100 * Math.SQRT2 };

  function foodCapOf(patch: FoodPatch): number {
    return createWorld({ ...empty, foodPatches: [patch] }).snapshot().foodPatches[0]?.foodCap ?? 0;
  }

  it("holds Food in proportion to the area of all its discs together, counting overlaps once", () => {
    const twoDiscsCap = foodCapOf(twoDiscs);
    expect(Math.abs(twoDiscsCap - foodCapOf(sameArea))).toBeLessThanOrEqual(1);
    expect(twoDiscsCap).toBeLessThan(0.9 * foodCapOf(summedAreas));
  });

  it("counts towards the Food Budget by the area of all its discs together", () => {
    const twoDiscsShare = foodBudgetShareOf({ foodPatches: [twoDiscs] });
    expect(twoDiscsShare).toBeCloseTo(foodBudgetShareOf({ foodPatches: [sameArea] }), 4);
    expect(twoDiscsShare).toBeLessThan(0.9 * foodBudgetShareOf({ foodPatches: [summedAreas] }));
  });

  it("regrows Food in proportion to the area of all its discs together", () => {
    // The Patch starts under an Obstacle, so every Food it starts with is lost; the Obstacle then
    // goes, and it regrows from nothing. Poor Food shows regrowth as many Food, well below the cap.
    function foodRegrownIn200Ticks(patch: FoodPatch): number {
      const world = createWorld({
        ...empty,
        obstacles: [{ x: 500, y: 500, radius: 300 }],
        foodPatches: [{ ...patch, richness: 0 }],
      });
      expect(world.snapshot().food).toHaveLength(0);
      world.submit({ type: "removeObstacles", tick: 0, x: 500, y: 500, radius: 1 });
      world.advance(200);
      return world.snapshot().food.length;
    }

    const twoDiscsFood = foodRegrownIn200Ticks(twoDiscs);
    expect(twoDiscsFood).toBeGreaterThan(50);
    expect(Math.abs(twoDiscsFood - foodRegrownIn200Ticks(sameArea))).toBeLessThanOrEqual(2);
    expect(twoDiscsFood).toBeLessThan(0.9 * foodRegrownIn200Ticks(summedAreas));
  });

  it("grows Food only inside its discs, in every one of them, and never inside an Obstacle", () => {
    // A third disc reaching down from the first two, and an Obstacle over the join between them.
    const third = { x: 500, y: 650, radius: 80 };
    const threeDiscs = { ...twoDiscs, moreDiscs: [...twoDiscs.moreDiscs, third] };
    const world = createWorld({
      ...empty,
      obstacles: [{ x: 500, y: 500, radius: 40 }],
      foodPatches: [threeDiscs],
    });
    world.advance(5_000);

    const { food } = world.snapshot();
    const discs = [twoDiscs, ...threeDiscs.moreDiscs];
    for (const { x, y } of food) {
      expect(discs.some((disc) => Math.hypot(x - disc.x, y - disc.y) <= disc.radius)).toBe(true);
      expect(Math.hypot(x - 500, y - 500)).toBeGreaterThanOrEqual(40);
    }
    // Each disc grows Food in the part no earlier disc covers.
    expect(food.filter(({ x }) => x < 400).length).toBeGreaterThan(0);
    expect(food.filter(({ x }) => x > 600).length).toBeGreaterThan(0);
    expect(food.filter(({ y }) => y > 650).length).toBeGreaterThan(0);
  });

  it("spreads its Food as evenly over the overlap as over the rest of it", () => {
    // Poor Food fills the Patch with hundreds of Food. The lens the two discs share is about 24% of
    // their combined area; were overlaps grown in twice as often, it would hold about 39%.
    const world = createWorld({ ...empty, foodPatches: [{ ...twoDiscs, richness: 0 }] });
    const { food } = world.snapshot();
    const inLens = food.filter(
      ({ x, y }) => Math.hypot(x - 450, y - 500) < 100 && Math.hypot(x - 550, y - 500) < 100,
    );

    expect(food.length).toBeGreaterThan(300);
    expect(inLens.length / food.length).toBeGreaterThan(0.19);
    expect(inLens.length / food.length).toBeLessThan(0.3);
  });

  it("erasing with a brush that touches any one of its discs removes the whole Patch and its Food", () => {
    const elsewhere = { x: 200, y: 200, radius: 40 };
    const world = createWorld({ ...empty, foodPatches: [twoDiscs, elsewhere] });
    world.submit({ type: "eraseFoodPatches", tick: 0, x: 660, y: 500, radius: 20 });
    world.advance(1);

    const { foodPatches, food } = world.snapshot();
    expect(foodPatches).toEqual([expect.objectContaining(elsewhere)]);
    expect(food.length).toBeGreaterThan(0);
    expect(foodInside(world.snapshot(), 200, 200, 40)).toBe(food.length);
  });

  it("shows every one of its discs in the snapshot", () => {
    const world = createWorld({ ...empty, foodPatches: [twoDiscs] });

    expect(world.snapshot().foodPatches).toEqual([
      expect.objectContaining({ x: 450, y: 500, radius: 100, moreDiscs: twoDiscs.moreDiscs }),
    ]);
  });

  it("a Patch of one disc plays exactly as a plain Food Patch", () => {
    function playedWith(patch: FoodPatch): WorldSnapshot {
      const world = createWorld({ ...empty, boidCount: 30, foodPatches: [patch] });
      world.advance(300);
      return world.snapshot();
    }

    const plain = { x: 500, y: 500, radius: 150 };
    expect(playedWith({ ...plain, moreDiscs: [] })).toEqual(playedWith(plain));
  });

  it("a World can't start with a Food Patch any of whose discs lacks a positive radius", () => {
    const flat = { ...twoDiscs, moreDiscs: [{ x: 550, y: 500, radius: 0 }] };
    expect(() => createWorld({ ...empty, foodPatches: [flat] })).toThrow(RangeError);
  });
});

describe("the area of a Food Patch, as the Food Budget measures it", () => {
  const disc = (x: number, y: number, radius: number) => ({ x, y, radius });
  // The budget counts a Patch by its area alone, so a Patch's share of it against a lone disc's
  // gives its area.
  const unit = disc(0, 0, 100);
  const foodPatchArea = (patch: FoodPatch) =>
    (10_000 * Math.PI * foodBudgetShareOf({ foodPatches: [patch] })) /
    foodBudgetShareOf({ foodPatches: [unit] });

  it("is a lone disc's area, and the sum of discs that don't overlap", () => {
    expect(foodPatchArea(disc(0, 0, 10))).toBeCloseTo(100 * Math.PI, 6);
    const apart = { ...disc(0, 0, 10), moreDiscs: [disc(30, 0, 20), disc(0, 20, 10)] };
    expect(foodPatchArea(apart)).toBeCloseTo(600 * Math.PI, 6);
  });

  it("counts each overlap once", () => {
    // A chain of three discs of radius 100, 100 apart: each neighbouring pair shares a lens of
    // 2r²·acos(1/2) − 50·√30,000, and the two ends only touch.
    const lens = 20_000 * Math.acos(0.5) - 50 * Math.sqrt(30_000);
    const chain = { ...disc(0, 0, 100), moreDiscs: [disc(100, 0, 100), disc(200, 0, 100)] };
    expect(foodPatchArea(chain)).toBeCloseTo(30_000 * Math.PI - 2 * lens, 6);
  });

  it("adds nothing for a disc inside another, or for the same disc twice", () => {
    const inside = { ...disc(0, 0, 50), moreDiscs: [disc(10, 10, 20), disc(-49, 0, 0.5)] };
    expect(foodPatchArea(inside)).toBeCloseTo(2500 * Math.PI, 6);
    const twice = { ...disc(5, 5, 30), moreDiscs: [disc(5, 5, 30), disc(5, 5, 30)] };
    expect(foodPatchArea(twice)).toBeCloseTo(900 * Math.PI, 6);
    const aroundTheFirst = { ...disc(0, 0, 10), moreDiscs: [disc(5, 0, 40)] };
    expect(foodPatchArea(aroundTheFirst)).toBeCloseTo(1600 * Math.PI, 6);
    const aroundTheFirstCentre = { ...disc(0, 0, 10), moreDiscs: [disc(0, 0, 40)] };
    expect(foodPatchArea(aroundTheFirstCentre)).toBeCloseTo(1600 * Math.PI, 6);
  });

  it("matches the area counted square by square for a tangle of overlapping discs", () => {
    const discs = [
      disc(0, 0, 40),
      disc(35, 10, 30),
      disc(10, 45, 35),
      disc(-30, 30, 25),
      disc(20, 20, 15),
      disc(60, 50, 20),
    ];
    const [first = disc(0, 0, 1), ...moreDiscs] = discs;
    let squares = 0;
    const side = 0.25;
    for (let x = -100; x < 100; x += side) {
      for (let y = -100; y < 100; y += side) {
        const cx = x + side / 2;
        const cy = y + side / 2;
        if (discs.some((d) => Math.hypot(cx - d.x, cy - d.y) < d.radius)) squares++;
      }
    }
    const counted = squares * side * side;
    expect(Math.abs(foodPatchArea({ ...first, moreDiscs }) / counted - 1)).toBeLessThan(0.002);
  });
});
