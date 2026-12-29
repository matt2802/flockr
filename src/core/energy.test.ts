import { describe, expect, it } from "vitest";
import { ratingForPower } from "../../tests/seamHelpers";
import {
  createWorld,
  massLawsOf,
  physiqueOf,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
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

/** Energy each Boid of a fresh World spent in its first `ticks` ticks, in placement order. */
function spentOver(conditions: InitialConditions, ticks = 10): number[] {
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
 * what it spends then, less what it spends when moving is free.
 */
function movingCostOf(genomes: Partial<Genome>[]): number[] {
  const boids = spreadOut(genomes);
  const living = spentOver({ ...roomy, environment: { movementCost: 0 }, boids });
  return spentOver({ ...roomy, boids }).map((spent, i) => spent - (living[i] ?? NaN));
}

/** Energy each Boid with one of `genomes` spends living over 10 ticks, with moving free. */
function livingCostOf(genomes: Partial<Genome>[]): number[] {
  return spentOver({ ...roomy, environment: { movementCost: 0 }, boids: spreadOut(genomes) });
}

describe("Energy", () => {
  it("is held by every Boid in the snapshot, and is spent as the Boid lives", () => {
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

  it("is spent faster by a more expensive Genome", () => {
    const [plain, big, farSighted] = spentOver({
      ...roomy,
      boids: [
        boidAt(200, 200),
        boidAt(500, 500, { size: 12 }),
        // A higher Sight Rating, which costs more Power.
        boidAt(800, 800, { sightRating: 12 }),
      ],
    });

    expect(big).toBeGreaterThan(plain ?? NaN);
    expect(farSighted).toBeGreaterThan(plain ?? NaN);
  });

  it("charges a Boid for its Bite Rating every tick through its Power, more for each point, with nothing to Bite", () => {
    // Bite adds no Mass, so the difference is what its Power costs.
    const [noBite = NaN, plainBite = NaN, topBite = NaN] = livingCostOf([
      { biteRating: 0 },
      { biteRating: 10 },
      { biteRating: 20 },
    ]);

    expect(plainBite).toBeGreaterThan(noBite);
    expect(topBite - plainBite).toBeGreaterThan(plainBite - noBite);
  });

  it("charges speed through Power alone when moving is free, however heavy the Boid", () => {
    // Speed and Bite Ratings swapped, so each pair has the same Power, and neither adds Mass.
    const fastBuild = { sprintRating: 15, biteRating: 5 };
    const slowBuild = { sprintRating: 5, biteRating: 15 };
    const heavy = { size: 12, toughnessRating: 20 };
    const [slow = NaN, fast = NaN, bigAndSlow = NaN, bigAndFast = NaN] = livingCostOf([
      slowBuild,
      fastBuild,
      { ...slowBuild, ...heavy },
      { ...fastBuild, ...heavy },
    ]);

    // Beyond its Power, speed costs Energy only through moving, so the Environment's movement cost
    // fully controls it.
    expect(fast).toBeCloseTo(slow, 10);
    expect(bigAndFast).toBeCloseTo(bigAndSlow, 10);
  });

  it("costs a heavier Boid more Upkeep for living, but less than in proportion to its Mass", () => {
    // Heavier by size, and heavier by Toughness at one size, its Bite Rating lowered as its
    // Toughness Rating rises so that its Power stays the same and only its Mass changes.
    const allInToughnessAndBite = { sprintRating: 0, sightRating: 0, toughnessRating: 20 };
    const { power } = physiqueOf({
      ...PLAIN_HERBIVORE_SEED,
      ...allInToughnessAndBite,
      biteRating: 0,
    });
    const heavier: Partial<Genome>[][] = [
      [4, 8, 12].map((size) => ({ size, toughnessRating: 0 })),
      [0, 13, 20].map((toughnessRating) => {
        const genome = { ...allInToughnessAndBite, toughnessRating };
        return { ...genome, biteRating: ratingForPower(genome, "biteRating", power) };
      }),
    ];
    for (const genomes of heavier) {
      const costs = livingCostOf(genomes);
      const masses = genomes.map(
        (genome) => massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...genome }).mass,
      );
      // What each extra unit of Mass adds to living, from the lightest to the middle Boid, and from
      // the middle to the heaviest.
      const [lighterStep = NaN, heavierStep = NaN] = [0, 1].map(
        (i) =>
          ((costs[i + 1] ?? NaN) - (costs[i] ?? NaN)) /
          ((masses[i + 1] ?? NaN) - (masses[i] ?? NaN)),
      );

      expect(costs[1]).toBeGreaterThan(costs[0] ?? NaN);
      expect(costs[2]).toBeGreaterThan(costs[1] ?? NaN);
      // Each extra unit of Mass costs clearly less to keep alive than the one before.
      expect(heavierStep).toBeLessThan(lighterStep * 0.95);
    }
  });

  it("charges a tougher Boid more to live and to move than a less tough one of the same size", () => {
    const genomes = [{ toughnessRating: 10 }, { toughnessRating: 20 }];
    const [lessToughLiving = NaN, tougherLiving = NaN] = livingCostOf(genomes);
    const [lessToughMoving = NaN, tougherMoving = NaN] = movingCostOf(genomes);

    expect(tougherLiving).toBeGreaterThan(lessToughLiving);
    expect(tougherMoving).toBeGreaterThan(lessToughMoving);
  });

  it("is spent faster while moving than from living alone", () => {
    const slowAndFast = {
      ...roomy,
      boids: [
        boidAt(300, 300, { sprintRating: ratingOf("sprintRating", 0.5) }),
        boidAt(700, 700, { sprintRating: ratingOf("sprintRating", 3) }),
      ],
    };
    const [slowWhenMovingIsFree = NaN, fastWhenMovingIsFree = NaN] = spentOver({
      ...slowAndFast,
      environment: { movementCost: 0 },
    });
    const [slow = NaN, fast = NaN] = spentOver(slowAndFast);

    // Living costs Energy even when moving is free.
    expect(slowWhenMovingIsFree).toBeGreaterThan(0);
    // Moving costs Energy on top of that, more for the Boid that covers more ground.
    expect(slow).toBeGreaterThan(slowWhenMovingIsFree);
    expect(fast - fastWhenMovingIsFree).toBeGreaterThan(slow - slowWhenMovingIsFree);
  });

  it("costs a big, fast Boid more Upkeep for moving than a big, slow one or a small, fast one", () => {
    const [bigAndFast = NaN, bigAndSlow = NaN, smallAndFast = NaN] = movingCostOf([
      { size: 10, sprintRating: ratingOf("sprintRating", 3) },
      { size: 10, sprintRating: ratingOf("sprintRating", 1) },
      { size: 3, sprintRating: ratingOf("sprintRating", 3) },
    ]);

    expect(bigAndFast).toBeGreaterThan(bigAndSlow);
    expect(bigAndFast).toBeGreaterThan(smallAndFast);
    // Moving costs Mass × speed²: three times the speed costs nine times as much.
    expect(bigAndFast / bigAndSlow).toBeCloseTo(9, 6);
  });
});

describe("Death", () => {
  it("removes a Boid when its Energy runs out, and leaves the rest", () => {
    // Learn the Upkeep per tick of a default Boid from the World itself. With no Mutation, both
    // Worlds' Boids take the default Seed exactly, rather than each its own starting jitter.
    const unvaried = { ...roomy, environment: { mutationRate: 0 } };
    const [perTick = NaN] = spentOver({ ...unvaried, boids: [boidAt(500, 500)] }, 1);
    const world = createWorld({
      ...unvaried,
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
