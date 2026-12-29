import { describe, expect, it } from "vitest";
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
// Enough Energy to die on the first tick, whatever the Boid's Traits cost.
const LAST_GASP = 0.001;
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
    { name: "Hunters", colour: "#ff7f7f" },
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

// Chases any Boid and keeps all the Energy of the
// Boids it eats. Slow, so it stays touching what it starts beside.
const HUNTER: Partial<Genome> = {
  smallerAttitude: 5,
  similarAttitude: 5,
  largerAttitude: 5,
  herding: 0,
  sprintRating: 0,
  diet: 1,
  biteRating: ratingOf("biteRating", 2),
  smallFoodAttitude: 0,
  richFoodAttitude: 0,
};
// Bites nothing back, and is slow, so a hunter behind it stays touching it.
const DOOMED: Partial<Genome> = { biteRating: 0, sprintRating: 0, size: 8 };

describe("the order a Tick runs in", () => {
  // Eating comes before spending Energy.
  it("a Boid that reaches Food on its last legs is saved by it", () => {
    function survives(withFood: boolean): boolean {
      const world = createWorld({
        ...roomy,
        ...(withFood && { foodPatches: [loneFood] }),
        boids: [placed(GRAZERS, 500, 500, { diet: 0 }, LAST_GASP)],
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
        boids: [placed(GRAZERS, 500, 500, {}, LAST_GASP)],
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
    // Bigger than the grazer, so its smaller Attitude makes it chase it. It ignores Food.
    const biter: Partial<Genome> = {
      size: 6,
      sprintRating: 0,
      smallerAttitude: 5,
      smallFoodAttitude: 0,
      richFoodAttitude: 0,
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

  // Kills are eaten at once, while this Tick's Bites are still written down.
  it("the killers of a Boid take their Mouthfuls of it on the Tick of the kill, found by that Tick's Bites", () => {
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

    const { boids, carcasses } = world.snapshot();
    expect(boids.map((boid) => boid.speciesId)).toEqual([HUNTERS, HUNTERS]);
    for (const killer of boids) {
      expect(killer.gut).toBeGreaterThan(0);
      expect(killer.eating).toBe(true);
    }
    // A big Boid, worth more than both Mouthfuls, so the rest is left as its Carcass.
    expect(carcasses).toHaveLength(1);
  });

  // Digestion comes after eating, and before spending.
  it("what a Boid ate this Tick starts turning into Energy at once, and can save it on its last legs", () => {
    function killerSurvives(carcassAttitude: number): boolean {
      const world = createWorld({
        ...roomy,
        boids: [
          placed(GRAZERS, 500, 500, DOOMED, undefined, LAST_HEALTH),
          placed(HUNTERS, 490, 500, { ...HUNTER, carcassAttitude }, LAST_GASP),
        ],
      });
      world.advance(1);
      const { boids } = world.snapshot();
      // The kill happened either way.
      expect(boids.some((boid) => boid.speciesId === GRAZERS)).toBe(false);
      return boids.length === 1;
    }

    // A killer that moves on from its kill starves; one that eats it is kept alive by Digestion.
    expect(killerSurvives(0)).toBe(false);
    expect(killerSurvives(1)).toBe(true);
  });

  // Species averages are taken after this Tick's Deaths.
  it("Divergence is measured against the living, not the Boids that died this Tick", () => {
    // Far from the default Seed in many Traits.
    const unlike: Partial<Genome> = {
      sprintRating: 0,
      biteRating: 20,
      diet: 1,
      smallerAttitude: 5,
      similarAttitude: 5,
    };
    const world = createWorld({
      ...roomy,
      environment: { ...roomy.environment, speciationThreshold: 0.1 },
      boids: [
        // Of the Seed, with Energy to reproduce at once.
        { x: 500, y: 500, headingRadians: EAST, speciesId: GRAZERS, energy: 300 },
        // Many unlike Boids of the same Species, all starving on this Tick.
        ...Array.from({ length: 20 }, (_, i) =>
          placed(GRAZERS, 50 + 40 * i, 100, unlike, LAST_GASP),
        ),
      ],
    });

    world.advance(1);

    const { boids, species } = world.snapshot();
    // The parent and its Child, still of their Species: against the dead, both would be divergent.
    expect(boids.map((boid) => boid.speciesId)).toEqual([GRAZERS, GRAZERS]);
    expect(species).toHaveLength(roomy.species.length);
  });
});
