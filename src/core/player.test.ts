import { describe, expect, it } from "vitest";
import { createWorld, type BoidPlacement, type Genome, type WorldSnapshot } from ".";

const EAST = 0;

// The Boid under test sits at the centre of a roomy walled World, heading east.
const watcher: BoidPlacement = { x: 200, y: 200, headingRadians: EAST };

/**
 * How far a Player at (x, y) turns the watcher in its first tick: its heading with the Player
 * there minus its heading without one. The watcher draws the same wander either way, so the
 * difference is the steering alone.
 */
function turnFromPlayerAt(
  x: number,
  y: number,
  { wraparound = false, genome = {} as Partial<Genome> } = {},
): number {
  const heading = (withPlayer: boolean) => {
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 400,
      wraparound,
      boids: [{ ...watcher, genome }],
    });
    if (withPlayer) world.submit({ type: "movePlayer", tick: 0, x, y });
    world.advance(1);
    return world.snapshot().boids[0]?.headingRadians ?? NaN;
  };
  return heading(true) - heading(false);
}

describe("the Player", () => {
  it("is absent until moved into the World, then reported where it was moved", () => {
    const world = createWorld({ randomSeed: 1, width: 400, height: 300 });
    world.submit({ type: "movePlayer", tick: 3, x: 120, y: 80 });

    world.advance(3);
    expect(world.snapshot().player).toBeUndefined();

    world.advance(1);
    expect(world.snapshot().player).toEqual({ x: 120, y: 80 });
  });

  it("leaves the World when removed, and steers no Boid from there", () => {
    const world = createWorld({ randomSeed: 1, width: 400, height: 400, boids: [watcher] });
    world.submit({ type: "movePlayer", tick: 0, x: watcher.x + 30, y: watcher.y - 20 });
    world.submit({ type: "removePlayer", tick: 0 });
    const alone = createWorld({ randomSeed: 1, width: 400, height: 400, boids: [watcher] });

    world.advance(1);
    alone.advance(1);

    expect(world.snapshot().player).toBeUndefined();
    expect(world.snapshot().boids).toEqual(alone.snapshot().boids);
  });

  it("in Scare mode turns a Boid that sees it away from it", () => {
    // Ahead and to the north: the watcher turns south, away from it.
    expect(turnFromPlayerAt(watcher.x + 30, watcher.y - 20)).toBeGreaterThan(0);
    // Ahead and to the south: the watcher turns north.
    expect(turnFromPlayerAt(watcher.x + 30, watcher.y + 20)).toBeLessThan(0);
  });

  it("draws each Boid's own Attitude towards it: chase, ignore or flee", () => {
    // Ahead and to the north of the watcher.
    const turnWith = (playerAttitude: number) =>
      turnFromPlayerAt(watcher.x + 30, watcher.y - 20, { genome: { playerAttitude } });

    expect(turnWith(2)).toBeLessThan(0);
    expect(turnWith(0)).toBe(0);
    expect(turnWith(-2)).toBeGreaterThan(0);
  });

  it("is fled by Boids of the default Seed", () => {
    const seed = createWorld({ randomSeed: 1, width: 10, height: 10 }).snapshot().species[0]?.seed;

    expect(seed?.playerAttitude).toBeLessThan(0);
  });

  it("leaves a Boid that cannot see it unaffected", () => {
    // Beyond the watcher's Sight range, straight ahead.
    expect(turnFromPlayerAt(watcher.x + 60, watcher.y)).toBe(0);
    // Behind the watcher's Sight cone, however close.
    expect(turnFromPlayerAt(watcher.x - 6, watcher.y + 1)).toBe(0);
  });

  it("scares a Boid that sees it across a wrapping edge", () => {
    const edgeWorld = (withPlayer: boolean) => {
      const world = createWorld({
        randomSeed: 1,
        width: 400,
        height: 400,
        wraparound: true,
        boids: [{ x: 395, y: 200, headingRadians: EAST }],
      });
      // Just across the edge, ahead and to the north.
      if (withPlayer) world.submit({ type: "movePlayer", tick: 0, x: 20, y: 185 });
      world.advance(1);
      return world.snapshot().boids[0]?.headingRadians ?? NaN;
    };

    expect(edgeWorld(true) - edgeWorld(false)).toBeGreaterThan(0);
  });

  it("is kept inside the World when moved beyond its edge", () => {
    const world = createWorld({ randomSeed: 1, width: 400, height: 300 });
    world.submit({ type: "movePlayer", tick: 0, x: -50, y: 900 });

    world.advance(1);

    expect(world.snapshot().player).toEqual({ x: 0, y: 300 });
  });

  it("in Scare mode keeps a Boid heading its way further off than its path would pass", () => {
    // The watcher's straight path passes 15 World units south of where the Player stands.
    const spot = { x: watcher.x + 45, y: watcher.y - 15 };
    const closestApproach = (withPlayer: boolean) => {
      const world = createWorld({ randomSeed: 1, width: 400, height: 400, boids: [watcher] });
      if (withPlayer) world.submit({ type: "movePlayer", tick: 0, ...spot });
      let closest = Infinity;
      for (let tick = 0; tick < 60; tick++) {
        world.advance(1);
        const boid = world.snapshot().boids[0];
        if (boid) closest = Math.min(closest, Math.hypot(boid.x - spot.x, boid.y - spot.y));
      }
      return closest;
    };

    expect(closestApproach(true)).toBeGreaterThan(closestApproach(false) + 10);
  });

  it("in Scare mode never kills a Boid or costs it Energy, however long it chases a flock", () => {
    // No Mutation, so the Boids start with no Spread: alike, none starves before the others.
    const flock = () =>
      createWorld({
        randomSeed: 3,
        width: 400,
        height: 300,
        boidCount: 120,
        environment: { mutationRate: 0 },
      });
    const world = flock();
    // The same flock with no Player, which spends only on living and moving.
    const alone = flock();
    // As long as a Spawned Boid lives on the Energy it starts with: the World has no Food.
    for (let tick = 0; tick < 600; tick++) {
      // Sweep back and forth through the World, so it runs into Boids over and over.
      const sweep = (tick % 200) / 200;
      world.submit({
        type: "movePlayer",
        tick,
        x: 400 * sweep,
        y: 150 + 100 * Math.sin(tick / 30),
      });
    }
    const energies = (snapshot: WorldSnapshot) => snapshot.boids.map((boid) => boid.energy);

    for (let checkpoint = 0; checkpoint < 6; checkpoint++) {
      world.advance(100);
      alone.advance(100);
      expect(world.snapshot().boids).toHaveLength(120);
      expect(energies(world.snapshot())).toEqual(energies(alone.snapshot()));
    }
    // Energy really was being spent all along, so the Player had every chance to add to it.
    expect(Math.max(...energies(world.snapshot()))).toBeLessThan(
      Math.min(...energies(flock().snapshot())),
    );
  });
});
