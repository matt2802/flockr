import { describe, expect, it } from "vitest";
import { createWorld, ratingOf, TRAIT_BOUNDS, type BoidPlacement, type Genome } from ".";

const EAST = 0;

// World units each of these Boids moves per tick on open ground.
const SPEED = 2;
// Nothing steers these Boids towards or away from anything, so only Thicket changes how far they
// move. They cruise at their full Sprint speed, as every Boid moved before cruising.
const STILL_MINDED: Partial<Genome> = {
  smallFoodAttitude: 0,
  richFoodAttitude: 0,
  playerAttitude: 0,
  sprintRating: ratingOf("sprintRating", SPEED),
  cruiseSpeed: 1,
};

const LIGHTEST: Partial<Genome> = {
  ...STILL_MINDED,
  size: TRAIT_BOUNDS.size.min,
  toughnessRating: TRAIT_BOUNDS.toughnessRating.min,
};
const DEFAULT_SIZED: Partial<Genome> = { ...STILL_MINDED };
const HEAVIEST: Partial<Genome> = {
  ...STILL_MINDED,
  size: TRAIT_BOUNDS.size.max,
  toughnessRating: TRAIT_BOUNDS.toughnessRating.max,
};

/** Thicket over the World's left half; its right half is open ground. */
const LEFT_HALF_THICKET = { x: 0, y: 300, radius: 500 };

/**
 * How far, as a fraction of its speed, each Boid of `genomes` moves in one tick, placed far apart
 * in a column at `x` in a World with Thicket over its left half.
 */
function moveFractions(x: number, genomes: readonly Partial<Genome>[]): number[] {
  const boids: BoidPlacement[] = genomes.map((genome, i) => ({
    x,
    y: 100 + i * 200,
    headingRadians: EAST,
    genome,
  }));
  const world = createWorld({
    randomSeed: 1,
    width: 1000,
    height: 600,
    boids,
    thickets: [LEFT_HALF_THICKET],
    environment: { mutationRate: 0 },
  });
  world.advance(1);
  return world.snapshot().boids.map((boid, i) => {
    const start = boids[i];
    const distance = start ? Math.hypot(boid.x - start.x, boid.y - start.y) : 0;
    return distance / SPEED;
  });
}

describe("Thicket", () => {
  it("slows a heavier Boid inside it more than a lighter one", () => {
    const [lightest = 0, defaultSized = 0, heaviest = 0] = moveFractions(200, [
      LIGHTEST,
      DEFAULT_SIZED,
      HEAVIEST,
    ]);
    // By a clear margin, so that rounding in an unslowed move can't pass for it.
    expect(defaultSized).toBeLessThan(lightest - 0.05);
    expect(heaviest).toBeLessThan(defaultSized - 0.05);
  });

  it("slows a Boid of the greatest Mass by about 60%, and one of the least only slightly", () => {
    const [lightest = 0, heaviest = 0] = moveFractions(200, [LIGHTEST, HEAVIEST]);
    expect(heaviest).toBeGreaterThan(0.35);
    expect(heaviest).toBeLessThan(0.45);
    expect(lightest).toBeGreaterThan(0.95);
    expect(lightest).toBeLessThan(1);
  });

  it("leaves every Boid outside it at its full speed", () => {
    for (const fraction of moveFractions(800, [LIGHTEST, DEFAULT_SIZED, HEAVIEST])) {
      expect(fraction).toBeCloseTo(1, 9);
    }
  });

  it("painted with a brush slows the Boids in it from the tick it is stamped with", () => {
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 300,
      boids: [{ x: 100, y: 150, headingRadians: EAST, genome: HEAVIEST }],
      environment: { mutationRate: 0 },
    });
    world.submit({ type: "paintThicket", tick: 1, x: 120, y: 150, radius: 60 });
    const distanceInATick = () => {
      const before = world.snapshot().boids[0];
      world.advance(1);
      const after = world.snapshot().boids[0];
      return before && after ? Math.hypot(after.x - before.x, after.y - before.y) : NaN;
    };

    const unslowed = distanceInATick();
    const slowed = distanceInATick();

    expect(unslowed).toBeCloseTo(SPEED, 9);
    expect(slowed).toBeLessThan(unslowed / 2);
    expect(world.snapshot().thickets).toEqual([{ x: 120, y: 150, radius: 60, moreDiscs: [] }]);
  });

  it("erased with a brush goes whole, and the Boids that were in it move at full speed", () => {
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 300,
      boids: [{ x: 100, y: 150, headingRadians: EAST, genome: HEAVIEST }],
      thickets: [
        { x: 100, y: 150, radius: 40, moreDiscs: [{ x: 150, y: 150, radius: 40 }] },
        { x: 350, y: 50, radius: 30 },
      ],
      environment: { mutationRate: 0 },
    });
    // The brush touches only the far end of the first Thicket, nowhere near the Boid.
    world.submit({ type: "eraseThickets", tick: 0, x: 200, y: 150, radius: 15 });
    world.advance(1);

    const boid = world.snapshot().boids[0];
    expect(boid && Math.hypot(boid.x - 100, boid.y - 150)).toBeCloseTo(SPEED, 9);
    expect(world.snapshot().thickets).toEqual([
      expect.objectContaining({ x: 350, y: 50, radius: 30 }),
    ]);
  });

  it("comes back as the same array in every snapshot until it is painted or erased", () => {
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 300,
      thickets: [{ x: 100, y: 100, radius: 40, moreDiscs: [{ x: 140, y: 100, radius: 30 }] }],
    });
    const first = world.snapshot().thickets;
    world.advance(1);
    expect(world.snapshot().thickets).toBe(first);

    world.submit({ type: "paintThicket", tick: 1, x: 300, y: 200, radius: 20 });
    world.advance(1);
    const painted = world.snapshot().thickets;
    expect(painted).not.toBe(first);
    expect(painted[0]?.moreDiscs).toBe(first[0]?.moreDiscs);
  });

  it("painted and erased replays the same World from the same Random Seed and actions", () => {
    const run = () => {
      const world = createWorld({ randomSeed: 9, width: 400, height: 300, boidCount: 100 });
      world.submit({ type: "paintThicket", tick: 10, x: 200, y: 150, radius: 60 });
      world.submit({ type: "paintThicket", tick: 10, x: 240, y: 150, radius: 60 });
      world.submit({ type: "eraseThickets", tick: 200, x: 240, y: 150, radius: 5 });
      world.submit({ type: "paintThicket", tick: 250, x: 100, y: 100, radius: 50 });
      world.advance(300);
      return world.snapshot();
    };

    expect(run()).toEqual(run());
  });

  it("lets Food grow in a Food Patch that overlaps it, as in open ground", () => {
    const patch = { x: 200, y: 150, radius: 50 };
    const world = (thickets: readonly { x: number; y: number; radius: number }[]) =>
      createWorld({ randomSeed: 3, width: 400, height: 300, foodPatches: [patch], thickets });
    const inThicket = world([patch]);
    const inOpenGround = world([]);
    inThicket.advance(500);
    inOpenGround.advance(500);

    expect(inThicket.snapshot().food.length).toBeGreaterThan(0);
    expect(inThicket.snapshot().food).toEqual(inOpenGround.snapshot().food);
  });

  it("leaves the Player where it is moved, as in open ground", () => {
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 300,
      thickets: [{ x: 200, y: 150, radius: 100 }],
    });
    world.submit({ type: "movePlayer", tick: 0, x: 150, y: 140 });
    world.submit({ type: "movePlayer", tick: 1, x: 250, y: 160 });

    world.advance(1);
    expect(world.snapshot().player).toEqual({ x: 150, y: 140 });
    world.advance(1);
    expect(world.snapshot().player).toEqual({ x: 250, y: 160 });
  });
});
