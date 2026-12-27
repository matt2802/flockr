import { describe, expect, it } from "vitest";
import { sightOf } from "../../tests/seamHelpers";
import { createWorld, type BoidPlacement, type Genome, type Thicket } from ".";

const EAST = 0;

const blue = { name: "Blue", colour: "#7fd4ff" };
const coral = { name: "Coral", colour: "#ff8a7a" };
const SIGHT_RANGE = 50;

// The Boid under test sits at the centre of a roomy walled World, heading east.
const watcher = { x: 200, y: 200, headingRadians: EAST };
// It sees all round but behind it, and nothing but the Player steers it.
const WATCHER_GENOME: Partial<Genome> = {
  ...sightOf(SIGHT_RANGE, (Math.PI * 4) / 3),
  foodAttitude: 0,
};

/** Thicket over the watcher and all around it. */
const THICKET_ROUND_WATCHER: Thicket = { x: watcher.x, y: watcher.y, radius: 2 * SIGHT_RANGE };

/** Where a point `share` of the watcher's Sight range away lies, ahead of it and to the north. */
function aheadNorthAt(share: number): { x: number; y: number } {
  const angle = -Math.PI / 6;
  return {
    x: watcher.x + Math.cos(angle) * share * SIGHT_RANGE,
    y: watcher.y + Math.sin(angle) * share * SIGHT_RANGE,
  };
}

/**
 * How far a Player at `share` of the watcher's Sight range turns it in its first tick, with the
 * Thickets given: its heading with the Player there minus its heading without one.
 */
function turnFromPlayerAt(share: number, thickets: readonly Thicket[]): number {
  const { x, y } = aheadNorthAt(share);
  const heading = (withPlayer: boolean) => {
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 400,
      boids: [{ ...watcher, genome: WATCHER_GENOME }],
      thickets,
    });
    if (withPlayer) world.submit({ type: "movePlayer", tick: 0, x, y });
    world.advance(1);
    return world.snapshot().boids[0]?.headingRadians ?? NaN;
  };
  return heading(true) - heading(false);
}

/**
 * How far the Boids in `others` turn the watcher, of `genome`, in its first tick, with the Thickets
 * given: its heading with them there minus its heading alone. The watcher is placed first, so it
 * draws the same wander either way.
 */
function turnFrom(
  genome: Partial<Genome>,
  others: readonly BoidPlacement[],
  thickets: readonly Thicket[],
): number {
  const heading = (placed: readonly BoidPlacement[]) => {
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 400,
      species: [blue, coral],
      boids: [{ ...watcher, speciesId: 0, genome: { ...WATCHER_GENOME, ...genome } }, ...placed],
      thickets,
    });
    world.advance(1);
    return world.snapshot().boids[0]?.headingRadians ?? NaN;
  };
  return heading(others) - heading([]);
}

describe("Thicket's Sight cut", () => {
  it("keeps a Boid inside it from noticing the Player just beyond half its Sight range", () => {
    // Outside Thicket the watcher sees the Player and turns away from it.
    expect(turnFromPlayerAt(0.6, [])).toBeGreaterThan(0);
    expect(turnFromPlayerAt(0.6, [THICKET_ROUND_WATCHER])).toBe(0);
  });

  it("still lets a Boid inside it notice the Player within half its Sight range", () => {
    expect(turnFromPlayerAt(0.4, [THICKET_ROUND_WATCHER])).toBeGreaterThan(0);
  });

  it("leaves a Boid outside it seeing a Boid inside it at its full Sight range", () => {
    const smallCoral: BoidPlacement = {
      ...aheadNorthAt(0.8),
      headingRadians: EAST,
      speciesId: 1,
      genome: { size: 2 },
    };
    // Thicket round the Coral Boid only, well clear of the watcher.
    const thicketRoundCoral: Thicket = { ...aheadNorthAt(0.8), radius: 0.2 * SIGHT_RANGE };

    // A negative smaller Attitude flees what is smaller: the watcher sees the Coral Boid and turns away.
    expect(
      turnFrom({ size: 8, smallerAttitude: -3 }, [smallCoral], [thicketRoundCoral]),
    ).toBeGreaterThan(0);
  });

  it("doesn't change how hard a flockmate a Boid in it still sees pulls it together", () => {
    // Beyond the separation range, so cohesion alone steers the watcher towards it: weakly, so
    // that the turn stays inside its Turning Circle and a harder pull would show.
    const flockmate: BoidPlacement = {
      ...aheadNorthAt(0.45),
      headingRadians: EAST,
      speciesId: 0,
      genome: WATCHER_GENOME,
    };
    const cohering: Partial<Genome> = {
      cohesionWeight: 0.2,
      alignmentWeight: 0,
      separationWeight: 0,
    };

    const inOpenGround = turnFrom(cohering, [flockmate], []);
    expect(inOpenGround).toBeLessThan(0);
    expect(turnFrom(cohering, [flockmate], [THICKET_ROUND_WATCHER])).toBeCloseTo(inOpenGround, 9);
  });

  it("is reported in each Boid's snapshot as how far it sees from where it is", () => {
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 400,
      boids: [
        { ...watcher, genome: WATCHER_GENOME },
        { x: 350, y: 350, headingRadians: EAST, genome: WATCHER_GENOME },
      ],
      thickets: [THICKET_ROUND_WATCHER],
    });

    const [inThicket, inOpenGround] = world.snapshot().boids;
    expect(inThicket?.sightRange).toBeCloseTo(SIGHT_RANGE / 2, 9);
    expect(inOpenGround?.sightRange).toBeCloseTo(SIGHT_RANGE, 9);
    // Its Sight Rating is untouched, so the Sight a Boid pays for stays its whole range.
    expect(inThicket?.genome.sightRating).toBe(inOpenGround?.genome.sightRating);
  });
});
