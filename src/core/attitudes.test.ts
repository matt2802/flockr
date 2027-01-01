import { describe, expect, it } from "vitest";
import {
  ATTITUDES_HELD_AT_ZERO,
  createWorld,
  type BoidPlacement,
  type Diet,
  type Genome,
  type Thicket,
  type Traits,
} from ".";

const EAST = 0;
const WEST = Math.PI;

const blue = { name: "Blue", colour: "#7fd4ff" };
const coral = { name: "Coral", colour: "#ff8a7a" };
const amber = { name: "Amber", colour: "#ffc857" };

// The Boid under test sits at the centre of a roomy walled World, heading east. It is Blue.
const watcher: BoidPlacement = { x: 200, y: 200, headingRadians: EAST, speciesId: 0 };
// Ahead of the watcher and to the north, well inside its Sight.
const aheadNorth = { x: watcher.x + 30, y: watcher.y - 20 };

/**
 * The watcher's heading after `ticks`, given its own Traits and the Boids placed after it. It is a
 * carnivore, so that it can chase as well as flee, and the other Species take their Diet from their
 * Boids.
 */
function watcherHeading(
  genome: Partial<Genome>,
  others: readonly BoidPlacement[],
  { ticks = 1 } = {},
): number {
  const seedOf = (speciesId: number) => {
    const diet = others.find((boid) => boid.speciesId === speciesId)?.genome?.diet;
    return diet === undefined ? {} : { diet };
  };
  const world = createWorld({
    randomSeed: 1,
    width: 400,
    height: 400,
    species: [
      { ...blue, seed: { diet: "carnivore" } },
      { ...coral, seed: seedOf(1) },
      { ...amber, seed: seedOf(2) },
    ],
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
  const coralOfSize = (size: number, at = aheadNorth): BoidPlacement => ({
    ...at,
    headingRadians: EAST,
    speciesId: 1,
    genome: { size },
  });

  it("a Boid chases another of about its size by its similar Attitude", () => {
    const same = coralOfSize(4);

    expect(turnFrom({ size: 4, similarAttitude: 3 }, [same])).toBeLessThan(0);
    expect(turnFrom({ size: 4, similarAttitude: -3 }, [same])).toBeGreaterThan(0);
  });

  it("a Boid treats much smaller and much larger Boids by their own bands", () => {
    const small = coralOfSize(1);
    expect(turnFrom({ size: 4, smallerAttitude: 3 }, [small])).toBeLessThan(0);
    expect(turnFrom({ size: 4, largerAttitude: 3 }, [small])).toBe(0);

    const large = coralOfSize(15);
    expect(turnFrom({ size: 4, largerAttitude: 3 }, [large])).toBeLessThan(0);
    expect(turnFrom({ size: 4, smallerAttitude: 3 }, [large])).toBe(0);
  });

  it("an Attitude changes smoothly as the other's size crosses a band edge", () => {
    // Clear of the watcher at every size, and in its Sight. The Attitudes are weak enough that
    // the turn stays under the watcher's Turning Circle, which would hide any jump if it clamped.
    const turnAt = (size: number) =>
      turnFrom({ size: 4, smallerAttitude: -0.1, similarAttitude: 0.1, largerAttitude: 0 }, [
        coralOfSize(size),
      ]);
    let previous = turnAt(2);
    for (let size = 2.01; size <= 6.0001; size += 0.01) {
      const turn = turnAt(size);
      expect(Math.abs(turn - previous)).toBeLessThan(0.01);
      previous = turn;
    }
  });

  it("no Attitude responds to which way another Boid heads or to its group", () => {
    const attitudes = { size: 4, smallerAttitude: 2, similarAttitude: 3, largerAttitude: -2 };
    const heading = (headingRadians: number): BoidPlacement => ({
      ...coralOfSize(4),
      headingRadians,
    });
    const towardsWatcher = Math.atan2(watcher.y - aheadNorth.y, watcher.x - aheadNorth.x);

    const toward = turnFrom(attitudes, [heading(towardsWatcher)]);
    expect(toward).not.toBe(0);
    expect(turnFrom(attitudes, [heading(towardsWatcher + Math.PI)])).toBe(toward);

    // The observed Coral near the edge of the watcher's Sight (range 50), with five more of its
    // Species packed round it, just beyond that edge: the old group Cue read these as its group.
    const observed: BoidPlacement = { ...coralOfSize(4), x: watcher.x + 45, y: watcher.y - 15 };
    const crowd: BoidPlacement[] = [0, 1, 2, 3, 4].map((n) => ({
      ...coralOfSize(4),
      x: watcher.x + 49 + n,
      y: watcher.y - 15 + (n - 2) * 2,
    }));
    expect(turnFrom(attitudes, [observed])).not.toBe(0);
    expect(turnFrom(attitudes, [observed, ...crowd])).toBe(turnFrom(attitudes, [observed]));
  });

  it("never apply to a Boid's own Species", () => {
    const smallBlue: BoidPlacement = {
      ...aheadNorth,
      headingRadians: EAST,
      speciesId: 0,
      genome: { size: 2 },
    };
    const heading = (smallerAttitude: number) =>
      watcherHeading({ size: 8, smallerAttitude }, [smallBlue]);

    expect(heading(3)).toBe(heading(0));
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

    expect(turnFrom({ size: 8, smallerAttitude: 3 }, [behind])).toBe(0);
    expect(turnFrom({ size: 8, smallerAttitude: 3 }, [beyondRange])).toBe(0);
  });

  it("draw the same reaction to any Species showing the same Cues", () => {
    const stranger = (speciesId: number): BoidPlacement => ({
      ...aheadNorth,
      headingRadians: WEST,
      speciesId,
      genome: { size: 2, diet: "carnivore" },
    });
    const observer = { size: 6, smallerAttitude: 2, dietAttitude: -1 };

    expect(turnFrom(observer, [stranger(1)])).not.toBe(0);
    expect(turnFrom(observer, [stranger(2)])).toBe(turnFrom(observer, [stranger(1)]));
  });

  it("make existing Boids react to a newly Spawned Species by its Cues alone", () => {
    // The new Species gets the default Seed, so its Boids are smaller than the big watcher.
    const headingAfterSpawn = (smallerAttitude: number) => {
      const world = createWorld({
        randomSeed: 1,
        width: 400,
        height: 400,
        species: [{ ...blue, seed: { diet: "carnivore" } }],
        boids: [{ ...watcher, genome: { size: 10, smallerAttitude } }],
      });
      world.submit({ type: "createSpecies", tick: 0, ...coral });
      world.submit({ type: "spawn", tick: 0, speciesId: 1, ...aheadNorth });
      world.advance(1);
      return world.snapshot().boids[0]?.headingRadians ?? NaN;
    };

    expect(headingAfterSpawn(3) - headingAfterSpawn(0)).toBeLessThan(0);
  });

  it("respond to another Boid's Diet Cue", () => {
    // Same size as the watcher and crossing its path, so only the Diet Cue differs.
    const coralWithDiet = (diet: Diet): BoidPlacement => ({
      ...aheadNorth,
      headingRadians: EAST,
      speciesId: 1,
      genome: { diet },
    });
    const fearsCarnivores = { dietAttitude: -3 };

    expect(turnFrom(fearsCarnivores, [coralWithDiet("carnivore")])).toBeGreaterThan(0);
    expect(turnFrom(fearsCarnivores, [coralWithDiet("herbivore")])).toBe(0);
  });
});

describe("Attitude Traits", () => {
  const DIETS: readonly Diet[] = ["herbivore", "carnivore"];
  it.each(DIETS)(
    "are carried in every %s's Genome and averaged on its Species' statistics",
    (diet) => {
      const wanted: Partial<Traits> = {
        smallerAttitude: -1,
        similarAttitude: -2,
        largerAttitude: 0.5,
        dietAttitude: -3,
        smallFoodAttitude: 2,
        richFoodAttitude: 2,
        carcassAttitude: 1.5,
        playerAttitude: 1,
        thicketAttitude: -0.5,
      };
      // Left out: the Attitudes its Diet has no use for, held at 0 whatever its Seed says.
      const held: readonly string[] = ATTITUDES_HELD_AT_ZERO[diet];
      const attitudes: Partial<Traits> = Object.fromEntries(
        Object.entries(wanted).filter(([name]) => !held.includes(name)),
      );
      const world = createWorld({
        randomSeed: 1,
        width: 400,
        height: 400,
        species: [{ ...blue, seed: { ...attitudes, diet } }],
        // No Mutation, so the Boid placed without a Genome starts as an exact copy of the Seed.
        environment: { mutationRate: 0 },
        boids: [
          { x: 100, y: 100, headingRadians: EAST },
          { x: 300, y: 300, headingRadians: EAST, genome: { smallerAttitude: 3 } },
        ],
      });

      const { boids, species } = world.snapshot();
      expect(boids[0]?.genome).toMatchObject(attitudes);
      expect(species[0]?.seed).toMatchObject(attitudes);
      expect(species[0]?.averageTraits).toMatchObject({ ...attitudes, smallerAttitude: 1 });
    },
  );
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
