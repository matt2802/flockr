import { describe, expect, it } from "vitest";
import { LAST_GASP, hardestTurn, sightOf } from "../../tests/seamHelpers";
import {
  createWorld,
  CRUISE_SPEED,
  massLawsOf,
  physiqueOf,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  STAMINA_TICKS,
  type BoidSnapshot,
  type Diet,
  type Genome,
  type InitialConditions,
} from ".";

const EAST = 0;
const DIETS: readonly Diet[] = ["herbivore", "carnivore"];
const CHASERS = 0;
const QUARRY = 1;

// Two Species, so a Boid of one can chase a Boid of the other.
const TWO_SPECIES: InitialConditions["species"] = [
  { name: "Chasers", colour: "#ff7f7f", seed: { diet: "carnivore" } },
  { name: "Quarry", colour: "#7fd4ff" },
];

// Steers by nothing: no Attitude towards anything, and no Flocking Rules.
const INDIFFERENT: Partial<Genome> = {
  herding: 0,
  smallerAttitude: 0,
  similarAttitude: 0,
  largerAttitude: 0,
  dietAttitude: 0,
  smallFoodAttitude: 0,
  richFoodAttitude: 0,
  carcassAttitude: 0,
  thicketAttitude: 0,
};

/** A whole Genome: the plain herbivore's, but for what `genome` changes. */
const grown = (genome: Partial<Genome>): Genome => ({ ...PLAIN_HERBIVORE_SEED, ...genome });

/** How far a Boid moved between two snapshots of it, in a World that doesn't wrap. */
const distanceMoved = (before: BoidSnapshot, after: BoidSnapshot) =>
  Math.hypot(after.x - before.x, after.y - before.y);

describe("Cruise speed and Sprint speed", () => {
  it.each(DIETS)(
    "a %s no Boid pulls on cruises at its Diet's share of its Sprint speed",
    (diet) => {
      const genome = grown({ ...INDIFFERENT, diet });
      const world = createWorld({
        randomSeed: 1,
        width: 1000,
        height: 1000,
        species: [{ name: "Blue", colour: "#7fd4ff", seed: { diet } }],
        boids: [{ x: 500, y: 500, headingRadians: EAST, genome }],
      });
      const before = world.snapshot().boids[0];
      world.advance(1);
      const after = world.snapshot().boids[0];
      if (!before || !after) throw new Error("the Boid is missing");

      const { sprintSpeed } = physiqueOf(genome);
      expect(distanceMoved(before, after) / sprintSpeed).toBeCloseTo(CRUISE_SPEED[diet], 9);
      expect(after.sprinting).toBe(false);
    },
  );

  it("a carnivore cruises at a smaller share of its Sprint speed than a herbivore", () => {
    expect(CRUISE_SPEED.carnivore).toBeLessThan(CRUISE_SPEED.herbivore);
    expect(CRUISE_SPEED.herbivore).toBeLessThan(1);
  });

  it("sprints while chasing another Boid, until its Stamina runs dry, then cruises until it has refilled a share of its pool", () => {
    // Chases a smaller Boid and Bites nothing. No `energy` is given, so it is placed with the
    // default, hungry.
    const chaser = grown({
      ...INDIFFERENT,
      diet: "carnivore",
      smallerAttitude: 2,
      biteRating: 0,
      ...sightOf(70),
    });
    // Smaller, steers by nothing, so it goes straight ahead, and cruises a little faster than the
    // chaser does: caught up with by a sprint but not reached, and in Sight all through the cruise.
    const chaserCruises = CRUISE_SPEED.carnivore * physiqueOf(chaser).sprintSpeed;
    const quarry = grown({
      ...INDIFFERENT,
      size: 3,
      biteRating: 0,
      sprintRating: ratingOf("sprintRating", (1.1 * chaserCruises) / CRUISE_SPEED.herbivore),
    });
    const world = createWorld({
      randomSeed: 1,
      width: 2000,
      height: 2000,
      wraparound: true,
      // Moving is free, so the chase can't starve either of them.
      environment: { movementCost: 0, mutationRate: 0 },
      species: TWO_SPECIES,
      boids: [
        { x: 940, y: 1000, headingRadians: EAST, speciesId: CHASERS, genome: chaser },
        { x: 1000, y: 1000, headingRadians: EAST, speciesId: QUARRY, genome: quarry },
      ],
    });

    // Each tick's sprinting and Stamina, from tick 1.
    const sprinting: boolean[] = [];
    const stamina: number[] = [];
    for (let tick = 1; tick <= 3 * STAMINA_TICKS; tick++) {
      world.advance(1);
      const boids = world.snapshot().boids;
      const chasing = boids[0];
      if (!chasing || chasing.speciesId !== CHASERS || boids.length !== 2) {
        throw new Error("the chase changed its Boids");
      }
      sprinting.push(chasing.sprinting);
      stamina.push(chasing.stamina);
    }

    expect(sprinting[0]).toBe(true);
    // Ticks count from 1, so index k is tick k + 1: it sprinted for the whole pool.
    const ranDry = sprinting.indexOf(false);
    expect(ranDry).toBe(STAMINA_TICKS);
    const rested = stamina.findIndex((share, k) => k >= ranDry && share >= 0.5);
    expect(rested).toBeGreaterThan(ranDry);
    for (let k = ranDry; k <= rested; k++) {
      expect(sprinting[k]).toBe(false);
      expect(stamina[k]).toBeGreaterThan(stamina[k - 1] ?? Infinity);
    }
    // Rested, it takes up the chase again.
    expect(sprinting[rested + 1]).toBe(true);
  });

  it("never sprints towards Food or Carcasses", () => {
    // Heads hard for the Food just ahead of it.
    const grazer = grown({ ...INDIFFERENT, smallFoodAttitude: 5, richFoodAttitude: 5 });
    const grazing = createWorld({
      randomSeed: 1,
      width: 1000,
      height: 1000,
      environment: { foodRegrowthRate: 0 },
      foodPatches: [{ x: 530, y: 500, radius: 0.01 }],
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome: grazer }],
    });
    // Heads hard for the Carcass a Boid of another Species leaves just ahead of it, starving on
    // the first tick.
    const scavenger = grown({ ...INDIFFERENT, diet: "carnivore", carcassAttitude: 5 });
    const scavenging = createWorld({
      randomSeed: 1,
      width: 1000,
      height: 1000,
      species: TWO_SPECIES,
      boids: [
        { x: 500, y: 500, headingRadians: EAST, speciesId: CHASERS, genome: scavenger },
        { x: 540, y: 500, headingRadians: EAST, speciesId: QUARRY, ...LAST_GASP },
      ],
    });

    for (const world of [grazing, scavenging]) {
      const start = world.snapshot().boids[0];
      for (let tick = 0; tick < 30; tick++) {
        world.advance(1);
        expect(world.snapshot().boids[0]?.sprinting).toBe(false);
      }
      const end = world.snapshot().boids[0];
      if (!start || !end) throw new Error("the Boid is missing");
      // It did head for it: it went east, not wherever wander took it.
      expect(end.x - start.x).toBeGreaterThan(20);
    }
    expect(scavenging.snapshot().carcasses.length).toBeGreaterThan(0);
  });

  it("pays for moving at the speed it moved, so cruising costs less than sprinting", () => {
    /**
     * The Energy a herbivore spends in 10 ticks at `movementCost`: sprinting, with a carnivore it
     * flees just ahead of it, or cruising, with the carnivore far out of its Sight.
     */
    const spent = (sprinting: boolean, movementCost: number) => {
      const fleer = grown({ ...INDIFFERENT, dietAttitude: -2 });
      const feared = grown({ ...INDIFFERENT, diet: "carnivore", sprintRating: 0 });
      const world = createWorld({
        randomSeed: 1,
        width: 1000,
        height: 1000,
        environment: { movementCost },
        species: TWO_SPECIES,
        boids: [
          { x: 500, y: 500, headingRadians: EAST, speciesId: QUARRY, genome: fleer },
          {
            x: sprinting ? 515 : 100,
            y: sprinting ? 505 : 100,
            headingRadians: EAST,
            speciesId: CHASERS,
            genome: feared,
          },
        ],
      });
      const before = world.snapshot().boids[0]?.energy ?? NaN;
      for (let tick = 0; tick < 10; tick++) {
        world.advance(1);
        expect(world.snapshot().boids[0]?.sprinting).toBe(sprinting);
      }
      return before - (world.snapshot().boids[0]?.energy ?? NaN);
    };
    const DEFAULT_MOVEMENT_COST = 1;
    const movingCost = (sprinting: boolean) =>
      spent(sprinting, DEFAULT_MOVEMENT_COST) - spent(sprinting, 0);

    expect(movingCost(false)).toBeGreaterThan(0);
    // Moving costs Mass × speed².
    expect(movingCost(false) / movingCost(true)).toBeCloseTo(CRUISE_SPEED.herbivore ** 2, 9);
  });

  it("turns tighter while cruising than while sprinting", () => {
    // The Player never makes a Boid sprint, so a Boid with it just ahead turns right round
    // cruising.
    const headingWith = (player: boolean) => {
      const world = createWorld({
        randomSeed: 1,
        width: 400,
        height: 400,
        boids: [{ x: 200, y: 200, headingRadians: EAST, genome: PLAIN_HERBIVORE_SEED }],
      });
      if (player) world.submit({ type: "movePlayer", tick: 0, x: 220, y: 199 });
      world.advance(1);
      return world.snapshot().boids[0]?.headingRadians ?? NaN;
    };
    const cruising = Math.abs(headingWith(true) - headingWith(false));
    const laws = massLawsOf(PLAIN_HERBIVORE_SEED);

    expect(cruising).toBeCloseTo(laws.cruiseMaxTurnRadiansPerTick, 10);
    expect(cruising).toBeGreaterThan(hardestTurn(PLAIN_HERBIVORE_SEED));
  });
});
