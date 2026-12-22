import { describe, expect, it } from "vitest";
import {
  createWorld,
  massAndTurningCircleOf,
  type BoidPlacement,
  type Genome,
  type InitialConditions,
} from ".";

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

/** Placements of Boids with each of `genomes`, spread apart in a roomy World. */
function spreadOut(genomes: Partial<Genome>[]): BoidPlacement[] {
  return genomes.map((genome, i) => boidAt(200 + i * 150, 200 + i * 150, genome));
}

/**
 * Energy each Boid with one of `genomes` spends moving over 10 ticks at the default movement cost:
 * what it drains then, less what it drains when moving is free.
 */
function movingDrainOf(genomes: Partial<Genome>[]): number[] {
  const boids = spreadOut(genomes);
  const living = drainOver({ ...roomy, environment: { movementCost: 0 }, boids });
  return drainOver({ ...roomy, boids }).map((drain, i) => drain - (living[i] ?? NaN));
}

/** Energy each Boid with one of `genomes` spends living over 10 ticks, with moving free. */
function livingDrainOf(genomes: Partial<Genome>[]): number[] {
  return drainOver({ ...roomy, environment: { movementCost: 0 }, boids: spreadOut(genomes) });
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

  it("charges a Boid for its Bite every tick, in proportion to the Bite, with nothing to Bite", () => {
    // Bite adds no Mass, so the difference is the Bite's own Energy cost.
    const [noBite = NaN, bite2 = NaN, bite4 = NaN] = livingDrainOf([
      { bite: 0 },
      { bite: 2 },
      { bite: 4 },
    ]);

    expect(bite2).toBeGreaterThan(noBite);
    expect(bite4 - noBite).toBeCloseTo(2 * (bite2 - noBite), 9);
  });

  it("charges nothing for speed when moving is free, however heavy the Boid", () => {
    const [slow = NaN, fast = NaN, bigAndSlow = NaN, bigAndFast = NaN] = livingDrainOf([
      { speed: 0.5 },
      { speed: 3 },
      { speed: 0.5, size: 12, toughness: 8 },
      { speed: 3, size: 12, toughness: 8 },
    ]);

    // Speed costs Energy only through moving, so the Environment's movement cost fully controls it.
    expect(fast).toBeCloseTo(slow, 10);
    expect(bigAndFast).toBeCloseTo(bigAndSlow, 10);
  });

  it("drains more living for a heavier Boid, but less than in proportion to its Mass", () => {
    // Heavier by size, and heavier by Toughness at one size.
    const heavier: Pick<Genome, "speed" | "size" | "toughness">[][] = [
      [4, 8, 12].map((size) => ({ speed: 1, size, toughness: 0 })),
      [0, 4, 8].map((toughness) => ({ speed: 1, size: 4, toughness })),
    ];
    for (const genomes of heavier) {
      const drains = livingDrainOf(genomes);
      const masses = genomes.map((genome) => massAndTurningCircleOf(genome).mass);
      // What each extra unit of Mass adds to living, from the lightest to the middle Boid, and from
      // the middle to the heaviest.
      const [lighterStep = NaN, heavierStep = NaN] = [0, 1].map(
        (i) =>
          ((drains[i + 1] ?? NaN) - (drains[i] ?? NaN)) /
          ((masses[i + 1] ?? NaN) - (masses[i] ?? NaN)),
      );

      expect(drains[1]).toBeGreaterThan(drains[0] ?? NaN);
      expect(drains[2]).toBeGreaterThan(drains[1] ?? NaN);
      // Each extra unit of Mass costs clearly less to keep alive than the one before.
      expect(heavierStep).toBeLessThan(lighterStep * 0.95);
    }
  });

  it("charges a tougher Boid more to live and to move than a less tough one of the same size", () => {
    const genomes = [{ toughness: 1 }, { toughness: 6 }];
    const [lessToughLiving = NaN, tougherLiving = NaN] = livingDrainOf(genomes);
    const [lessToughMoving = NaN, tougherMoving = NaN] = movingDrainOf(genomes);

    expect(tougherLiving).toBeGreaterThan(lessToughLiving);
    expect(tougherMoving).toBeGreaterThan(lessToughMoving);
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

  it("drains more moving for a big, fast Boid than for a big, slow one or a small, fast one", () => {
    const [bigAndFast = NaN, bigAndSlow = NaN, smallAndFast = NaN] = movingDrainOf([
      { size: 10, speed: 3 },
      { size: 10, speed: 1 },
      { size: 3, speed: 3 },
    ]);

    expect(bigAndFast).toBeGreaterThan(bigAndSlow);
    expect(bigAndFast).toBeGreaterThan(smallAndFast);
    // Moving costs Mass × speed²: three times the speed costs nine times as much.
    expect(bigAndFast / bigAndSlow).toBeCloseTo(9, 6);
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
