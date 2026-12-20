import { describe, expect, it } from "vitest";
import { createWorld, type Obstacle, type WorldSnapshot } from ".";

const EAST = 0;

/** Boids inside any Obstacle, or outside the World's Walls. */
function trespassers(snapshot: WorldSnapshot) {
  return snapshot.boids.filter(
    (boid) =>
      boid.x < 0 ||
      boid.x > snapshot.width ||
      boid.y < 0 ||
      boid.y > snapshot.height ||
      snapshot.obstacles.some(
        (obstacle) => Math.hypot(boid.x - obstacle.x, boid.y - obstacle.y) < obstacle.radius,
      ),
  );
}

function expectNoTrespassers(snapshot: WorldSnapshot): void {
  expect(
    trespassers(snapshot),
    `Boids inside an Obstacle or Wall at tick ${snapshot.tick}`,
  ).toEqual([]);
}

describe("Obstacles", () => {
  it("are placed at the tick their action is stamped with and reported in the snapshot", () => {
    const world = createWorld({ randomSeed: 1, width: 400, height: 300 });
    world.submit({ type: "placeObstacle", tick: 5, x: 100, y: 80, radius: 25 });

    world.advance(5);
    expect(world.snapshot().obstacles).toEqual([]);

    world.advance(1);
    expect(world.snapshot().obstacles).toEqual([{ x: 100, y: 80, radius: 25 }]);
  });

  it("can start in the World", () => {
    const obstacles: Obstacle[] = [{ x: 50, y: 60, radius: 10 }];
    const world = createWorld({ randomSeed: 1, width: 400, height: 300, obstacles });

    expect(world.snapshot().obstacles).toEqual(obstacles);
  });

  it("are removed when a removal brush touches them, leaving the rest", () => {
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 300,
      obstacles: [
        { x: 100, y: 100, radius: 20 },
        { x: 300, y: 100, radius: 20 },
      ],
    });
    // The brush's disc overlaps the first Obstacle's edge without reaching its centre.
    world.submit({ type: "removeObstacles", tick: 0, x: 130, y: 100, radius: 15 });

    world.advance(1);

    expect(world.snapshot().obstacles).toEqual([{ x: 300, y: 100, radius: 20 }]);
  });

  it("ignore a placement with no size", () => {
    const world = createWorld({ randomSeed: 1, width: 400, height: 300 });
    world.submit({ type: "placeObstacle", tick: 0, x: 100, y: 80, radius: 0 });

    world.advance(1);

    expect(world.snapshot().obstacles).toEqual([]);
  });

  it("push out Boids they are placed on top of", () => {
    const world = createWorld({
      randomSeed: 4,
      width: 400,
      height: 300,
      boids: [
        { x: 200, y: 150, headingRadians: EAST },
        { x: 210, y: 140, headingRadians: EAST },
      ],
    });
    world.submit({ type: "placeObstacle", tick: 0, x: 205, y: 150, radius: 40 });

    world.advance(1);

    expect(world.snapshot().boids).toHaveLength(2);
    expectNoTrespassers(world.snapshot());
  });

  it("keep Spawned Boids out of them", () => {
    const world = createWorld({
      randomSeed: 6,
      width: 400,
      height: 300,
      obstacles: [{ x: 200, y: 150, radius: 50 }],
      boids: [{ x: 200, y: 150, headingRadians: EAST }],
      boidCount: 100,
    });
    world.submit({ type: "spawn", tick: 0, speciesId: 0, x: 200, y: 150, count: 20, radius: 30 });

    expectNoTrespassers(world.snapshot());
    world.advance(1);
    expect(world.snapshot().boids).toHaveLength(121);
    expectNoTrespassers(world.snapshot());
  });

  it("are never entered by Boids, nor are the Walls crossed", () => {
    const world = createWorld({
      randomSeed: 13,
      width: 300,
      height: 200,
      boidCount: 200,
      obstacles: [
        { x: 80, y: 60, radius: 30 },
        { x: 100, y: 75, radius: 25 },
        { x: 220, y: 140, radius: 40 },
        { x: 0, y: 200, radius: 35 },
      ],
    });
    world.submit({ type: "placeObstacle", tick: 300, x: 150, y: 100, radius: 30 });
    world.submit({ type: "removeObstacles", tick: 900, x: 80, y: 60, radius: 1 });

    for (let tick = 0; tick < 1_500; tick++) {
      world.advance(1);
      expectNoTrespassers(world.snapshot());
    }
  });

  it("are never entered by Boids when the edges wrap", () => {
    const world = createWorld({
      randomSeed: 17,
      width: 200,
      height: 200,
      boidCount: 150,
      wraparound: true,
      obstacles: [
        { x: 100, y: 100, radius: 40 },
        { x: 0, y: 50, radius: 30 },
      ],
    });

    for (let tick = 0; tick < 1_000; tick++) {
      world.advance(1);
      expectNoTrespassers(world.snapshot());
    }
  });

  it("turn a Boid heading for one aside, so it goes round rather than stopping dead", () => {
    const obstacle: Obstacle = { x: 200, y: 150, radius: 30 };
    const world = createWorld({
      randomSeed: 2,
      width: 500,
      height: 300,
      obstacles: [obstacle],
      boids: [{ x: 60, y: 150, headingRadians: EAST }],
    });

    let previous = world.snapshot().boids[0];
    let turnedAside = false;
    for (let tick = 0; tick < 200; tick++) {
      world.advance(1);
      const boid = world.snapshot().boids[0];
      if (!boid || !previous) throw new Error("the Boid vanished");
      // It keeps moving every tick: no stalls against the Obstacle.
      expect(Math.hypot(boid.x - previous.x, boid.y - previous.y)).toBeGreaterThan(1);
      if (Math.abs(boid.y - obstacle.y) > obstacle.radius / 2) turnedAside = true;
      previous = boid;
    }

    expectNoTrespassers(world.snapshot());
    expect(turnedAside).toBe(true);
    // It got past the Obstacle's far side.
    expect(previous?.x).toBeGreaterThan(obstacle.x + obstacle.radius);
  });

  it("turn a Boid away before it touches them", () => {
    const obstacle: Obstacle = { x: 200, y: 150, radius: 30 };
    const world = createWorld({
      randomSeed: 2,
      width: 500,
      height: 300,
      obstacles: [obstacle],
      boids: [{ x: 60, y: 150, headingRadians: EAST }],
    });

    let closest = Infinity;
    for (let tick = 0; tick < 200; tick++) {
      world.advance(1);
      const boid = world.snapshot().boids[0];
      if (!boid) throw new Error("the Boid vanished");
      closest = Math.min(closest, Math.hypot(boid.x - obstacle.x, boid.y - obstacle.y));
    }

    expect(closest).toBeGreaterThan(obstacle.radius + 1);
  });

  it("give the same outcome for the same random seed and actions", () => {
    const run = () => {
      const world = createWorld({ randomSeed: 9, width: 400, height: 300, boidCount: 100 });
      world.submit({ type: "placeObstacle", tick: 10, x: 200, y: 150, radius: 40 });
      world.submit({ type: "removeObstacles", tick: 200, x: 200, y: 150, radius: 5 });
      world.advance(300);
      return world.snapshot();
    };

    expect(run()).toEqual(run());
  });
});

describe("Walls", () => {
  it("turn a Boid heading for one aside before it reaches it", () => {
    const world = createWorld({
      randomSeed: 2,
      width: 400,
      height: 400,
      boids: [{ x: 200, y: 200, headingRadians: EAST + 0.3 }],
    });

    let closest = Infinity;
    for (let tick = 0; tick < 200; tick++) {
      world.advance(1);
      const boid = world.snapshot().boids[0];
      if (!boid) throw new Error("the Boid vanished");
      closest = Math.min(closest, 400 - boid.x, 400 - boid.y);
    }

    expect(closest).toBeGreaterThan(1);
  });
});
