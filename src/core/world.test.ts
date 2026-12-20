import { describe, expect, it } from "vitest";
import { createWorld, type WorldSnapshot } from ".";

const conditions = { width: 400, height: 300, boidCount: 50 };

function expectInside(snapshot: WorldSnapshot): void {
  const escaped = snapshot.boids.filter(
    (boid) => boid.x < 0 || boid.x > snapshot.width || boid.y < 0 || boid.y > snapshot.height,
  );
  expect(escaped, `Boids outside the World at tick ${snapshot.tick}`).toEqual([]);
}

describe("World", () => {
  it("starts at tick 0 with the requested Boids inside the World", () => {
    const snapshot = createWorld({ randomSeed: 1, ...conditions }).snapshot();

    expect(snapshot.tick).toBe(0);
    expect(snapshot.width).toBe(400);
    expect(snapshot.height).toBe(300);
    expect(snapshot.boids).toHaveLength(50);
    expectInside(snapshot);
  });

  it("advances by the requested number of ticks", () => {
    const world = createWorld({ randomSeed: 1, ...conditions });

    world.advance(10);
    world.advance(5);

    expect(world.snapshot().tick).toBe(15);
  });

  it("moves Boids as ticks advance", () => {
    const world = createWorld({ randomSeed: 1, ...conditions });
    const before = world.snapshot();

    world.advance(1);

    expect(world.snapshot().boids).not.toEqual(before.boids);
  });

  it("gives identical snapshots for the same random seed and actions", () => {
    const run = () => {
      const world = createWorld({ randomSeed: 42, ...conditions });
      world.submit({ type: "spawn", tick: 3, x: 100, y: 100 });
      world.submit({ type: "spawn", tick: 120, x: 200, y: 50 });
      world.advance(500);
      return world.snapshot();
    };

    expect(run()).toEqual(run());
  });

  it("gives the same outcome however the ticks are batched", () => {
    const inOneGo = createWorld({ randomSeed: 7, ...conditions });
    inOneGo.submit({ type: "spawn", tick: 25, x: 10, y: 10 });
    inOneGo.advance(100);

    const tickByTick = createWorld({ randomSeed: 7, ...conditions });
    tickByTick.submit({ type: "spawn", tick: 25, x: 10, y: 10 });
    for (let i = 0; i < 100; i++) tickByTick.advance(1);

    expect(tickByTick.snapshot()).toEqual(inOneGo.snapshot());
  });

  it("diverges for different random seeds", () => {
    const a = createWorld({ randomSeed: 1, ...conditions });
    const b = createWorld({ randomSeed: 2, ...conditions });

    a.advance(100);
    b.advance(100);

    expect(a.snapshot().boids).not.toEqual(b.snapshot().boids);
  });

  it("Spawns a Boid at the tick its action is stamped with", () => {
    const world = createWorld({ randomSeed: 1, ...conditions });
    world.submit({ type: "spawn", tick: 10, x: 123, y: 45 });

    world.advance(10);
    expect(world.snapshot().boids).toHaveLength(50);

    world.advance(1);
    expect(world.snapshot().boids).toHaveLength(51);
  });

  it("rejects an action stamped with a tick that has already run", () => {
    const world = createWorld({ randomSeed: 1, ...conditions });
    world.advance(5);

    expect(() => world.submit({ type: "spawn", tick: 4, x: 0, y: 0 })).toThrow(RangeError);
  });

  it("keeps Boids inside a walled World", () => {
    const world = createWorld({ randomSeed: 99, width: 60, height: 40, boidCount: 200 });
    world.submit({ type: "spawn", tick: 0, x: 0, y: 0 });
    world.submit({ type: "spawn", tick: 0, x: 60, y: 40 });

    for (let tick = 0; tick < 2_000; tick++) {
      world.advance(1);
      expectInside(world.snapshot());
    }
  });

  it("keeps a Spawned Boid inside the World even when placed outside it", () => {
    const world = createWorld({ randomSeed: 5, width: 50, height: 50, boidCount: 0 });
    world.submit({ type: "spawn", tick: 0, x: -20, y: 80 });

    world.advance(1);

    expect(world.snapshot().boids).toHaveLength(1);
    expectInside(world.snapshot());
  });
});
