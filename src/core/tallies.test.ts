import { describe, expect, it } from "vitest";
import { sightOf } from "../../tests/seamHelpers";
import {
  BITE_BACK_SHARE,
  createWorld,
  FOOD_RICHNESS_BOUNDS,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  type BoidPlacement,
  type FoodPatch,
  type Genome,
  type WorldSnapshot,
} from ".";

const EAST = 0;
const PREY = 0;
const HUNTERS = 1;

// A roomy walled World with two Species and no Mutation, so a Boid of one can kill a Boid of the
// other and every Child is its parent's copy.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  environment: { mutationRate: 0 },
  species: [
    { name: "Prey", colour: "#7fd4ff" },
    { name: "Hunters", colour: "#ff7f7f", seed: { diet: "carnivore" } },
  ],
} as const;

// Chases any Boid and eats what it kills. Slow, so it stays touching its prey.
const HUNTER: Partial<Genome> = {
  smallerAttitude: 5,
  similarAttitude: 5,
  largerAttitude: 5,
  herding: 0,
  sprintRating: 0,
  diet: "carnivore",
  biteRating: ratingOf("biteRating", 2),
  carcassAttitude: 1,
};

function placed(
  x: number,
  y: number,
  genome: Partial<Genome> = {},
  extra: Partial<BoidPlacement> = {},
): BoidPlacement {
  // No Toughness unless a test gives some, so a Bite takes its full strength.
  return {
    x,
    y,
    headingRadians: EAST,
    speciesId: PREY,
    genome: { toughnessRating: 0, ...genome },
    ...extra,
  };
}

/** A World of `boids` after `ticks` ticks. */
function after(
  boids: readonly BoidPlacement[],
  ticks: number,
  foodPatches: readonly FoodPatch[] = [],
): WorldSnapshot {
  const world = createWorld({ ...roomy, boids, foodPatches });
  world.advance(ticks);
  return world.snapshot();
}

describe("Tallies", () => {
  it("start at nothing", () => {
    const { tallies } = createWorld({ ...roomy, boids: [placed(500, 500)] }).snapshot();
    const { foodWeb, ...counts } = tallies;
    expect(Object.values(counts).every((value) => value === 0)).toBe(true);
    expect(foodWeb.every((row) => row.foodKept === 0 && row.meat.length === 0)).toBe(true);
  });

  it("count each Reproduction, and each Death by wounds or by starvation", () => {
    const { reproductionEnergy } = massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 });
    const { tallies } = after(
      [
        // Ready to reproduce on its first tick, but not again for a long while.
        placed(200, 200, {}, { energy: reproductionEnergy + 1 }),
        // Starves on its first tick.
        placed(800, 200, {}, { energy: 0.001, health: 1e-12 }),
        // Bitten to Death on its first tick.
        placed(500, 500, { biteRating: 0, sprintRating: 0 }, { health: 0.5 }),
        placed(494, 500, HUNTER, { speciesId: HUNTERS }),
      ],
      3,
    );
    expect(tallies.reproductions).toBe(1);
    expect(tallies.starvations).toBe(1);
    expect(tallies.kills).toBe(1);
  });

  it("count a Boid out of both Health and Energy as one Death, by wounds, leaving one Carcass", () => {
    const { tallies, carcasses } = after([placed(500, 500, {}, { health: 0, energy: 0 })], 1);
    expect(tallies.kills).toBe(1);
    expect(tallies.starvations).toBe(0);
    expect(carcasses).toHaveLength(1);
  });

  it("count Mouthfuls of Food and Carcasses, a kill's Carcass among them, and the Energy each took and its eaters kept", () => {
    const pile = { x: 300, y: 300, radius: 0.01, richness: FOOD_RICHNESS_BOUNDS.max };
    const { tallies } = after(
      [
        // A grazer on rich Food.
        placed(300, 300),
        // Starves on its first tick beside a scavenger, which eats its Carcass on the next.
        placed(700, 700, {}, { energy: 0.001, health: 1e-12 }),
        placed(
          706,
          700,
          {
            diet: "carnivore",
            smallFoodAttitude: 0,
            richFoodAttitude: 0,
            carcassAttitude: 1,
            sprintRating: 0,
            biteRating: 0,
          },
          {
            speciesId: HUNTERS,
          },
        ),
        // Bitten to Death on its first tick by a hunter that eats its Carcass on the next.
        placed(500, 500, { biteRating: 0, sprintRating: 0 }, { health: 0.5 }),
        placed(494, 500, HUNTER, { speciesId: HUNTERS }),
      ],
      2,
      [pile],
    );
    expect(tallies.foodMouthfuls).toBe(1);
    expect(tallies.foodTaken).toBeGreaterThan(0);
    expect(tallies.foodKept).toBeCloseTo(tallies.foodTaken, 9);
    expect(tallies.carcassMouthfuls).toBe(2);
    expect(tallies.carcassKept).toBeCloseTo(tallies.carcassTaken, 9);
  });

  it("count Bites, the Health they would take with no Toughness and what they took, and the meals they ended", () => {
    const pile = { x: 500, y: 500, radius: 0.01, richness: FOOD_RICHNESS_BOUNDS.max };
    const { tallies } = after(
      [
        // A tough grazer, eating on its first tick, Bitten by a hunter it Bites back.
        placed(500, 500, {
          toughnessRating: ratingOf("toughnessRating", 2),
          biteRating: ratingOf("biteRating", 1),
          sprintRating: 0,
        }),
        placed(
          494,
          500,
          { ...HUNTER, biteRating: ratingOf("biteRating", 2) },
          { speciesId: HUNTERS },
        ),
      ],
      1,
      [pile],
    );
    expect(tallies.bites).toBe(2);
    // A hunter's Bite of 2, which Toughness 2 halves, and a Bite back of 1 at BITE_BACK_SHARE.
    expect(tallies.biteStrength).toBeCloseTo(2 + BITE_BACK_SHARE, 9);
    expect(tallies.wounds).toBeCloseTo(1 + BITE_BACK_SHARE, 9);
    expect(tallies.mealsInterrupted).toBe(1);
  });

  it("count Boid-ticks, and those in which the Turning Circle cut a turn short", () => {
    // Heavy and fast, it wants to turn to the Food far off to its side but turns only a little a
    // tick.
    const heavy: Partial<Genome> = {
      size: 12,
      sprintRating: ratingOf("sprintRating", 3),
      ...sightOf(40),
    };
    const food = { x: 490, y: 528, radius: 0.01 };
    const turning = after([placed(500, 500, heavy)], 5, [food]).tallies;
    expect(turning.boidTicks).toBe(5);
    expect(turning.turnsCutShort).toBeGreaterThan(0);
    // Alone with nothing to steer by, it never turns at all.
    expect(after([placed(500, 500)], 5).tallies.turnsCutShort).toBe(0);
  });

  it("count the Boid-ticks spent in Thicket", () => {
    // Two Boids heading east, one deep in Thicket and one in open ground, neither leaving where it
    // starts in the ticks counted.
    const still = {
      smallFoodAttitude: 0,
      richFoodAttitude: 0,
      sprintRating: ratingOf("sprintRating", 1),
    };
    const world = createWorld({
      ...roomy,
      boids: [placed(200, 200, still), placed(200, 800, still)],
      thickets: [{ x: 200, y: 200, radius: 100 }],
    });

    world.advance(5);

    expect(world.snapshot().tallies.boidTicksInThicket).toBe(5);
  });

  it("count a Boid-tick in which Energy Capacity held Digestion back, though it left room for some", () => {
    const { energyCapacity, digestionEnergyPerTick } = massLawsOf({
      ...PLAIN_HERBIVORE_SEED,
      toughnessRating: 0,
    });
    const pile = { x: 500, y: 500, radius: 0.01 };
    // Upkeep is spent after Digestion, so a Boid banked at its capacity starts each tick a little
    // under it: its Digestion is cut to the room left, never stopped outright.
    const nearlyFull = energyCapacity - 0.5 * digestionEnergyPerTick;
    expect(
      after([placed(500, 500, {}, { energy: nearlyFull })], 1, [pile]).tallies.digestionPaused,
    ).toBe(1);
  });

  it("count the Boid-ticks Digestion paused with Energy at its Energy Capacity", () => {
    const { energyCapacity } = massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 });
    const pile = { x: 500, y: 500, radius: 0.01 };
    // Above its capacity on its first tick, it reproduces at the end of it, halving its Energy.
    const full = after([placed(500, 500, {}, { energy: energyCapacity + 50 })], 2, [pile]);
    expect(full.tallies.digestionPaused).toBe(1);
    expect(after([placed(500, 500, {}, { energy: 20 })], 2, [pile]).tallies.digestionPaused).toBe(
      0,
    );
  });

  it("count the Fertile Ground faded Carcasses leave, and the Energy it holds", () => {
    const world = createWorld({
      ...roomy,
      environment: { ...roomy.environment, carcassFadeTicks: 300 },
      boids: [
        placed(
          200,
          500,
          { smallFoodAttitude: 0, richFoodAttitude: 0 },
          { energy: 0.001, health: 1e-12 },
        ),
        placed(
          800,
          500,
          { smallFoodAttitude: 0, richFoodAttitude: 0 },
          { energy: 0.001, health: 1e-12 },
        ),
      ],
    });
    world.advance(1);
    const faded = world.snapshot().carcasses.reduce((total, c) => total + c.energyAtDeath, 0);
    expect(world.snapshot().tallies.fertileGrounds).toBe(0);

    world.advance(400);

    const { tallies } = world.snapshot();
    expect(tallies.fertileGrounds).toBe(2);
    expect(tallies.fertileGroundEnergy).toBeCloseTo(faded, 9);
  });
});
