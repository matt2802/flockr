import { describe, expect, it } from "vitest";
import { createWorld, type BoidPlacement, type Genome, type InitialConditions } from ".";

const EAST = 0;

// A roomy walled World, so a Boid in its middle meets no Wall for a while.
const roomy = { randomSeed: 1, width: 1000, height: 1000 } as const;

function boidAt(x: number, y: number, genome?: Partial<Genome>): BoidPlacement {
  return { x, y, headingRadians: EAST, ...(genome && { genome }) };
}

/** Energy each Boid of a fresh World lost in its first `ticks` ticks, in placement order. */
function drainOver(conditions: InitialConditions, ticks = 10): number[] {
  const world = createWorld(conditions);
  const before = world.snapshot().boids.map((boid) => boid.energy);
  world.advance(ticks);
  return world.snapshot().boids.map((boid, i) => (before[i] ?? NaN) - boid.energy);
}

describe("Energy", () => {
  it("is held by every Boid in the snapshot, and drains as the Boid lives", () => {
    const world = createWorld({ ...roomy, boidCount: 6 });
    world.submit({ type: "spawn", tick: 0, speciesId: 0, x: 500, y: 500 });
    world.advance(1);
    const start = world.snapshot().boids.map((boid) => boid.energy);

    world.advance(10);

    expect(start).toHaveLength(7);
    for (const energy of start) expect(energy).toBeGreaterThan(0);
    world.snapshot().boids.forEach((boid, i) => {
      expect(boid.energy).toBeLessThan(start[i] ?? NaN);
    });
  });

  it("drains faster from a more expensive Genome", () => {
    const [plain, big, farSighted] = drainOver({
      ...roomy,
      boids: [
        boidAt(200, 200),
        boidAt(500, 500, { size: 12 }),
        // Further Sight at the default cone width, still inside the Sight area cap.
        boidAt(800, 800, { sightRange: 60 }),
      ],
    });

    expect(big).toBeGreaterThan(plain ?? NaN);
    expect(farSighted).toBeGreaterThan(plain ?? NaN);
  });

  it("drains faster from a faster Genome, even when moving is free", () => {
    const [slow, fast] = drainOver({
      ...roomy,
      environment: { movementCost: 0 },
      boids: [boidAt(300, 300, { speed: 0.5 }), boidAt(700, 700, { speed: 3 })],
    });

    // Speed is a physical Trait, so it costs Energy of its own, not just through moving.
    expect(fast).toBeGreaterThan(slow ?? NaN);
  });

  it("drains faster while moving than from living alone", () => {
    const slowAndFast = {
      ...roomy,
      boids: [boidAt(300, 300, { speed: 0.5 }), boidAt(700, 700, { speed: 3 })],
    };
    const [slowWhenMovingIsFree = NaN, fastWhenMovingIsFree = NaN] = drainOver({
      ...slowAndFast,
      environment: { movementCost: 0 },
    });
    const [slow = NaN, fast = NaN] = drainOver(slowAndFast);

    // Living and Traits cost Energy even when moving is free.
    expect(slowWhenMovingIsFree).toBeGreaterThan(0);
    // Moving costs Energy on top of that, more for the Boid that covers more ground.
    expect(slow).toBeGreaterThan(slowWhenMovingIsFree);
    expect(fast - fastWhenMovingIsFree).toBeGreaterThan(slow - slowWhenMovingIsFree);
  });
});

describe("Death", () => {
  it("removes a Boid when its Energy runs out, and leaves the rest", () => {
    // Learn the drain per tick of a default Boid from the World itself.
    const [perTick = NaN] = drainOver({ ...roomy, boids: [boidAt(500, 500)] }, 1);
    const world = createWorld({
      ...roomy,
      boids: [boidAt(200, 200), { ...boidAt(500, 500), energy: perTick * 2.5 }],
    });

    world.advance(2);
    expect(world.snapshot().boids).toHaveLength(2);

    world.advance(1);
    const survivors = world.snapshot().boids;
    expect(survivors).toHaveLength(1);
    expect(survivors[0]?.x).toBeLessThan(400);
  });

  it("comes on the first tick to a Boid placed with no Energy", () => {
    const world = createWorld({ ...roomy, boids: [{ ...boidAt(500, 500), energy: 0 }] });

    world.advance(1);

    expect(world.snapshot().boids).toEqual([]);
  });
});

describe("Extinct", () => {
  const species = [
    { name: "Blue", colour: "#7fd4ff" },
    { name: "Coral", colour: "#ff8a7a" },
  ];

  it("marks a Species whose last Boid dies, which stays listed", () => {
    const world = createWorld({
      ...roomy,
      species,
      boids: [
        { ...boidAt(200, 200), speciesId: 0 },
        { ...boidAt(500, 500), speciesId: 1, energy: 0.001 },
      ],
    });
    expect(world.snapshot().species.map((entry) => entry.extinct)).toEqual([false, false]);

    world.advance(1);

    expect(world.snapshot().species).toMatchObject([
      { name: "Blue", population: 1, extinct: false },
      { name: "Coral", population: 0, extinct: true, averageTraits: null },
    ]);
  });

  it("is not said of a Species that has never had a Boid, and ends when it is Spawned again", () => {
    const world = createWorld({
      ...roomy,
      species,
      boids: [{ ...boidAt(500, 500), energy: 0.001 }],
    });
    world.submit({ type: "spawn", tick: 5, speciesId: 0, x: 300, y: 300 });

    world.advance(1);
    expect(world.snapshot().species.map((entry) => entry.extinct)).toEqual([true, false]);

    world.advance(5);
    expect(world.snapshot().species.map((entry) => entry.extinct)).toEqual([false, false]);
  });
});

describe("the Environment", () => {
  it("starts at its defaults, with any parts of it the World is given", () => {
    expect(createWorld(roomy).snapshot().environment.movementCost).toBe(1);
    expect(
      createWorld({ ...roomy, environment: { movementCost: 2.5 } }).snapshot().environment
        .movementCost,
    ).toBe(2.5);
  });

  it("applies a movement cost change from the tick it is stamped with, touching no Genome", () => {
    const world = createWorld({ ...roomy, boids: [boidAt(500, 500)] });
    world.submit({ type: "setEnvironment", tick: 10, environment: { movementCost: 4 } });
    const energyAt = () => world.snapshot().boids[0]?.energy ?? NaN;

    const start = energyAt();
    world.advance(10);
    const beforeChange = energyAt();
    const genomeBefore = world.snapshot().boids[0]?.genome;
    world.advance(10);
    const afterChange = energyAt();

    expect(world.snapshot().environment.movementCost).toBe(4);
    expect(beforeChange - afterChange).toBeGreaterThan(start - beforeChange);
    expect(world.snapshot().boids[0]?.genome).toEqual(genomeBefore);
  });

  it("keeps a movement cost inside its bounds and ignores one that isn't a number", () => {
    const world = createWorld(roomy);
    world.submit({ type: "setEnvironment", tick: 0, environment: { movementCost: -3 } });
    world.submit({ type: "setEnvironment", tick: 1, environment: { movementCost: NaN } });

    world.advance(2);

    expect(world.snapshot().environment.movementCost).toBe(0);
  });
});
