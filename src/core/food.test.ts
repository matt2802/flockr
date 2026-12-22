import { describe, expect, it } from "vitest";
import { createWorld, type BoidPlacement, type Genome, type WorldSnapshot } from ".";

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
    expect(energyGainedFromFood({ diet: 0, foodAttitude: 0 })).toBeCloseTo(0, 9);
  });

  it("Boids taking more of one Food than is left share it in proportion to their Mouthfuls, whatever order they were placed in", () => {
    // Slow Boids either side of a single Food of 20 Energy, both touching it from the first tick:
    // Mass 1, whose Mouthful is less than the Food, and Mass 4, whose Mouthful is more, so capped
    // at all there is.
    const west: BoidPlacement = {
      x: 497,
      y: 500,
      headingRadians: EAST,
      genome: { speed: 0.2, diet: 0, size: 4 },
    };
    const east: BoidPlacement = {
      x: 503,
      y: 500,
      headingRadians: Math.PI,
      genome: { speed: 0.2, diet: 0, size: 8 },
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
  // A Patch so small that it holds a single Food, within a couple of units of (x, y).
  function boidNearOneFood(foodX: number, foodY: number, foodAttitude: number, ticks = 15) {
    const world = createWorld({
      ...empty,
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome: { foodAttitude } }],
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

    const smallEater: Partial<Genome> = { size: 3, toughness: 0, speed: 0.2 };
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
