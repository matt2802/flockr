import { beforeAll, describe, expect, it } from "vitest";
import { LAST_GASP } from "../../tests/seamHelpers";
import {
  createWorld,
  ENVIRONMENT_BOUNDS,
  ratingOf,
  type BoidPlacement,
  type Genome,
  type InitialConditions,
} from ".";

// Each test here pins one rule about the order a Tick runs in, and goes red when that order is
// swapped in `runTick`. The mechanics themselves are tested elsewhere.

const EAST = 0;
const GRAZERS = 0;
const HUNTERS = 1;
// One Bite from Death.
const LAST_HEALTH = 0.5;

// A roomy walled World with two Species, so a Boid of one can Bite and eat a Boid of the other.
// Food never regrows, so every Food gone is one a Boid ate.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  environment: { foodRegrowthRate: 0, mutationRate: 0 },
  species: [
    { name: "Grazers", colour: "#7fd4ff" },
    { name: "Hunters", colour: "#ff7f7f", seed: { diet: "carnivore" } },
  ],
} as const satisfies Partial<InitialConditions>;

/** A Food Patch so small that it holds a single Food, right at (500, 500). */
const loneFood = { x: 500, y: 500, radius: 0.01 };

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
    // No Toughness unless a test gives some, so a Boid's Mass is set by its size alone.
    genome: { toughnessRating: 0, ...genome },
    ...(energy !== undefined && { energy }),
    ...(health !== undefined && { health }),
  };
}

// Chases any Boid and keeps all the Energy of the Carcasses it eats. Slow, so it stays touching what
// it starts beside.
const HUNTER: Partial<Genome> = {
  smallerAttitude: 5,
  similarAttitude: 5,
  largerAttitude: 5,
  herding: 0,
  sprintRating: 0,
  diet: "carnivore",
  biteRating: ratingOf("biteRating", 2),
};
// Bites nothing back, and is slow, so a hunter behind it stays touching it.
const DOOMED: Partial<Genome> = { biteRating: 0, sprintRating: 0, size: 8 };

describe("the order a Tick runs in", () => {
  // Eating comes before Digestion, and both before spending Energy: what a Boid ate this Tick starts
  // turning into Energy at once.
  it("a Boid that reaches Food on its last legs is saved by it", () => {
    function survives(withFood: boolean): boolean {
      const world = createWorld({
        ...roomy,
        ...(withFood && { foodPatches: [loneFood] }),
        boids: [{ ...placed(GRAZERS, 500, 500, { diet: "herbivore" }), ...LAST_GASP }],
      });
      world.advance(1);
      return world.snapshot().boids.length === 1;
    }

    expect(survives(false)).toBe(false);
    expect(survives(true)).toBe(true);
  });

  // Carcasses fade before this Tick's Deaths.
  it("a new Carcass starts out holding all it was left with, however fast Carcasses fade", () => {
    function carcassOnTheTickOfDeath(carcassFadeTicks: number): number {
      const world = createWorld({
        ...roomy,
        environment: { ...roomy.environment, carcassFadeTicks },
        boids: [{ ...placed(GRAZERS, 500, 500, {}), ...LAST_GASP }],
      });
      world.advance(1);
      const { boids, carcasses } = world.snapshot();
      expect(boids).toHaveLength(0);
      return carcasses[0]?.energy ?? NaN;
    }

    const { min, max } = ENVIRONMENT_BOUNDS.carcassFadeTicks;
    const fast = carcassOnTheTickOfDeath(min);
    const slow = carcassOnTheTickOfDeath(max);
    expect(fast).toBeGreaterThan(0);
    expect(fast).toBeCloseTo(slow, 9);
  });

  // Biting comes after eating.
  it("a Bite ends the Eating Time of a Mouthful taken on the same Tick, so its victim can flee on the next", () => {
    // Bigger than the grazer, so its smaller Attitude makes it chase it.
    const biter: Partial<Genome> = {
      size: 6,
      sprintRating: 0,
      smallerAttitude: 5,
    };
    const world = createWorld({
      ...roomy,
      foodPatches: [loneFood],
      boids: [placed(GRAZERS, 500, 500, {}, 10), placed(HUNTERS, 492, 500, biter)],
    });
    const grown = world.snapshot().food[0]?.energy ?? NaN;
    const whole = world.snapshot().boids[0]?.health ?? NaN;

    world.advance(1);
    const afterTheMouthful = world.snapshot();
    const grazer = afterTheMouthful.boids.find((boid) => boid.speciesId === GRAZERS);
    expect(afterTheMouthful.food[0]?.energy).toBeLessThan(grown);
    expect(grazer?.health).toBeLessThan(whole);
    expect(grazer?.eating).toBe(false);

    world.advance(1);
    const fled = world.snapshot().boids.find((boid) => boid.speciesId === GRAZERS);
    expect(fled?.x !== grazer?.x || fled?.y !== grazer?.y).toBe(true);
  });

  // Deaths by wounds are settled while this Tick's Bites are still written down, after eating, and
  // Carcasses are indexed at the start of a Tick.
  it("a kill's Carcass remembers the killers that Tick's Bites found, and they eat it from the next Tick", () => {
    const eatsKills = { ...HUNTER, carcassAttitude: 1 };
    const world = createWorld({
      ...roomy,
      boids: [
        placed(GRAZERS, 500, 500, DOOMED, undefined, LAST_HEALTH),
        placed(HUNTERS, 490, 497, eatsKills),
        placed(HUNTERS, 490, 503, eatsKills),
      ],
    });

    world.advance(1);
    const killed = world.snapshot();
    expect(killed.boids.map((boid) => boid.speciesId)).toEqual([HUNTERS, HUNTERS]);
    for (const killer of killed.boids) {
      expect(killer.gut).toBe(0);
      expect(killer.eating).toBe(false);
    }
    expect(killed.carcasses).toHaveLength(1);

    world.advance(1);
    const { boids, tallies } = world.snapshot();
    for (const killer of boids) {
      expect(killer.gut).toBeGreaterThan(0);
      expect(killer.eating).toBe(true);
    }
    // Their Mouthfuls count as their kill, not as a Carcass of someone else's.
    const eaten = tallies.foodWeb[HUNTERS]?.meat.find((meat) => meat.speciesId === GRAZERS);
    expect(eaten?.killKept).toBeGreaterThan(0);
    expect(eaten?.carcassKept).toBe(0);
  });

  // Deaths by wounds are settled before Upkeep, and a Boid they took is gone by then.
  describe("a Boid Bitten with no Energy, on the Tick its Health runs out", () => {
    const eatsKills = { ...HUNTER, carcassAttitude: 1 };
    const beside = (health?: number) =>
      createWorld({
        ...roomy,
        boids: [placed(GRAZERS, 500, 500, DOOMED, 0, health), placed(HUNTERS, 490, 500, eatsKills)],
      });
    // What the hunter's one Bite takes from it in a Tick, and then the Health its Upkeep burns.
    let wound = NaN;
    let burnt = NaN;
    beforeAll(() => {
      const whole = beside();
      const wholeHealth = whole.snapshot().boids[0]?.health ?? NaN;
      whole.advance(1);
      wound = whole.snapshot().tallies.wounds;
      burnt = wholeHealth - wound - (whole.snapshot().boids[0]?.health ?? NaN);
    });

    it.each([
      {
        by: "of its wounds, if the Bite takes the last of it",
        healthOf: () => 0.5 * wound,
        kills: 1,
      },
      {
        by: "of starvation, if the Bite leaves it some",
        healthOf: () => wound + 0.5 * burnt,
        kills: 0,
      },
    ])("dies once, $by, and leaves one Carcass", ({ healthOf, kills }) => {
      const world = beside(healthOf());
      world.advance(1);
      const after = world.snapshot();

      expect(after.boids.map((boid) => boid.speciesId)).toEqual([HUNTERS]);
      expect(after.tallies.bites).toBeGreaterThan(0);
      expect(after.tallies.kills).toBe(kills);
      expect(after.tallies.starvations).toBe(1 - kills);
      expect(after.carcasses).toHaveLength(1);

      // Starved, it has no killer, so the hunter's Mouthful counts as a Carcass, not as its kill.
      world.advance(1);
      const { foodWeb } = world.snapshot().tallies;
      const eaten = foodWeb[HUNTERS]?.meat.find((meat) => meat.speciesId === GRAZERS);
      expect(eaten?.kills).toBe(kills);
      expect((eaten?.killKept ?? NaN) > 0).toBe(kills === 1);
      expect((eaten?.carcassKept ?? NaN) > 0).toBe(kills === 0);
    });
  });
});
