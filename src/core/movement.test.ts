import { describe, expect, it } from "vitest";
import { hardestTurn, sightOf } from "../../tests/seamHelpers";
import {
  createWorld,
  massLawsOf,
  physiqueOf,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  type BoidSnapshot,
  type Genome,
  type InitialConditions,
} from ".";

const EAST = 0;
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
  playerAttitude: 0,
  thicketAttitude: 0,
};

/** A whole Genome: the plain herbivore's, but for what `genome` changes. */
const grown = (genome: Partial<Genome>): Genome => ({ ...PLAIN_HERBIVORE_SEED, ...genome });

/** How far a Boid moved between two snapshots of it, in a World that doesn't wrap. */
const distanceMoved = (before: BoidSnapshot, after: BoidSnapshot) =>
  Math.hypot(after.x - before.x, after.y - before.y);

/** Every number anywhere in `value`, a snapshot or part of one, with the path it was found at. */
function numbersIn(value: unknown, path = "boid"): [string, number][] {
  if (typeof value === "number") return [[path, value]];
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, inner]) => numbersIn(inner, `${path}.${key}`));
}

describe("Cruise speed and Sprint speed", () => {
  it("cruises at its cruise speed when no Boid's Attitude pulls on it", () => {
    const genome = grown({ ...INDIFFERENT, cruiseSpeed: 0.5 });
    const world = createWorld({
      randomSeed: 1,
      width: 1000,
      height: 1000,
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome }],
    });
    const before = world.snapshot().boids[0];
    world.advance(1);
    const after = world.snapshot().boids[0];
    if (!before || !after) throw new Error("the Boid is missing");

    expect(
      Math.abs(distanceMoved(before, after) - 0.5 * physiqueOf(genome).sprintSpeed),
    ).toBeLessThan(1e-9);
    expect(after.sprinting).toBe(false);
  });

  it("sprints while chasing another Boid, until its Stamina runs dry, then cruises until it has refilled a share of its pool", () => {
    // Chases a smaller Boid, Bites nothing, and chases at any Hunger. It cruises at its full Sprint
    // speed, so it never falls behind, and sees far ahead, so its quarry stays in Sight.
    const chaser = grown({
      ...INDIFFERENT,
      diet: "carnivore",
      smallerAttitude: 2,
      biteRating: 0,
      hungerThreshold: 0,
      cruiseSpeed: 1,
      ...sightOf(80, Math.PI),
    });
    // Smaller, a little faster than the chaser, and steers by nothing, so it runs straight ahead.
    const quarry = grown({
      ...INDIFFERENT,
      size: 3,
      biteRating: 0,
      cruiseSpeed: 1,
      sprintRating: ratingOf("sprintRating", 1.05 * physiqueOf(chaser).sprintSpeed),
    });
    const staminaTicks = physiqueOf(chaser).staminaTicks;
    const world = createWorld({
      randomSeed: 1,
      width: 2000,
      height: 2000,
      wraparound: true,
      // Moving is free, so the chase can't starve either of them.
      environment: { movementCost: 0, mutationRate: 0 },
      species: TWO_SPECIES,
      boids: [
        { x: 985, y: 1000, headingRadians: EAST, speciesId: CHASERS, genome: chaser },
        { x: 1000, y: 1000, headingRadians: EAST, speciesId: QUARRY, genome: quarry },
      ],
    });

    // Each tick's sprinting and Stamina, from tick 1.
    const sprinting: boolean[] = [];
    const stamina: number[] = [];
    for (let tick = 1; tick <= 3 * staminaTicks; tick++) {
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
    const ranDry = sprinting.indexOf(false);
    expect(ranDry).toBeGreaterThan(0);
    // Ticks count from 1, so index k is tick k + 1.
    expect(ranDry + 1).toBeLessThanOrEqual(staminaTicks + 1);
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
        { x: 540, y: 500, headingRadians: EAST, speciesId: QUARRY, energy: 0.001 },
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
    /** The Energy a lone Boid with `cruiseSpeed` spends in 10 ticks at `movementCost`. */
    const spent = (cruiseSpeed: number, movementCost: number) => {
      const world = createWorld({
        randomSeed: 1,
        width: 1000,
        height: 1000,
        environment: { movementCost },
        boids: [
          { x: 500, y: 500, headingRadians: EAST, genome: grown({ ...INDIFFERENT, cruiseSpeed }) },
        ],
      });
      const before = world.snapshot().boids[0]?.energy ?? NaN;
      world.advance(10);
      return before - (world.snapshot().boids[0]?.energy ?? NaN);
    };
    const DEFAULT_MOVEMENT_COST = 1;
    const movingCost = (cruiseSpeed: number) =>
      spent(cruiseSpeed, DEFAULT_MOVEMENT_COST) - spent(cruiseSpeed, 0);

    expect(movingCost(0.5)).toBeGreaterThan(0);
    // Moving costs Mass × speed², so half the speed costs a quarter as much.
    expect(Math.abs(movingCost(1) / movingCost(0.5) - 4)).toBeLessThan(1e-9);
  });

  it("turns tighter while cruising than while sprinting", () => {
    const slow = grown({ cruiseSpeed: 0.5 });
    const full = grown({ cruiseSpeed: 1 });

    expect(hardestTurn(slow)).toBeCloseTo(massLawsOf(slow).cruiseMaxTurnRadiansPerTick, 10);
    expect(hardestTurn(slow)).toBeGreaterThan(hardestTurn(full));
  });

  it("a Boid whose cruise speed is 0 stands still, yet turns, eats the Food it stands on, and sprints after a Boid it chases", () => {
    const still = grown({ cruiseSpeed: 0, hungerThreshold: 0 });

    // Standing on Food, it eats it without moving.
    const onFood = createWorld({
      randomSeed: 1,
      width: 1000,
      height: 1000,
      environment: { foodRegrowthRate: 0 },
      foodPatches: [{ x: 500, y: 500, radius: 0.01 }],
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome: still }],
    });
    const start = onFood.snapshot().boids[0];
    let ate = false;
    for (let tick = 0; tick < 20; tick++) {
      onFood.advance(1);
      const now = onFood.snapshot().boids[0];
      if (!start || !now) throw new Error("the Boid is missing");
      expect(now.x).toBe(start.x);
      expect(now.y).toBe(start.y);
      if (now.gutFill > start.gutFill) ate = true;
    }
    expect(ate).toBe(true);

    // Fleeing the Player just ahead, it turns.
    expect(hardestTurn(still)).toBeGreaterThan(0);

    // Chasing a smaller Boid of another Species in its Sight, it sprints after it.
    const chaser = grown({
      ...still,
      ...INDIFFERENT,
      diet: "carnivore",
      smallerAttitude: 2,
      biteRating: 0,
    });
    const chase = createWorld({
      randomSeed: 1,
      width: 1000,
      height: 1000,
      species: TWO_SPECIES,
      boids: [
        { x: 500, y: 500, headingRadians: EAST, speciesId: CHASERS, genome: chaser },
        {
          x: 530,
          y: 500,
          headingRadians: EAST,
          speciesId: QUARRY,
          genome: grown({ ...INDIFFERENT, size: 2 }),
        },
      ],
    });
    const before = chase.snapshot().boids[0];
    chase.advance(1);
    const after = chase.snapshot().boids[0];
    if (!before || !after) throw new Error("the Boid is missing");
    expect(after.sprinting).toBe(true);
    expect(distanceMoved(before, after)).toBeGreaterThan(0);

    for (const snapshot of [onFood.snapshot().boids[0], after]) {
      for (const [path, value] of numbersIn(snapshot)) {
        expect(Number.isFinite(value), path).toBe(true);
      }
    }
  });
});
