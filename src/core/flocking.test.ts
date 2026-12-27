import { describe, expect, it } from "vitest";
import { createWorld, type BoidPlacement, type BoidSnapshot, type WorldSnapshot } from ".";

const EAST = 0;
const NORTH_EAST = -Math.PI / 4;
const NORTH = -Math.PI / 2;

// The Boid under test sits at the centre of a roomy walled World, heading east.
const watcher: BoidPlacement = { x: 200, y: 200, headingRadians: EAST };

/**
 * How far the other Boid turns the watcher in one tick: its heading beside the other Boid minus
 * its heading alone. The watcher draws the same wander on its first tick either way, so the
 * difference is the steering alone.
 */
function turnFrom(
  other: BoidPlacement,
  {
    watching = watcher,
    wraparound = false,
    herding,
  }: { watching?: BoidPlacement; wraparound?: boolean; herding?: number } = {},
): number {
  const heading = (boids: readonly BoidPlacement[]) => {
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 400,
      wraparound,
      // No Mutation, so the other Boid starts as an exact copy of its Seed, drawing nothing.
      environment: { mutationRate: 0 },
      species: [
        {
          name: "Blue",
          colour: "#7fd4ff",
          seed: herding === undefined ? {} : { herding },
        },
        { name: "Coral", colour: "#ff8a7a" },
      ],
      boids,
    });
    world.advance(1);
    return world.snapshot().boids[0]?.headingRadians ?? NaN;
  };
  return heading([watching, other]) - heading([watching]);
}

/** The watcher as the World reports it before any tick. */
function watcherSnapshot(): BoidSnapshot | undefined {
  const world = createWorld({
    randomSeed: 1,
    width: 400,
    height: 400,
    environment: { mutationRate: 0 },
    boids: [watcher],
  });
  return world.snapshot().boids[0];
}

/** Average agreement in heading (1 = identical, 0 = unrelated) between Boids near each other. */
function neighbourAlignment(snapshot: WorldSnapshot, range: number): number {
  let total = 0;
  let pairs = 0;
  for (const a of snapshot.boids) {
    for (const b of snapshot.boids) {
      if (a === b || Math.hypot(a.x - b.x, a.y - b.y) > range) continue;
      total += Math.cos(a.headingRadians - b.headingRadians);
      pairs++;
    }
  }
  return pairs === 0 ? 0 : total / pairs;
}

describe("Sight", () => {
  it("is reported for each Boid as a range and a cone width", () => {
    const boid = watcherSnapshot();

    expect(boid?.sightRange).toBeGreaterThan(0);
    expect(boid?.sightConeWidthRadians).toBeGreaterThan(0);
    expect(boid?.sightConeWidthRadians).toBeLessThan(Math.PI * 2);
  });

  it("lets a Boid ignore another Boid beyond its Sight range", () => {
    const range = watcherSnapshot()?.sightRange;
    if (range === undefined) throw new Error("no Boid");

    expect(turnFrom({ x: watcher.x + range + 5, y: watcher.y, headingRadians: NORTH })).toBe(0);
    expect(turnFrom({ x: watcher.x + range - 5, y: watcher.y, headingRadians: NORTH })).not.toBe(0);
  });

  it("lets a Boid ignore another Boid behind its Sight cone, however close", () => {
    expect(turnFrom({ x: watcher.x - 6, y: watcher.y, headingRadians: NORTH })).toBe(0);
    expect(turnFrom({ x: watcher.x - 6, y: watcher.y + 1, headingRadians: NORTH })).toBe(0);
  });
});

describe("Flocking Rules", () => {
  it("a herding Boid steers towards and aligns with its own Species", () => {
    // 40 units ahead to the north, heading north: cohesion and alignment both turn the watcher north.
    const flockmate = { x: watcher.x + 40, y: watcher.y - 20, headingRadians: NORTH };

    expect(turnFrom(flockmate, { herding: 2 })).toBeLessThan(0);
  });

  it("an avoiding Boid steers away from its own Species", () => {
    // The same flockmate: an avoiding Boid turns south, away from it, and does not align.
    const flockmate = { x: watcher.x + 40, y: watcher.y - 20, headingRadians: NORTH };

    expect(turnFrom(flockmate, { herding: -2 })).toBeGreaterThan(0);
  });

  it("a Boid that ignores its Species still keeps its distance", () => {
    // Inside the separation range, ahead and to the north: the watcher turns south.
    expect(
      turnFrom({ x: watcher.x + 5, y: watcher.y - 5, headingRadians: EAST }, { herding: 0 }),
    ).toBeGreaterThan(0);
    // Beyond it, nothing turns the watcher.
    expect(
      turnFrom({ x: watcher.x + 40, y: watcher.y - 20, headingRadians: NORTH }, { herding: 0 }),
    ).toBe(0);
  });

  it("apply only between Boids of the same Species", () => {
    // Close enough ahead for separation, alignment and cohesion all to turn the watcher.
    const near = { x: watcher.x + 10, y: watcher.y - 8, headingRadians: NORTH_EAST };

    expect(turnFrom({ ...near, speciesId: 0 })).not.toBe(0);
    expect(turnFrom({ ...near, speciesId: 1 })).toBe(0);
  });

  it("steers a Boid by the flockmates it sees across a wrapping edge", () => {
    const edgeWatcher: BoidPlacement = { x: 395, y: 200, headingRadians: EAST };
    // Just across the edge, ahead and to the north: cohesion turns the watcher north.
    const turn = turnFrom(
      { x: 25, y: 180, headingRadians: EAST },
      { watching: edgeWatcher, wraparound: true },
    );

    expect(turn).toBeLessThan(0);
  });

  it("make a scattered World of Boids form flocks", () => {
    // Wraparound keeps Walls from breaking flocks up, so this measures flocking alone.
    const world = createWorld({
      randomSeed: 21,
      width: 400,
      height: 300,
      boidCount: 150,
      wraparound: true,
    });
    const before = neighbourAlignment(world.snapshot(), 30);

    world.advance(600);

    expect(Math.abs(before)).toBeLessThan(0.3);
    expect(neighbourAlignment(world.snapshot(), 30)).toBeGreaterThan(0.6);
  });

  it("give the same outcome for the same random seed with many Boids", () => {
    const run = () => {
      const world = createWorld({ randomSeed: 5, width: 800, height: 600, boidCount: 500 });
      world.advance(200);
      return world.snapshot();
    };

    expect(run()).toEqual(run());
  });
});
