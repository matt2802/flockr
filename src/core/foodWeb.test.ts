import { describe, expect, it } from "vitest";
import { LAST_GASP } from "../../tests/seamHelpers";
import {
  createWorld,
  DEFAULT_WORLD,
  ratingOf,
  type BoidPlacement,
  type FoodPatch,
  type Genome,
  type WorldSnapshot,
} from ".";

const EAST = 0;
const PREY = 0;
const KILLERS = 1;
const OTHER_KILLERS = 2;

// A roomy walled World with three Species and no Mutation, so a Boid of one can kill a Boid of
// another and every Child is its parent's copy.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  environment: { mutationRate: 0 },
  species: [
    { name: "Prey", colour: "#7fd4ff" },
    { name: "Killers", colour: "#ff7f7f", seed: { diet: "carnivore" } },
    { name: "Other killers", colour: "#ffd47f", seed: { diet: "carnivore" } },
  ],
} as const;

// Chases any Boid and keeps all the Energy of the Carcasses it eats. Slow, so it
// stays touching its prey.
const HUNTER: Partial<Genome> = {
  smallerAttitude: 5,
  similarAttitude: 5,
  largerAttitude: 5,
  herding: 0,
  sprintRating: 0,
  diet: "carnivore",
  biteRating: ratingOf("biteRating", 2),
};
const EATS_KILLS: Partial<Genome> = { carcassAttitude: 1 };
const MOVES_ON: Partial<Genome> = { carcassAttitude: 0 };
// Bites nothing back, and is one Bite from Death, so it dies on the first tick.
const DOOMED: Partial<Genome> = { biteRating: 0, sprintRating: 0 };
const LAST_HEALTH = 0.5;

function placed(
  speciesId: number,
  x: number,
  y: number,
  genome: Partial<Genome>,
  extra: Partial<BoidPlacement> = {},
): BoidPlacement {
  return {
    x,
    y,
    headingRadians: EAST,
    speciesId,
    genome: { toughnessRating: 0, ...genome },
    ...extra,
  };
}

function after(
  boids: readonly BoidPlacement[],
  ticks: number,
  foodPatches: readonly FoodPatch[] = [],
): WorldSnapshot {
  const world = createWorld({ ...roomy, boids, foodPatches });
  world.advance(ticks);
  return world.snapshot();
}

/** The Food Web tallies of a World of `boids` after `ticks` ticks. */
function webAfter(
  boids: readonly BoidPlacement[],
  ticks: number,
  foodPatches: readonly FoodPatch[] = [],
) {
  return after(boids, ticks, foodPatches).tallies;
}

const doomedPrey = () => placed(PREY, 500, 500, { ...DOOMED, size: 8 }, { health: LAST_HEALTH });

describe("Food Web tallies", () => {
  it("a Species' Food Web tallies count the Energy its Boids keep from Food", () => {
    const tallies = webAfter(
      [placed(PREY, 500, 500, { diet: "herbivore", sprintRating: 0 })],
      200,
      [{ x: 500, y: 500, radius: 20 }],
    );
    const { foodWeb } = tallies;

    expect(foodWeb[PREY]?.foodKept).toBeGreaterThan(0);
    expect(foodWeb[PREY]?.foodKept).toBe(tallies.foodKept);
  });

  it("a kill is tallied against the killer's Species and the Species killed", () => {
    // Two ticks: the killer eats its kill's Carcass from the Tick after the kill.
    const { foodWeb } = webAfter(
      [doomedPrey(), placed(KILLERS, 490, 500, { ...HUNTER, ...EATS_KILLS })],
      2,
    );

    expect(foodWeb[KILLERS]?.meat).toHaveLength(1);
    expect(foodWeb[KILLERS]?.meat[0]).toMatchObject({ speciesId: PREY, kills: 1, packKills: 0 });
    expect(foodWeb[KILLERS]?.meat[0]?.killKept).toBeGreaterThan(0);
    expect(foodWeb[PREY]?.meat).toEqual([]);
  });

  it("two Boids of one Species Biting on the killing Tick tally a pack kill", () => {
    const { foodWeb } = webAfter(
      [
        doomedPrey(),
        placed(KILLERS, 490, 500, { ...HUNTER, ...EATS_KILLS }),
        placed(KILLERS, 490, 505, { ...HUNTER, ...EATS_KILLS }),
      ],
      1,
    );

    expect(foodWeb[KILLERS]?.meat[0]).toMatchObject({ speciesId: PREY, kills: 1, packKills: 1 });
  });

  it("Boids of two Species Biting one victim each tally the kill", () => {
    const { foodWeb } = webAfter(
      [
        doomedPrey(),
        placed(KILLERS, 490, 500, { ...HUNTER, ...EATS_KILLS }),
        placed(OTHER_KILLERS, 490, 505, { ...HUNTER, ...EATS_KILLS }),
      ],
      1,
    );

    for (const killers of [KILLERS, OTHER_KILLERS]) {
      expect(foodWeb[killers]?.meat).toHaveLength(1);
      expect(foodWeb[killers]?.meat[0]).toMatchObject({ speciesId: PREY, kills: 1, packKills: 0 });
    }
  });

  it("a killer that moves on still tallies its kill, and keeps nothing", () => {
    const { foodWeb } = webAfter(
      [doomedPrey(), placed(KILLERS, 490, 500, { ...HUNTER, ...MOVES_ON })],
      1,
    );

    expect(foodWeb[KILLERS]?.meat[0]).toMatchObject({ speciesId: PREY, kills: 1, killKept: 0 });
  });

  it("Carcass Mouthfuls are tallied against the Species whose Carcass it was", () => {
    const { foodWeb } = webAfter(
      [
        placed(PREY, 500, 500, { sprintRating: 0 }, { ...LAST_GASP }),
        placed(KILLERS, 506, 500, { diet: "carnivore", carcassAttitude: 1, sprintRating: 0 }),
      ],
      100,
    );

    const eaten = foodWeb[KILLERS]?.meat.find((meat) => meat.speciesId === PREY);
    expect(eaten?.carcassKept).toBeGreaterThan(0);
    expect(eaten?.kills).toBe(0);
  });

  it("a killer that goes on eating its kill's Carcass tallies it all as its kill", () => {
    const { foodWeb } = webAfter(
      [
        placed(PREY, 500, 500, { ...DOOMED, size: 6 }, { health: LAST_HEALTH }),
        placed(KILLERS, 490, 500, { ...HUNTER, ...EATS_KILLS }),
      ],
      400,
    );

    const eaten = foodWeb[KILLERS]?.meat.find((meat) => meat.speciesId === PREY);
    expect(eaten?.carcassKept).toBe(0);
    expect(eaten?.killKept).toBeGreaterThan(0);
  });

  it("another Species eating a kill's Carcass tallies it as Carcass", () => {
    const { foodWeb } = webAfter(
      [
        doomedPrey(),
        placed(KILLERS, 490, 500, { ...HUNTER, ...MOVES_ON }),
        placed(OTHER_KILLERS, 506, 500, {
          diet: "carnivore",
          carcassAttitude: 1,
          biteRating: 0,
          sprintRating: 0,
        }),
      ],
      100,
    );

    const eaten = foodWeb[OTHER_KILLERS]?.meat.find((meat) => meat.speciesId === PREY);
    expect(eaten?.carcassKept).toBeGreaterThan(0);
    expect(eaten?.killKept).toBe(0);
  });

  it("a kill's Carcass is the kill of the Species whose Bites took the most Health", () => {
    const { foodWeb } = webAfter(
      [
        doomedPrey(),
        placed(KILLERS, 490, 500, {
          ...HUNTER,
          ...EATS_KILLS,
          biteRating: ratingOf("biteRating", 1),
        }),
        placed(OTHER_KILLERS, 490, 505, {
          ...HUNTER,
          ...EATS_KILLS,
          biteRating: ratingOf("biteRating", 3),
        }),
      ],
      100,
    );

    const byKillers = foodWeb[KILLERS]?.meat.find((meat) => meat.speciesId === PREY);
    const byOthers = foodWeb[OTHER_KILLERS]?.meat.find((meat) => meat.speciesId === PREY);
    expect(byOthers?.carcassKept).toBe(0);
    expect(byKillers?.carcassKept).toBeGreaterThan(0);
  });

  it("a Species created mid-run has a Food Web row from its first tick", () => {
    const world = createWorld({ ...roomy, boids: [placed(PREY, 500, 500, {})] });
    world.submit({ type: "createSpecies", tick: 5, name: "Newcomers", colour: "#aaaaaa" });
    world.advance(6);
    const { species, tallies } = world.snapshot();
    const { foodWeb } = tallies;

    expect(foodWeb).toHaveLength(species.length);
    expect(foodWeb[species.length - 1]).toEqual({
      speciesId: species.length - 1,
      foodKept: 0,
      meat: [],
    });
  });

  it("a Species created mid-run tallies the Food it eats before any snapshot", () => {
    const world = createWorld({
      ...roomy,
      boids: [placed(PREY, 100, 100, {})],
      foodPatches: [{ x: 500, y: 500, radius: 40 }],
    });
    world.submit({ type: "createSpecies", tick: 5, name: "Newcomers", colour: "#aaaaaa" });
    const newcomers = roomy.species.length;
    for (const y of [490, 500, 510]) {
      world.submit({ type: "spawn", tick: 6, speciesId: newcomers, x: 500, y });
    }
    world.advance(300);
    const { tallies } = world.snapshot();
    const { foodWeb } = tallies;

    expect(foodWeb[newcomers]?.foodKept).toBeGreaterThan(0);
    expect(foodWeb.reduce((total, row) => total + row.foodKept, 0)).toBeCloseTo(
      tallies.foodKept,
      6,
    );
  });

  it("the Food Web tallies add up to the World's Mouthful tallies", () => {
    const world = createWorld({ randomSeed: 1, ...DEFAULT_WORLD });
    world.advance(1200);
    const { tallies } = world.snapshot();
    const { foodWeb } = tallies;
    const sum = (pick: (meat: (typeof foodWeb)[number]["meat"][number]) => number) =>
      foodWeb.reduce((total, row) => total + row.meat.reduce((t, meat) => t + pick(meat), 0), 0);

    expect(foodWeb.reduce((total, row) => total + row.foodKept, 0)).toBeCloseTo(
      tallies.foodKept,
      6,
    );
    // A killer's Mouthfuls of its kill's Carcass are Carcass Mouthfuls to the World but its kill to
    // the Food Web, so only meat as a whole adds up.
    expect(sum((meat) => meat.killKept + meat.carcassKept)).toBeCloseTo(tallies.carcassKept, 6);
  });
});
