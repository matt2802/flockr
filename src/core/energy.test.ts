import { describe, expect, it } from "vitest";
import { ratingForPower } from "../../tests/seamHelpers";
import {
  CARCASS_ENERGY_PER_MASS,
  createWorld,
  ENVIRONMENT_BOUNDS,
  massLawsOf,
  physiqueOf,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  STARVING_ENERGY_PER_HEALTH,
  TRAIT_BOUNDS,
  type BoidPlacement,
  type BoidSnapshot,
  type CarcassSnapshot,
  type Genome,
  type InitialConditions,
  type World,
} from ".";

const EAST = 0;

// A roomy walled World, so a Boid in its middle meets no Wall for a while.
const roomy = { randomSeed: 1, width: 1000, height: 1000 } as const;

/** So little Energy and Health that the Boid starves on its first Tick, whatever its Traits cost. */
const LAST_GASP = { energy: 0.001, health: 1e-12 } as const;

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

// No Mutation, so that a Spawned Boid and a Child have their Species' Seed exactly, and no Food but
// what a test gives.
const barren = {
  ...roomy,
  environment: {
    mutationRate: 0,
    foodRegrowthRate: 0,
    // So slow a fade that every Carcass is still there to read at the end.
    carcassFadeTicks: ENVIRONMENT_BOUNDS.carcassFadeTicks.max,
  },
  species: [
    { name: "Blue", colour: "#7fd4ff", seed: PLAIN_HERBIVORE_SEED },
    { name: "Coral", colour: "#ff8a7a", seed: PLAIN_CARNIVORE_SEED },
  ],
} as const satisfies Partial<InitialConditions>;

/** The Energy a cruising Boid of `genome` pays in one Tick, learnt from a fed one in a World. */
function upkeepOf(genome: Genome): number {
  return spentOver({ ...barren, boids: [boidAt(500, 500, genome)] }, 1)[0] ?? NaN;
}

/** The Energy a Boid of `genome` leaves as its Carcass when it starves from whole, never Bitten. */
function starvedCarcassOf(genome: Genome): number {
  const { mass, maxHealth } = massLawsOf(genome);
  return mass * CARCASS_ENERGY_PER_MASS - maxHealth * STARVING_ENERGY_PER_HEALTH;
}

/**
 * The meat in the `carcass` of a Boid killed by Bites: all it holds, less the Energy and the Gut the
 * Boid had `before` the Tick that killed it.
 */
function meatIn(carcass: CarcassSnapshot | undefined, before: BoidSnapshot | undefined): number {
  return (carcass?.energyAtDeath ?? NaN) - (before?.energy ?? NaN) - (before?.gut ?? NaN);
}

describe("Starving", () => {
  const upkeep = upkeepOf(PLAIN_HERBIVORE_SEED);
  const burntPerTick = upkeep / STARVING_ENERGY_PER_HEALTH;
  const { mass, maxHealth } = massLawsOf(PLAIN_HERBIVORE_SEED);
  /** The Ticks a whole Boid lives with no Energy. */
  const ticksToStarve = Math.ceil(maxHealth / burntPerTick);

  it("a Boid with no Energy pays its Upkeep from its Health", () => {
    const world = createWorld({
      ...barren,
      boids: [
        { ...boidAt(300, 300, PLAIN_HERBIVORE_SEED), energy: 0 },
        // Has Energy for half its Upkeep, so only the rest comes from its Health.
        { ...boidAt(700, 700, PLAIN_HERBIVORE_SEED), energy: upkeep / 2 },
      ],
    });
    world.advance(1);
    const [starving, runningOut] = world.snapshot().boids;

    expect(starving?.energy).toBe(0);
    expect(maxHealth - (starving?.health ?? NaN)).toBeCloseTo(burntPerTick, 9);
    expect(runningOut?.energy).toBe(0);
    expect(maxHealth - (runningOut?.health ?? NaN)).toBeCloseTo(burntPerTick / 2, 9);
  });

  it("a Boid placed owing Energy starts with none", () => {
    const world = createWorld({
      ...barren,
      boids: [{ ...boidAt(500, 500, PLAIN_HERBIVORE_SEED), energy: -50 }],
    });
    expect(world.snapshot().boids[0]?.energy).toBe(0);
    world.advance(1);
    expect(maxHealth - (world.snapshot().boids[0]?.health ?? NaN)).toBeCloseTo(burntPerTick, 9);
  });

  it("it doesn't sprint from what it flees until it has Energy again", () => {
    /** Whether a herbivore that flees the carnivore just ahead of it sprints on its first Tick. */
    function sprints(energy: number): boolean | undefined {
      const world = createWorld({
        ...barren,
        boids: [
          { ...boidAt(500, 500, { ...PLAIN_HERBIVORE_SEED, dietAttitude: -5 }), energy },
          { ...boidAt(520, 505, { ...PLAIN_CARNIVORE_SEED, biteRating: 0 }), speciesId: 1 },
        ],
      });
      world.advance(1);
      return world.snapshot().boids.find(({ speciesId }) => speciesId === 0)?.sprinting;
    }

    expect(sprints(0)).toBe(false);
    expect(sprints(10)).toBe(true);
  });

  it("it doesn't heal while it has no Energy: each Tick costs it a whole Upkeep of Health", () => {
    // Wounded as well, so there is always Health to heal.
    const world = createWorld({
      ...barren,
      boids: [{ ...boidAt(500, 500, PLAIN_HERBIVORE_SEED), energy: 0, health: maxHealth / 2 }],
    });
    let health = maxHealth / 2;
    for (let tick = 0; tick < 20; tick++) {
      world.advance(1);
      const now = world.snapshot().boids[0]?.health ?? NaN;
      expect(health - now).toBeCloseTo(burntPerTick, 9);
      health = now;
    }
  });

  it("it dies of starvation at Health 0, its Carcass short by what it burnt, and the rest live on", () => {
    const world = createWorld({
      ...barren,
      boids: [
        boidAt(200, 200, PLAIN_HERBIVORE_SEED),
        { ...boidAt(500, 500, PLAIN_HERBIVORE_SEED), energy: 0 },
      ],
    });

    world.advance(ticksToStarve - 1);
    expect(world.snapshot().boids).toHaveLength(2);
    expect(world.snapshot().tallies.starvations).toBe(0);

    world.advance(1);
    const { boids, tallies, carcasses } = world.snapshot();
    expect(boids).toHaveLength(1);
    expect(boids[0]?.energy).toBeGreaterThan(0);
    expect(tallies.starvations).toBe(1);
    expect(tallies.kills).toBe(0);
    expect(carcasses).toHaveLength(1);
    expect(carcasses[0]?.energyAtDeath).toBeCloseTo(starvedCarcassOf(PLAIN_HERBIVORE_SEED), 9);
  });

  it("only what it burnt is gone from its Carcass, not what Bites took", () => {
    // Placed short of Health, as if Bites had already wounded it.
    const health = 1.5 * burntPerTick;
    const world = createWorld({
      ...barren,
      boids: [{ ...boidAt(500, 500, PLAIN_HERBIVORE_SEED), energy: 0, health }],
    });
    world.advance(2);
    const { carcasses } = world.snapshot();

    // It burns only the Health it has left on its last Tick, less than a whole Upkeep of it.
    expect(carcasses[0]?.energyAtDeath).toBeCloseTo(
      mass * CARCASS_ENERGY_PER_MASS - health * STARVING_ENERGY_PER_HEALTH,
      9,
    );
  });

  /** Grows Food fast all round the World's first Boid, and returns the Food Patch it grows in. */
  function growMeadow(world: World): { x: number; y: number; radius: number } {
    const { tick, boids } = world.snapshot();
    const meadow = { x: boids[0]?.x ?? NaN, y: boids[0]?.y ?? NaN, radius: 100 };
    world.submit({ type: "paintFoodPatch", tick, ...meadow });
    const { max } = ENVIRONMENT_BOUNDS.foodRegrowthRate;
    world.submit({ type: "setEnvironment", tick, environment: { foodRegrowthRate: max } });
    return meadow;
  }

  it("a Boid that starved, ate and healed whole leaves a whole Carcass", () => {
    /**
     * The meat of the Carcass a grazer placed with `energy` leaves, killed by a pack Spawned on it
     * once it is fed and whole.
     */
    function meatOnceWhole(energy: number): number {
      const grazer = { ...PLAIN_HERBIVORE_SEED, sprintRating: 0 };
      const killer: Partial<Genome> = { similarAttitude: 5, sprintRating: 0, biteRating: 20 };
      const world = createWorld({
        ...barren,
        species: [
          barren.species[0],
          { ...barren.species[1], seed: { ...PLAIN_CARNIVORE_SEED, ...killer } },
        ],
        boids: [{ ...boidAt(500, 500, grazer), energy }],
      });
      const alive = () => world.snapshot().boids.find(({ speciesId }) => speciesId === 0);

      world.advance(50);
      expect(alive()?.healthFraction === 1).toBe(energy > 0);
      const meadow = growMeadow(world);
      for (let tick = 0; tick < 1_000 && !(tick > 200 && alive()?.healthFraction === 1); tick++) {
        world.advance(1);
      }
      let before = alive();
      expect(before?.healthFraction).toBe(1);

      const { tick } = world.snapshot();
      const { x = NaN, y = NaN } = before ?? {};
      world.submit({ type: "eraseFoodPatches", tick, ...meadow });
      world.submit({ type: "spawn", tick, speciesId: 1, x, y, count: 5 });
      for (let waits = 0; waits < 200; waits++) {
        world.advance(1);
        const [carcass] = world.snapshot().carcasses;
        if (carcass) return meatIn(carcass, before);
        before = alive();
      }
      throw new Error("the pack never killed the grazer");
    }

    const neverStarved = meatOnceWhole(5);
    expect(neverStarved).toBeCloseTo(mass * CARCASS_ENERGY_PER_MASS, 9);
    expect(meatOnceWhole(0)).toBeCloseTo(neverStarved, 9);
  });

  it("a Child starts with nothing burnt, and its parent keeps what it has burnt", () => {
    // As big as can be, so it takes longer to heal than to digest enough to reproduce. Once it has
    // burnt most of its Health, it swallows what small Boids are Spawned on it.
    const parent: Genome = {
      ...PLAIN_CARNIVORE_SEED,
      size: TRAIT_BOUNDS.size.max,
      sprintRating: 0,
      biteRating: 0,
      smallerAttitude: 0,
    };
    const prey: Genome = { ...PLAIN_HERBIVORE_SEED, size: 5, sprintRating: 0 };
    // Hunts it, is too heavy for it to swallow, and eats no Carcass.
    const killer: Genome = {
      ...PLAIN_CARNIVORE_SEED,
      size: 8,
      sprintRating: 0,
      biteRating: 20,
      largerAttitude: 5,
      carcassAttitude: 0,
    };
    const { mass, maxHealth, gutCapacity, healthHealedPerTick } = massLawsOf(parent);
    const preyLaws = massLawsOf(prey);
    const preyWorth = preyLaws.mass * CARCASS_ENERGY_PER_MASS + preyLaws.reproductionEnergy / 2;
    const world = createWorld({
      ...barren,
      species: [
        { ...barren.species[0], seed: prey },
        { ...barren.species[1], seed: parent },
        { name: "Green", colour: "#7fff7f", seed: killer },
      ],
      boids: [{ ...boidAt(500, 500, parent), speciesId: 1, energy: 0 }],
    });
    const big = () => world.snapshot().boids.filter(({ speciesId }) => speciesId === 1);
    const advanceUntil = (done: () => boolean) => {
      for (let ticks = 0; ticks < 20_000 && !done(); ticks++) world.advance(1);
      expect(done()).toBe(true);
    };

    advanceUntil(() => (big()[0]?.health ?? NaN) < maxHealth / 10);
    // It fills its Gut, and again once that is half digested.
    for (const share of [1, 0.5]) {
      advanceUntil(() => (big()[0]?.gut ?? NaN) <= (1 - share) * gutCapacity);
      const { x = NaN, y = NaN } = big()[0] ?? {};
      const count = Math.floor((share * gutCapacity) / preyWorth);
      world.submit({ type: "spawn", tick: world.snapshot().tick, speciesId: 0, x, y, count });
      world.advance(count);
    }
    advanceUntil(() => big().length === 2);
    const [parentAfter, child] = big();
    expect(parentAfter?.healthFraction).toBeLessThan(0.95);
    expect(child?.healthFraction).toBe(1);

    // A pack Spawned on the two kills both before the parent can heal far. Nothing has Bitten it
    // until now, so all the Health it lacks is burnt.
    const bornTick = world.snapshot().tick;
    const { x = NaN, y = NaN } = parentAfter ?? {};
    world.submit({ type: "spawn", tick: bornTick, speciesId: 2, x, y, count: 40 });
    const burntAtBirth = (maxHealth - (parentAfter?.health ?? NaN)) * STARVING_ENERGY_PER_HEALTH;
    // How each stood before the Tick that killed it. More wounded than its Child, the parent is
    // killed no later, so its Carcass comes first.
    let [parentBefore, childBefore] = big();
    let healedTicks = 0;
    advanceUntil(() => {
      const alive = big();
      if (alive.length === 2) {
        parentBefore = alive[0];
        healedTicks = world.snapshot().tick - bornTick;
      }
      childBefore = alive.at(-1) ?? childBefore;
      return alive.length === 0;
    });
    const [parentCarcass, childCarcass] = world
      .snapshot()
      .carcasses.filter(({ speciesId }) => speciesId === 1);
    const meat = mass * CARCASS_ENERGY_PER_MASS;
    const healedBack = healedTicks * healthHealedPerTick * STARVING_ENERGY_PER_HEALTH;
    expect(meatIn(parentCarcass, parentBefore)).toBeCloseTo(meat - burntAtBirth + healedBack, 9);
    expect(meatIn(childCarcass, childBefore)).toBeCloseTo(meat, 9);
  });

  it("a Boid Spawned after another has starved starts with nothing burnt", () => {
    const world = createWorld({
      ...barren,
      boids: [{ ...boidAt(200, 200, PLAIN_HERBIVORE_SEED), energy: 0 }],
    });
    world.submit({ type: "spawn", tick: ticksToStarve, speciesId: 0, x: 600, y: 600 });
    world.advance(ticksToStarve);
    expect(world.snapshot().boids).toHaveLength(0);
    world.advance(
      ticksToStarve + Math.ceil(massLawsOf(PLAIN_HERBIVORE_SEED).reproductionEnergy / upkeep),
    );

    const { boids, carcasses } = world.snapshot();
    expect(boids).toHaveLength(0);
    expect(carcasses).toHaveLength(2);
    expect(carcasses[1]?.energyAtDeath).toBeCloseTo(starvedCarcassOf(PLAIN_HERBIVORE_SEED), 9);
  });

  it("what a Boid has burnt stays its own when one placed before it is removed", () => {
    // The first lives on a little Energy and then starves, so the two never have as much burnt.
    const lastTicks = 10;
    const world = createWorld({
      ...barren,
      boids: [
        {
          ...boidAt(200, 200, PLAIN_HERBIVORE_SEED),
          energy: 20.5 * upkeep,
          health: lastTicks * burntPerTick,
        },
        { ...boidAt(600, 600, PLAIN_HERBIVORE_SEED), energy: 0 },
      ],
    });
    world.advance(ticksToStarve - 1);
    expect(world.snapshot().boids).toHaveLength(1);
    expect(world.snapshot().tallies.starvations).toBe(1);

    world.advance(1);
    const { carcasses } = world.snapshot();
    expect(carcasses).toHaveLength(2);
    expect(carcasses[1]?.energyAtDeath).toBeCloseTo(starvedCarcassOf(PLAIN_HERBIVORE_SEED), 9);
  });

  it("what a Boid has burnt is kept, and counted, however many Boids join the World", () => {
    const world = createWorld({
      ...barren,
      boids: [{ ...boidAt(200, 200, PLAIN_HERBIVORE_SEED), energy: 0 }],
    });
    world.submit({ type: "spawn", tick: 50, speciesId: 0, x: 600, y: 600, count: 40, radius: 99 });
    // The Spawned Boids have half of what Reproduction needs to live on before they starve too.
    world.advance(
      50 + ticksToStarve + Math.ceil(massLawsOf(PLAIN_HERBIVORE_SEED).reproductionEnergy / upkeep),
    );

    const { boids, carcasses } = world.snapshot();
    expect(boids).toHaveLength(0);
    expect(carcasses).toHaveLength(41);
    for (const { energyAtDeath } of carcasses) {
      expect(energyAtDeath).toBeCloseTo(starvedCarcassOf(PLAIN_HERBIVORE_SEED), 9);
    }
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
        { ...boidAt(500, 500), speciesId: 1, ...LAST_GASP },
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
      boids: [{ ...boidAt(500, 500), ...LAST_GASP }],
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
