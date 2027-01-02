import { describe, expect, it } from "vitest";
import { LAST_GASP, sightOf } from "../../tests/seamHelpers";
import { createWorld, type BoidPlacement, type Genome, type WorldSnapshot } from ".";

const EAST = 0;
const DEAD = 0;
const EATERS = 1;
// The quickest Carcasses can fade, so a test needn't wait long for one to go.
const QUICK_FADE_TICKS = 300;
// Long enough for any Fertile Ground to grow all it holds at the default Food regrowth rate.
const GROWING_TICKS = 2000;

// A roomy walled World with no Food Patches, so that every Food in it grew on Fertile Ground.
const bare = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  species: [
    { name: "Doomed", colour: "#7fd4ff" },
    { name: "Eaters", colour: "#ff7f7f" },
  ],
  environment: { carcassFadeTicks: QUICK_FADE_TICKS, mutationRate: 0 },
} as const;
// The same World, its eaters Scavengers.
const withScavengers = {
  ...bare,
  species: [bare.species[DEAD], { ...bare.species[EATERS], seed: { diet: "carnivore" } }],
} as const;

function placed(
  speciesId: number,
  x: number,
  y: number,
  genome: Partial<Genome> = {},
  energy?: number,
  health?: number,
): BoidPlacement {
  return {
    x,
    y,
    headingRadians: EAST,
    speciesId,
    // No Toughness, so a Boid's Mass is set by its size alone, and no eye for Food, so a Boid
    // placed to die can't save itself by eating.
    genome: { toughnessRating: 0, smallFoodAttitude: 0, richFoodAttitude: 0, ...genome },
    ...(energy !== undefined && { energy }),
    ...(health !== undefined && { health }),
  };
}

function foodEnergyOf(snapshot: WorldSnapshot): number {
  return snapshot.food.reduce((total, food) => total + food.energy, 0);
}

describe("Fertile Ground", () => {
  it("grows Food holding exactly the Energy a Carcass faded away, on the spot where it lay", () => {
    const world = createWorld({
      ...bare,
      boids: [{ ...placed(DEAD, 500, 500, {}), ...LAST_GASP }],
    });
    world.advance(1);
    const carcass = world.snapshot().carcasses[0];
    expect(carcass).toBeDefined();
    const faded = carcass?.energyAtDeath ?? NaN;

    world.advance(QUICK_FADE_TICKS + GROWING_TICKS);

    const snapshot = world.snapshot();
    expect(snapshot.carcasses).toHaveLength(0);
    expect(snapshot.food.length).toBeGreaterThan(1);
    expect(foodEnergyOf(snapshot)).toBeCloseTo(faded, 9);
    const [ground] = snapshot.fertileGround;
    expect(snapshot.fertileGround).toHaveLength(1);
    expect(ground?.x).toBe(carcass?.x);
    expect(ground?.y).toBe(carcass?.y);
    for (const food of snapshot.food) {
      const distance = Math.hypot(food.x - (carcass?.x ?? NaN), food.y - (carcass?.y ?? NaN));
      expect(distance).toBeLessThanOrEqual(ground?.radius ?? NaN);
    }
  });

  it("grows all the Energy a Carcass faded away even where part of it lies under an Obstacle", () => {
    const world = createWorld({
      ...bare,
      obstacles: [{ x: 520, y: 500, radius: 12 }],
      boids: [{ ...placed(DEAD, 500, 500, {}), ...LAST_GASP }],
    });
    world.advance(1);
    const faded = world.snapshot().carcasses[0]?.energyAtDeath ?? NaN;

    world.advance(QUICK_FADE_TICKS + GROWING_TICKS);

    const snapshot = world.snapshot();
    const ground = snapshot.fertileGround[0];
    // Part of the ground lies under the Obstacle.
    expect(Math.hypot((ground?.x ?? NaN) - 520, (ground?.y ?? NaN) - 500)).toBeLessThan(
      (ground?.radius ?? NaN) + 12,
    );
    expect(foodEnergyOf(snapshot)).toBeCloseTo(faded, 9);
  });

  it("grows at its own pace whatever the Food regrowth rate, so even with no regrowth it grows it all", () => {
    function foodPartGrown(foodRegrowthRate: number): WorldSnapshot["food"] {
      const world = createWorld({
        ...bare,
        environment: { ...bare.environment, foodRegrowthRate },
        boids: [{ ...placed(DEAD, 500, 500, {}), ...LAST_GASP }],
      });
      world.advance(1 + QUICK_FADE_TICKS + GROWING_TICKS / 8);
      return world.snapshot().food;
    }

    const atNoRegrowth = foodPartGrown(0);
    expect(atNoRegrowth.length).toBeGreaterThan(0);
    expect(foodPartGrown(3)).toEqual(atNoRegrowth);

    const world = createWorld({
      ...bare,
      environment: { ...bare.environment, foodRegrowthRate: 0 },
      boids: [{ ...placed(DEAD, 500, 500, {}), ...LAST_GASP }],
    });
    world.advance(1);
    const faded = world.snapshot().carcasses[0]?.energyAtDeath ?? NaN;
    world.advance(QUICK_FADE_TICKS + GROWING_TICKS);
    expect(foodEnergyOf(world.snapshot())).toBeCloseTo(faded, 9);
  });

  it("left wholly under an Obstacle, grows nothing and goes, as a painted Patch grows no Food there", () => {
    const world = createWorld({
      ...bare,
      boids: [{ ...placed(DEAD, 500, 500, {}), ...LAST_GASP }],
    });
    // Placed over the Carcass before it fades away, and far wider than the ground it leaves.
    world.submit({ type: "placeObstacle", tick: 10, x: 500, y: 500, radius: 100 });
    world.advance(1 + QUICK_FADE_TICKS);
    expect(world.snapshot().carcasses).toHaveLength(0);
    expect(world.snapshot().fertileGround).toHaveLength(1);

    world.advance(GROWING_TICKS);

    expect(world.snapshot().fertileGround).toHaveLength(0);
    expect(world.snapshot().food).toHaveLength(0);
    // Taking the Obstacle away brings none of it back.
    world.submit({
      type: "removeObstacles",
      tick: world.snapshot().tick,
      x: 500,
      y: 500,
      radius: 1,
    });
    world.advance(GROWING_TICKS);
    expect(world.snapshot().food).toHaveLength(0);
  });

  it("gives back only the Energy a Carcass faded away, not the Energy eaten from it", () => {
    // A scavenger beside the Carcass eats from it for a while and is then taken away, so the rest
    // of the Carcass fades.
    const scavenger: Partial<Genome> = {
      carcassAttitude: 1,
      diet: "carnivore",
      sprintRating: 0,
      size: 4,
    };
    const world = createWorld({
      ...withScavengers,
      boids: [
        { ...placed(DEAD, 500, 500, {}), ...LAST_GASP },
        placed(EATERS, 497, 500, scavenger, 30),
      ],
    });
    world.advance(1);
    const atDeath = world.snapshot().carcasses[0]?.energyAtDeath ?? NaN;
    world.submit({ type: "removeBoids", tick: 60, x: 497, y: 500, radius: 20 });
    world.advance(QUICK_FADE_TICKS + GROWING_TICKS);

    const snapshot = world.snapshot();
    const eaten = snapshot.tallies.carcassTaken;
    expect(eaten).toBeGreaterThan(0);
    expect(eaten).toBeLessThan(atDeath);
    expect(foodEnergyOf(snapshot)).toBeCloseTo(atDeath - eaten, 9);
  });

  it("a Carcass eaten completely leaves no Fertile Ground", () => {
    // A small Carcass, which a big scavenger beside it eats whole in its first Mouthful, before the
    // Carcass has faded at all. The Boid that leaves it is placed with no Health, so it dies of its
    // wounds rather than being swallowed by the scavenger.
    const bigScavenger: Partial<Genome> = {
      carcassAttitude: 1,
      diet: "carnivore",
      sprintRating: 0,
      size: 15,
    };
    const world = createWorld({
      ...withScavengers,
      boids: [
        placed(DEAD, 500, 500, { size: 2 }, 0, 0),
        placed(EATERS, 485, 500, bigScavenger, 200),
      ],
    });
    world.advance(1);
    expect(world.snapshot().carcasses).toHaveLength(1);

    // Long enough for the Carcass to have faded away had it not been eaten, and short of the
    // scavenger starving and leaving a Carcass of its own.
    world.advance(QUICK_FADE_TICKS + 10);

    const snapshot = world.snapshot();
    expect(snapshot.tallies.carcassMouthfuls).toBe(1);
    expect(snapshot.carcasses).toHaveLength(0);
    expect(snapshot.fertileGround).toHaveLength(0);
    expect(snapshot.food).toHaveLength(0);
  });

  it("disappears once its Energy has all been grown and eaten", () => {
    // A small Carcass, so that one grazer, Spawned where it lay once its Fertile Ground has grown
    // all it holds, can eat all of it: slow, so it turns tightly enough to find every crumb.
    const grazer: Partial<Genome> = {
      smallFoodAttitude: 3,
      richFoodAttitude: 3,
      sprintRating: 0,
      ...sightOf(40),
    };
    const world = createWorld({
      ...bare,
      species: [bare.species[DEAD], { ...bare.species[EATERS], seed: grazer }],
      boids: [{ ...placed(DEAD, 500, 500, { size: 2 }), ...LAST_GASP }],
    });
    const grown = 1 + QUICK_FADE_TICKS + GROWING_TICKS;
    world.submit({ type: "spawn", tick: grown, speciesId: EATERS, x: 500, y: 500 });
    world.advance(grown);
    expect(world.snapshot().fertileGround).toHaveLength(1);
    expect(world.snapshot().food.length).toBeGreaterThan(0);

    // Long enough to eat it all, and short of the grazer starving and leaving a Carcass of its own.
    world.advance(200);

    const snapshot = world.snapshot();
    expect(snapshot.tallies.foodMouthfuls).toBeGreaterThan(0);
    expect(snapshot.fertileGround).toHaveLength(0);
    expect(snapshot.food).toHaveLength(0);
  });

  it("stays while its Food is uneaten", () => {
    const world = createWorld({
      ...bare,
      boids: [{ ...placed(DEAD, 500, 500, {}), ...LAST_GASP }],
    });
    world.advance(1 + QUICK_FADE_TICKS);
    const fresh = world.snapshot().fertileGround[0];
    expect(fresh?.energy).toBeCloseTo(fresh?.energyFaded ?? NaN, 9);

    world.advance(5 * GROWING_TICKS);

    expect(world.snapshot().fertileGround).toHaveLength(1);
  });

  it("is left alone by the Food Patch eraser, which erases only the painted Patch it lies in", () => {
    const world = createWorld({
      ...bare,
      foodPatches: [{ x: 500, y: 500, radius: 60 }],
      boids: [{ ...placed(DEAD, 500, 500, {}), ...LAST_GASP }],
    });
    world.advance(1);
    const faded = world.snapshot().carcasses[0]?.energyAtDeath ?? NaN;
    world.advance(QUICK_FADE_TICKS + GROWING_TICKS / 8);
    const before = world.snapshot();
    expect(before.fertileGround).toHaveLength(1);

    world.submit({ type: "eraseFoodPatches", tick: before.tick, x: 500, y: 500, radius: 5 });
    world.advance(1);

    expect(world.snapshot().foodPatches).toHaveLength(0);
    expect(world.snapshot().fertileGround).toEqual(before.fertileGround);
    // With the painted Patch and its Food gone, all the Food left is the Fertile Ground's, which
    // goes on to grow every bit of the Energy its Carcass faded away.
    world.advance(GROWING_TICKS);
    expect(foodEnergyOf(world.snapshot())).toBeCloseTo(faded, 9);
  });

  it("leaves painted Food Patches near it unchanged", () => {
    // The Carcass lies inside a painted Patch, full when the World opens and grazed by nobody.
    const conditions = {
      ...bare,
      foodPatches: [{ x: 500, y: 500, radius: 60 }],
    };
    const world = createWorld({
      ...conditions,
      boids: [{ ...placed(DEAD, 500, 500, {}), ...LAST_GASP }],
    });
    const before = world.snapshot();

    world.advance(1 + QUICK_FADE_TICKS + GROWING_TICKS);

    const after = world.snapshot();
    expect(after.fertileGround).toHaveLength(1);
    expect(after.foodPatches).toEqual(before.foodPatches);
    // The painted Patch's Food is still all there, untouched, ahead of the Fertile Ground's.
    expect(after.food.slice(0, before.food.length)).toEqual(before.food);
    expect(after.food.length).toBeGreaterThan(before.food.length);
  });
});
