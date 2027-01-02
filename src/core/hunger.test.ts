import { describe, expect, it } from "vitest";
import {
  CARCASS_ENERGY_PER_MASS,
  createWorld,
  massLawsOf,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  type BoidPlacement,
  type BoidSnapshot,
  type Genome,
} from ".";

const EAST = 0;
const PREY = 0;
const HUNTERS = 1;
const RIVALS = 2;
const FLIES = 3;

// Ignores Alarm and Confidence, so that only Hunger and Attitudes are at work.
const UNMOVED: Partial<Genome> = { alarmResponse: 0, confidenceResponse: 0 };

/** The Energy a Boid of `genome` needs to reproduce. */
function reproductionEnergyOf(genome: Genome): number {
  return massLawsOf(genome).reproductionEnergy;
}

/** A carnivore that chases Boids its size or smaller, and leaves larger ones alone while they live. */
const HUNTER: Genome = {
  ...PLAIN_CARNIVORE_SEED,
  ...UNMOVED,
  toughnessRating: 0,
  smallerAttitude: 5,
  similarAttitude: 5,
  largerAttitude: 0,
  dietAttitude: 0,
  carcassAttitude: 2,
};

/** Too big to swallow, and all but still. */
const PREY_GENOME: Genome = {
  ...PLAIN_HERBIVORE_SEED,
  ...UNMOVED,
  size: 2.5,
  sprintRating: 0,
  toughnessRating: 0,
};

/** Small enough to swallow. */
const MORSEL: Genome = { ...PREY_GENOME, size: 1 };

/** Large enough that the HUNTER ignores it until it is a Carcass. */
const GIANT: Genome = { ...PREY_GENOME, size: 12 };

// A roomy walled World where Food never regrows, with Prey and two kinds of carnivore.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  environment: { foodRegrowthRate: 0, mutationRate: 0 },
  species: [
    { name: "Prey", colour: "#7fd4ff", seed: PREY_GENOME },
    { name: "Hunters", colour: "#ff7f7f", seed: HUNTER },
    { name: "Rivals", colour: "#ffd27f", seed: { ...HUNTER, size: 8 } },
    { name: "Flies", colour: "#ffffff", seed: MORSEL },
  ],
} as const;

/**
 * What a carnivore holds after its first tick, in units of its Reproduction Energy: its own
 * `energy`, and what a morsel it swallows then puts into its Gut.
 */
const HOLDINGS = {
  // Energy and Gut together fall far short of Reproduction's.
  hungry: { energy: 0.05, swallowed: 0.06 },
  // No room for a Mouthful, though its Energy and Gut together still fall short.
  sated: { energy: 0.03, swallowed: 0.84 },
  // Room in its Gut, and Energy and Gut together make up Reproduction's.
  fedBetweenThem: { energy: 0.5, swallowed: 0.57 },
  // The Energy to reproduce twice over: it does at once, and keeps enough while in Gestation.
  inGestation: { energy: 2.5, swallowed: 0.06 },
} as const;

type Holding = keyof typeof HOLDINGS;

const HAD_ENOUGH = ["sated", "fedBetweenThem", "inGestation"] as const;

/**
 * A World a tick old, its hunter (the first Boid) in `holding`, heading east, with `others` placed at
 * the start. Every holding has the same Boids but for the Child of the one in Gestation.
 */
function worldWith(holding: Holding, others: readonly BoidPlacement[] = [], genome = HUNTER) {
  const { energy, swallowed } = HOLDINGS[holding];
  const reproductionEnergy = reproductionEnergyOf(genome);
  const world = createWorld({
    ...roomy,
    boids: [
      {
        x: 300,
        y: 500,
        headingRadians: EAST,
        speciesId: HUNTERS,
        genome,
        energy: energy * reproductionEnergy,
      },
      {
        x: 303,
        y: 500,
        headingRadians: EAST,
        speciesId: PREY,
        genome: MORSEL,
        // A Swallow is worth the prey's flesh and its Energy together.
        energy: swallowed * reproductionEnergy - massLawsOf(MORSEL).mass * CARCASS_ENERGY_PER_MASS,
      },
      ...others,
    ],
  });
  world.advance(1);
  return world;
}

type World = ReturnType<typeof createWorld>;

/** The hunter as it now is. */
function hunterIn(world: World): BoidSnapshot {
  const hunter = world.snapshot().boids.find((boid) => boid.speciesId === HUNTERS);
  if (!hunter) throw new Error("the hunter died");
  return hunter;
}

/** Spawns a Boid of `speciesId` at (dx, dy) from the hunter, for the next tick. */
function spawnBy(world: World, speciesId: number, dx: number, dy: number): void {
  const { x, y } = hunterIn(world);
  world.submit({ type: "spawn", tick: world.snapshot().tick, speciesId, x: x + dx, y: y + dy });
}

/**
 * Takes away the Child of a hunter in Gestation, which would otherwise swallow what is meant for its
 * parent. It is a tick's move behind its parent by then.
 */
function removeChild(world: World): void {
  world.advance(1);
  const child = world
    .snapshot()
    .boids.find((boid) => boid.speciesId === HUNTERS && boid.lineageDepth > 0);
  if (!child) return;
  const { x, y } = child;
  world.submit({ type: "removeBoids", tick: world.snapshot().tick, x, y, radius: 1 });
  world.advance(1);
}

/** How far the hunter turns on the next tick, and whether it sprints. */
function nextMoveOf(world: World) {
  const before = hunterIn(world).headingRadians;
  world.advance(1);
  const { headingRadians, sprinting } = hunterIn(world);
  return { turn: headingRadians - before, sprinting };
}

// Ahead and to one side, in the hunter's Sight, and directly behind it, out of it.
const SEEN = [30, 20] as const;
const UNSEEN = [-40, 0] as const;

/** The hunter's move with Prey appearing `at` that offset from it. */
function moveWithPrey(holding: Holding, [dx, dy]: readonly [number, number]) {
  const world = worldWith(holding);
  spawnBy(world, PREY, dx, dy);
  return nextMoveOf(world);
}

/** The hunter's move with a Carcass left `at` that offset from where it started. */
function moveWithCarcass(holding: Holding, [dx, dy]: readonly [number, number]) {
  const giant: BoidPlacement = {
    x: 300 + dx,
    y: 500 + dy,
    headingRadians: EAST,
    speciesId: PREY,
    genome: GIANT,
    health: 0,
  };
  const world = worldWith(holding, [giant]);
  expect(world.snapshot().carcasses).toHaveLength(1);
  return nextMoveOf(world);
}

describe("Hunger", () => {
  it("counts the Energy in the Gut: 0 at the Energy Reproduction needs, 1 with both empty", () => {
    const genome: Genome = { ...PLAIN_HERBIVORE_SEED, ...UNMOVED, toughnessRating: 0 };
    const world = createWorld({
      ...roomy,
      foodPatches: [{ x: 500, y: 500, radius: 0.01 }],
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome, energy: 10 }],
    });
    const hungerOf = (boid: BoidSnapshot | undefined) => boid?.hunger ?? NaN;
    const before = world.snapshot().boids[0];
    expect(before?.gut).toBe(0);
    world.advance(1);
    const after = world.snapshot().boids[0];

    const reproductionEnergy = reproductionEnergyOf(genome);
    expect(after?.gut).toBeGreaterThan(0);
    expect(hungerOf(after)).toBeCloseTo(
      1 - ((after?.energy ?? NaN) + (after?.gut ?? NaN)) / reproductionEnergy,
      9,
    );
    expect(hungerOf(before)).toBeCloseTo(1 - 10 / reproductionEnergy, 9);
    expect(hungerOf(after)).toBeLessThan(hungerOf(before));
    // The Mouthful's Energy over the reproduction Energy, less a tick's living cost.
    expect(hungerOf(before) - hungerOf(after)).toBeLessThan(
      (after?.gut ?? NaN) / reproductionEnergy + 0.01,
    );
  });

  it.each(HAD_ENOUGH)(
    "a carnivore that has had enough heads for neither Prey nor a Carcass: %s",
    (holding) => {
      for (const moveWith of [moveWithPrey, moveWithCarcass]) {
        const seen = moveWith(holding, SEEN);
        const unseen = moveWith(holding, UNSEEN);
        expect(seen.turn).toBe(unseen.turn);
        expect(seen.sprinting).toBe(false);
      }
    },
  );

  it("a hungry carnivore in the same place heads for both, and sprints after Prey", () => {
    for (const moveWith of [moveWithPrey, moveWithCarcass]) {
      expect(moveWith("hungry", SEEN).turn).toBeGreaterThan(moveWith("hungry", UNSEEN).turn);
    }
    expect(moveWithPrey("hungry", SEEN).sprinting).toBe(true);
  });

  it("a carnivore has had enough once Sated, or once its Energy and Gut hold what Reproduction needs", () => {
    const hungry = hunterIn(worldWith("hungry"));
    expect(hungry.sated).toBe(false);
    expect(hungry.hunger).toBeGreaterThan(0.5);
    const sated = hunterIn(worldWith("sated"));
    expect(sated.sated).toBe(true);
    expect(sated.hunger).toBeGreaterThan(0);
    const between = hunterIn(worldWith("fedBetweenThem"));
    expect(between.sated).toBe(false);
    expect(between.energy).toBeLessThan(reproductionEnergyOf(HUNTER));
    expect(between.hunger).toBe(0);
    const inGestation = hunterIn(worldWith("inGestation"));
    expect(inGestation.gestationTicksLeft).toBeGreaterThan(0);
    expect(inGestation.energy).toBeGreaterThan(reproductionEnergyOf(HUNTER));
  });

  it.each(HAD_ENOUGH)("its touch starts no fight, though a hungry one's does: %s", (holding) => {
    const bitesOnTouching = (hunter: Holding) => {
      const world = worldWith(hunter);
      spawnBy(world, PREY, 3, 0);
      world.advance(1);
      return world.snapshot().tallies.bites;
    };

    expect(bitesOnTouching(holding)).toBe(0);
    expect(bitesOnTouching("hungry")).toBeGreaterThan(0);
  });

  /**
   * The Health a hungry Rival has lost after it and the hunter, in `holding`, touch for a tick. The
   * hunter chases larger Boids here, so a hungry one is hunting the Rival as the Rival hunts it.
   */
  function rivalsWound(holding: Holding): number {
    const world = worldWith(holding, [], { ...HUNTER, largerAttitude: 5 });
    spawnBy(world, RIVALS, 3, 0);
    world.advance(1);
    const rival = world.snapshot().boids.find((boid) => boid.speciesId === RIVALS);
    if (!rival) throw new Error("the Rival died");
    return massLawsOf(rival.genome).maxHealth - rival.health;
  }

  it.each(HAD_ENOUGH)("it still Bites back at a carnivore hunting it: %s", (holding) => {
    expect(rivalsWound(holding)).toBeGreaterThan(0);
  });

  it("its Bite back lands as hard as the Bite of one that is hunting", () => {
    expect(rivalsWound("sated")).toBeCloseTo(rivalsWound("hungry"), 9);
    expect(rivalsWound("fedBetweenThem")).toBeCloseTo(rivalsWound("hungry"), 9);
  });

  it.each(["fedBetweenThem", "inGestation"] as const)(
    "with room in its Gut, it still eats a Carcass and swallows a small Boid it touches: %s",
    (holding) => {
      const giant: BoidPlacement = {
        x: 304,
        y: 500,
        headingRadians: EAST,
        speciesId: PREY,
        genome: GIANT,
        health: 0,
      };
      const onCarcass = worldWith(holding, [giant]);
      // Its own Gut, not the World's tallies: the Child of the one in Gestation eats too.
      const gutBeforeCarcass = hunterIn(onCarcass).gut;
      onCarcass.advance(1);
      expect(hunterIn(onCarcass).gut).toBeGreaterThan(gutBeforeCarcass);

      const onSmallBoid = worldWith(holding);
      removeChild(onSmallBoid);
      expect(onSmallBoid.snapshot().boids.map((boid) => boid.speciesId)).toEqual([HUNTERS]);
      const gutBeforeSwallow = hunterIn(onSmallBoid).gut;
      spawnBy(onSmallBoid, FLIES, 3, 0);
      onSmallBoid.advance(1);
      expect(hunterIn(onSmallBoid).gut).toBeGreaterThan(gutBeforeSwallow);
    },
  );

  it("a fed grazer still heads for Food", () => {
    const grazer: Genome = { ...PLAIN_HERBIVORE_SEED, ...UNMOVED, toughnessRating: 0 };
    const turnWithFood = (dx: number, dy: number) => {
      const world = createWorld({
        ...roomy,
        foodPatches: [{ x: 300 + dx, y: 500 + dy, radius: 0.01 }],
        boids: [
          {
            x: 300,
            y: 500,
            headingRadians: EAST,
            genome: grazer,
            energy: 2 * reproductionEnergyOf(grazer),
          },
        ],
      });
      world.advance(1);
      return world.snapshot().boids[0]?.headingRadians ?? NaN;
    };

    expect(turnWithFood(...SEEN)).toBeGreaterThan(turnWithFood(...UNSEEN));
  });

  it("a fed grazer standing on Food keeps eating", () => {
    const genome: Genome = {
      ...PLAIN_HERBIVORE_SEED,
      ...UNMOVED,
      toughnessRating: 0,
    };
    const world = createWorld({
      ...roomy,
      foodPatches: [{ x: 500, y: 500, radius: 0.01 }],
      boids: [
        {
          x: 500,
          y: 500,
          headingRadians: EAST,
          genome,
          energy: 0.95 * reproductionEnergyOf(genome),
        },
      ],
    });
    world.advance(1);

    expect(world.snapshot().boids[0]?.gutFill).toBeGreaterThan(0);
  });

  it("never weakens a herbivore's flight", () => {
    // A herbivore that meets a carnivore just ahead of it, in its Sight, with the Energy and the
    // Diet Attitude given: where it ends, how far from the carnivore, and whether it sprinted.
    function meeting(energyShare: number, dietAttitude: number) {
      const genome: Genome = {
        ...PLAIN_HERBIVORE_SEED,
        ...UNMOVED,
        dietAttitude,
        toughnessRating: 0,
      };
      const hunter: BoidPlacement = {
        x: 530,
        y: 500,
        headingRadians: EAST,
        speciesId: HUNTERS,
        // No Bite, so the grazer that ignores it lives to show where it went.
        genome: {
          ...PLAIN_CARNIVORE_SEED,
          ...UNMOVED,
          toughnessRating: 0,
          sprintRating: 0,
          biteRating: 0,
        },
      };
      const grazer: BoidPlacement = {
        x: 500,
        y: 500,
        headingRadians: EAST,
        speciesId: PREY,
        genome,
        energy: energyShare * reproductionEnergyOf(genome),
      };
      const world = createWorld({ ...roomy, boids: [grazer, hunter] });
      let sprinted = false;
      for (let t = 0; t < 30; t++) {
        world.advance(1);
        sprinted ||= world.snapshot().boids[0]?.sprinting === true;
      }
      const [self, other] = world.snapshot().boids;
      if (!self || !other) throw new Error("a Boid died");
      const distance = Math.hypot(self.x - other.x, self.y - other.y);
      return { x: self.x, y: self.y, distance, sprinted };
    }
    const fed = meeting(0.99, -2);
    const hungry = meeting(0.2, -2);
    const unafraid = meeting(0.99, 0);

    expect(fed.x).toBeCloseTo(hungry.x, 9);
    expect(fed.y).toBeCloseTo(hungry.y, 9);
    // It did flee: it sprinted, and ended well clear of where one that ignores carnivores does.
    expect(fed.sprinted).toBe(true);
    expect(fed.distance).toBeGreaterThan(unafraid.distance + 20);
  });

  it("never weakens the flight of a carnivore that has had enough", () => {
    const timid: Genome = { ...HUNTER, dietAttitude: -2 };
    // A Rival, larger than the hunter, appears in its Sight or behind it.
    const moveWithRival = (holding: Holding, [dx, dy]: readonly [number, number]) => {
      const world = worldWith(holding, [], timid);
      spawnBy(world, RIVALS, dx, dy);
      return nextMoveOf(world);
    };
    const sated = moveWithRival("sated", SEEN);

    expect(sated).toEqual(moveWithRival("hungry", SEEN));
    expect(sated.sprinting).toBe(true);
    expect(sated.turn).toBeLessThan(moveWithRival("sated", UNSEEN).turn);
  });
});
