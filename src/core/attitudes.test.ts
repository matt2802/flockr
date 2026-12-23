import { describe, expect, it } from "vitest";
import { createWorld, type BoidPlacement, type Genome, type Thicket } from ".";

const EAST = 0;
const WEST = Math.PI;

const blue = { name: "Blue", colour: "#7fd4ff" };
const coral = { name: "Coral", colour: "#ff8a7a" };
const amber = { name: "Amber", colour: "#ffc857" };

// The Boid under test sits at the centre of a roomy walled World, heading east. It is Blue.
const watcher: BoidPlacement = { x: 200, y: 200, headingRadians: EAST, speciesId: 0 };
// Ahead of the watcher and to the north, well inside its Sight.
const aheadNorth = { x: watcher.x + 30, y: watcher.y - 20 };

/** The watcher's heading after `ticks`, given its own Traits and the Boids placed after it. */
function watcherHeading(
  genome: Partial<Genome>,
  others: readonly BoidPlacement[],
  { ticks = 1 } = {},
): number {
  const world = createWorld({
    randomSeed: 1,
    width: 400,
    height: 400,
    species: [blue, coral, amber],
    boids: [{ ...watcher, genome }, ...others],
  });
  world.advance(ticks);
  return world.snapshot().boids[0]?.headingRadians ?? NaN;
}

/**
 * How far the Boids in `others` turn the watcher: its heading with them there minus its heading
 * alone. The watcher is placed first, so it draws the same wander either way.
 */
function turnFrom(
  genome: Partial<Genome>,
  others: readonly BoidPlacement[],
  options: { ticks?: number } = {},
): number {
  return watcherHeading(genome, others, options) - watcherHeading(genome, [], options);
}

describe("Attitudes towards other Boids", () => {
  it("make a Boid that chases smaller Boids steer towards a smaller Boid of another Species", () => {
    const smallCoral: BoidPlacement = {
      ...aheadNorth,
      headingRadians: EAST,
      speciesId: 1,
      genome: { size: 2 },
    };

    // A negative size Attitude chases what is smaller and flees what is bigger.
    expect(turnFrom({ size: 8, sizeAttitude: -3 }, [smallCoral])).toBeLessThan(0);
  });

  it("make a Boid that flees smaller Boids steer away from a smaller Boid of another Species", () => {
    const smallCoral: BoidPlacement = {
      ...aheadNorth,
      headingRadians: EAST,
      speciesId: 1,
      genome: { size: 2 },
    };

    expect(turnFrom({ size: 8, sizeAttitude: 3 }, [smallCoral])).toBeGreaterThan(0);
  });

  it("make a Boid that chases smaller Boids flee a bigger one", () => {
    const bigCoral: BoidPlacement = {
      ...aheadNorth,
      headingRadians: EAST,
      speciesId: 1,
      genome: { size: 12 },
    };

    expect(turnFrom({ size: 4, sizeAttitude: -3 }, [bigCoral])).toBeGreaterThan(0);
  });

  it("never apply to a Boid's own Species", () => {
    const smallBlue: BoidPlacement = {
      ...aheadNorth,
      headingRadians: EAST,
      speciesId: 0,
      genome: { size: 2 },
    };
    const heading = (sizeAttitude: number) =>
      watcherHeading({ size: 8, sizeAttitude }, [smallBlue]);

    expect(heading(-3)).toBe(heading(0));
  });

  it("ignore a Boid outside the observer's Sight", () => {
    const behind: BoidPlacement = {
      x: watcher.x - 10,
      y: watcher.y + 2,
      headingRadians: EAST,
      speciesId: 1,
      genome: { size: 2 },
    };
    const beyondRange: BoidPlacement = { ...behind, x: watcher.x + 80, y: watcher.y };

    expect(turnFrom({ size: 8, sizeAttitude: -3 }, [behind])).toBe(0);
    expect(turnFrom({ size: 8, sizeAttitude: -3 }, [beyondRange])).toBe(0);
  });

  it("draw the same reaction to any Species showing the same Cues", () => {
    const stranger = (speciesId: number): BoidPlacement => ({
      ...aheadNorth,
      headingRadians: WEST,
      speciesId,
      genome: { size: 2, diet: 0.8 },
    });
    const observer = {
      size: 6,
      sizeAttitude: -2,
      approachAttitude: 1,
      dietAttitude: -1,
      groupAttitude: 1,
    };

    expect(turnFrom(observer, [stranger(1)])).not.toBe(0);
    expect(turnFrom(observer, [stranger(2)])).toBe(turnFrom(observer, [stranger(1)]));
  });

  it("make existing Boids react to a newly Spawned Species by its Cues alone", () => {
    // The new Species gets the default Seed, so its Boids are smaller than the big watcher.
    const headingAfterSpawn = (sizeAttitude: number) => {
      const world = createWorld({
        randomSeed: 1,
        width: 400,
        height: 400,
        species: [blue],
        boids: [{ ...watcher, genome: { size: 10, sizeAttitude } }],
      });
      world.submit({ type: "createSpecies", tick: 0, ...coral });
      world.submit({ type: "spawn", tick: 0, speciesId: 1, ...aheadNorth });
      world.advance(1);
      return world.snapshot().boids[0]?.headingRadians ?? NaN;
    };

    expect(headingAfterSpawn(-3) - headingAfterSpawn(0)).toBeLessThan(0);
  });

  it("respond to whether another Boid is approaching or retreating", () => {
    // Same size as the watcher, so only the approach Cue differs between the two.
    const coralHeading = (headingRadians: number): BoidPlacement => ({
      ...aheadNorth,
      headingRadians,
      speciesId: 1,
    });
    const towardsWatcher = Math.atan2(watcher.y - aheadNorth.y, watcher.x - aheadNorth.x);
    const awayFromWatcher = towardsWatcher + Math.PI;
    const wary = { approachAttitude: -3 };

    // Fleeing what comes at it, and following what goes away from it.
    expect(turnFrom(wary, [coralHeading(towardsWatcher)])).toBeGreaterThan(0);
    expect(turnFrom(wary, [coralHeading(awayFromWatcher)])).toBeLessThan(0);
  });

  it("respond to another Boid's Diet Cue", () => {
    // Same size as the watcher and crossing its path, so only the Diet Cue differs.
    const coralWithDiet = (diet: number): BoidPlacement => ({
      ...aheadNorth,
      headingRadians: EAST,
      speciesId: 1,
      genome: { diet },
    });
    const fearsCarnivores = { dietAttitude: -3 };

    expect(turnFrom(fearsCarnivores, [coralWithDiet(1)])).toBeGreaterThan(0);
    expect(turnFrom(fearsCarnivores, [coralWithDiet(0)])).toBe(0);
  });

  it("respond to the size of another Boid's group", () => {
    const lone: BoidPlacement = { ...aheadNorth, headingRadians: EAST, speciesId: 1 };
    // Four more Coral Boids packed round the first, all within the watcher's Sight.
    const pack: BoidPlacement[] = [
      lone,
      ...[
        [5, 0],
        [-5, 0],
        [0, 5],
        [0, -5],
      ].map(([offsetX = 0, offsetY = 0]) => ({
        ...lone,
        x: lone.x + offsetX,
        y: lone.y + offsetY,
      })),
    ];
    // Compared against the same World with no group Attitude, so wander draws match.
    const turnByGroupAttitude = (others: readonly BoidPlacement[]) =>
      watcherHeading({ groupAttitude: -3 }, others, { ticks: 2 }) -
      watcherHeading({ groupAttitude: 0 }, others, { ticks: 2 });

    expect(turnByGroupAttitude(pack)).toBeGreaterThan(0);
    expect(turnByGroupAttitude([lone])).toBe(0);
  });
});

describe("Attitude Traits", () => {
  it("are carried in every Boid's Genome and averaged on its Species' statistics", () => {
    const attitudes = {
      sizeAttitude: -1,
      approachAttitude: -2,
      dietAttitude: -3,
      groupAttitude: 0.5,
      foodAttitude: 2,
      carcassAttitude: 1.5,
      playerAttitude: 1,
      thicketAttitude: -0.5,
    };
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 400,
      species: [{ ...blue, seed: attitudes }],
      // No Mutation, so the Boid placed without a Genome starts as an exact copy of the Seed.
      environment: { mutationRate: 0 },
      boids: [
        { x: 100, y: 100, headingRadians: EAST },
        { x: 300, y: 300, headingRadians: EAST, genome: { sizeAttitude: 3 } },
      ],
    });

    const { boids, species } = world.snapshot();
    expect(boids[0]?.genome).toMatchObject(attitudes);
    expect(species[0]?.seed).toMatchObject(attitudes);
    expect(species[0]?.averageTraits).toMatchObject({ ...attitudes, sizeAttitude: 1 });
  });
});

describe("the Thicket Attitude", () => {
  // A small Thicket ahead of the watcher and to the north, within its Sight but clear of it.
  const thicketAheadNorth: Thicket = { x: watcher.x + 30, y: watcher.y - 25, radius: 12 };

  /**
   * How far `thickets` turn a Boid placed at `placement` with `genome` in one tick: its heading
   * with its Thicket Attitude minus its heading with none, so the wander it draws is the same.
   */
  function turnByThicketAttitude(
    thicketAttitude: number,
    thickets: readonly Thicket[],
    { placement = watcher, wraparound = false } = {},
  ): number {
    return (
      thicketWatcherHeading(thicketAttitude, thickets, { placement, wraparound }) -
      thicketWatcherHeading(0, thickets, { placement, wraparound })
    );
  }

  function thicketWatcherHeading(
    thicketAttitude: number,
    thickets: readonly Thicket[],
    { placement = watcher, wraparound = false } = {},
  ): number {
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 400,
      wraparound,
      species: [blue],
      boids: [{ ...placement, genome: { thicketAttitude } }],
      thickets,
    });
    world.advance(1);
    return world.snapshot().boids[0]?.headingRadians ?? NaN;
  }

  it("makes a Boid that chases Thicket steer towards Thicket in its Sight", () => {
    expect(turnByThicketAttitude(3, [thicketAheadNorth])).toBeLessThan(0);
  });

  it("makes a Boid that flees Thicket steer away from Thicket in its Sight", () => {
    expect(turnByThicketAttitude(-3, [thicketAheadNorth])).toBeGreaterThan(0);
  });

  it("leaves a Boid that ignores Thicket steering as if there were none", () => {
    expect(thicketWatcherHeading(0, [thicketAheadNorth])).toBe(thicketWatcherHeading(0, []));
  });

  it("ignores Thicket outside the Boid's Sight", () => {
    const behind: Thicket = { x: watcher.x - 40, y: watcher.y, radius: 10 };
    // Its nearest edge lies a little beyond the watcher's Sight range, off to one side.
    const beyondRange: Thicket = { x: watcher.x + 60, y: watcher.y - 35, radius: 10 };

    expect(turnByThicketAttitude(3, [behind])).toBe(0);
    expect(turnByThicketAttitude(3, [beyondRange])).toBe(0);
  });

  it("sees Thicket across a wrapping edge of the World", () => {
    const nearEastEdge: BoidPlacement = { ...watcher, x: 390 };
    const acrossEdge: Thicket = { x: 20, y: watcher.y - 25, radius: 12 };

    expect(
      turnByThicketAttitude(3, [acrossEdge], { placement: nearEastEdge, wraparound: true }),
    ).toBeLessThan(0);
  });

  it("keeps a Boid in Thicket that chases it away from the open ground it sees, and heads one that flees it out", () => {
    // Deep in a Thicket's west side, heading north, with open ground near on its right.
    const thicket: Thicket = { x: 150, y: 200, radius: 60 };
    const nearEastEdge: BoidPlacement = { x: 195, y: 200, headingRadians: -Math.PI / 2 };

    // A turn to the right, towards the open ground, is positive.
    expect(turnByThicketAttitude(3, [thicket], { placement: nearEastEdge })).toBeLessThan(0);
    expect(turnByThicketAttitude(-3, [thicket], { placement: nearEastEdge })).toBeGreaterThan(0);
  });

  it("looks for open ground from inside Thicket only as far as the Thicket lets the Boid see", () => {
    // The open ground on its right lies within its whole Sight range, but beyond the cut one.
    const thicket: Thicket = { x: 150, y: 200, radius: 60 };
    const midThicket: BoidPlacement = { x: 180, y: 200, headingRadians: -Math.PI / 2 };

    expect(turnByThicketAttitude(-3, [thicket], { placement: midThicket })).toBe(0);
  });
});
