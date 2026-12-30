import { describe, expect, it } from "vitest";
import {
  createWorld,
  massLawsOf,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  type BoidPlacement,
  type Genome,
  type Tallies,
} from ".";

// The neutral values of the Movement and Drives Traits, and of Feeding style: cruise at the full
// Sprint speed, chase at any Hunger, ignore Alarm and Confidence, and Bite at the kill end. A Boid
// with all five moves and Bites as Boids did before them.
const NEUTRAL: Partial<Genome> = {
  feedingStyle: 1,
  cruiseSpeed: 1,
  hungerThreshold: 0,
  alarmResponse: 0,
  confidenceResponse: 0,
};
const GRAZER: Genome = { ...PLAIN_HERBIVORE_SEED, ...NEUTRAL };
const HUNTER: Genome = { ...PLAIN_CARNIVORE_SEED, ...NEUTRAL };
const GRAZERS = 0;
const HUNTERS = 1;

/**
 * Ten grazers in a ring round the Food Patch and three hunters just outside it, facing about. Grazer
 * k starts with `grazerEnergy(k)`, a Spawned Boid's Energy where that is undefined.
 */
function placements(
  grazer: Genome,
  hunter: Genome = HUNTER,
  grazerEnergy: (k: number) => number | undefined = () => undefined,
): BoidPlacement[] {
  const boids: BoidPlacement[] = [];
  for (let k = 0; k < 10; k++) {
    const angle = (k / 10) * 2 * Math.PI;
    const energy = grazerEnergy(k);
    boids.push({
      x: 300 + 60 * Math.cos(angle),
      y: 300 + 60 * Math.sin(angle),
      headingRadians: angle + 1,
      speciesId: GRAZERS,
      genome: grazer,
      ...(energy === undefined ? {} : { energy }),
    });
  }
  for (let k = 0; k < 3; k++) {
    const angle = (k / 3) * 2 * Math.PI + 0.4;
    boids.push({
      x: 300 + 110 * Math.cos(angle),
      y: 300 + 110 * Math.sin(angle),
      headingRadians: angle + Math.PI,
      speciesId: HUNTERS,
      genome: hunter,
    });
  }
  return boids;
}

/** A World of `boids` round one Food Patch, with no Mutation. */
function worldOf(boids: BoidPlacement[]) {
  return createWorld({
    randomSeed: 7,
    width: 600,
    height: 600,
    environment: { mutationRate: 0 },
    species: [
      { name: "Grazers", colour: "#7fd4ff" },
      { name: "Hunters", colour: "#ff7f7f" },
    ],
    foodPatches: [{ x: 300, y: 300, radius: 80 }],
    boids,
  });
}

/** Asserts every Boid's x, y and Energy are those recorded. */
function expectRecorded(
  now: readonly (readonly [number, number, number])[],
  recorded: readonly (readonly [number, number, number])[],
): void {
  expect(now).toHaveLength(recorded.length);
  for (let i = 0; i < now.length; i++) {
    const [x, y, energy] = now[i] ?? [NaN, NaN, NaN];
    const [xBefore, yBefore, energyBefore] = recorded[i] ?? [NaN, NaN, NaN];
    expect(x).toBeCloseTo(xBefore, 6);
    expect(y).toBeCloseTo(yBefore, 6);
    expect(energy).toBeCloseTo(energyBefore, 6);
  }
}

// Hunters with a weak Bite, which wound the grazers without killing one in the run, so the case
// covers Biting but no kill: how a kill is eaten is left out of it. At a Bite Rating of 2 the
// grazers' Bites back kill a hunter late in the run; at 2.5 the hunters come through it with well
// over half their Health.
const WEAK_HUNTER: Genome = { ...HUNTER, biteRating: 2.5 };
const TICKS_BEFORE_SECOND_REPRODUCTION = 200;

/** The odd-numbered grazers start at 0.9 × their Reproduction Energy, so some reproduce. */
function nearlyReadyEnergy(k: number): number | undefined {
  return k % 2 === 1 ? 0.9 * massLawsOf(GRAZER).reproductionEnergy : undefined;
}

/** Every Boid's x, y and Energy, and the Tallies, after TICKS_BEFORE_SECOND_REPRODUCTION ticks. */
function runBeforeSecondReproduction(): {
  readonly boids: readonly (readonly [number, number, number])[];
  readonly tallies: Tallies;
} {
  const world = worldOf(placements(GRAZER, WEAK_HUNTER, nearlyReadyEnergy));
  world.advance(TICKS_BEFORE_SECOND_REPRODUCTION);
  const { boids, tallies } = world.snapshot();
  return { boids: boids.map(({ x, y, energy }) => [x, y, energy] as const), tallies };
}

// Recorded from the code at the base commit of stage 4's Task 3 (a532a2f), before Gestation and
// every other change of this stage. In those 200 ticks the hunters Bite the grazers, the grazers
// Bite back, the five nearly ready grazers reproduce, and nobody dies. Each row is one Boid's x, y
// and Energy.
const BEFORE_STAGE_4: readonly (readonly [number, number, number])[] = [
  [314.23656759309637, 271.4244943098002, 52.28275074551319],
  [352.6430276471272, 330.85222850924237, 45.15556546579276],
  [119.1064228588467, 533.246280684018, 47.264834354444545],
  [238.52010764233398, 280.9649686353197, 48.44322141172438],
  [310.93883971204457, 282.9124083257403, 51.389691293788985],
  [323.77681628960175, 117.12536658251564, 49.67211220175469],
  [224.64505919331003, 448.2480404815875, 22.83004838948112],
  [341.75818355348736, 306.1401071896133, 47.34819098683495],
  [207.4123200766388, 462.39950143483725, 24.163381722814353],
  [246.00950349711337, 261.95796705329747, 48.22063498833047],
  [459.83837578593824, 107.59779827934105, 22.466240635172806],
  [259.34623863112495, 274.16514600789657, 16.696810981850472],
  [448.86336502619247, 122.34518966685081, 15.691960522284612],
  [129.77221327704515, 547.2447668020687, 28.264704374059285],
  [290.1793448816386, 322.0495029344015, 43.973790556927476],
  [320.810098490205, 372.85451562901034, 37.11431512338868],
  [363.9882139700581, 333.46892027289687, 47.388470712697014],
  [304.6201529476044, 289.75224346256744, 39.07079397841385],
];

describe("continuity with the Boids before stage 4", () => {
  it("a Boid of Feeding style 1, before its second Reproduction, lives exactly as before stage 4", () => {
    // The run is shorter than any parent needs to earn back its Reproduction Energy from the half it
    // keeps, digesting flat out, so no Boid reproduces twice in it and Gestation can't bind.
    for (const genome of [GRAZER, WEAK_HUNTER]) {
      const { reproductionEnergy, digestionEnergyPerTick } = massLawsOf(genome);
      expect(TICKS_BEFORE_SECOND_REPRODUCTION).toBeLessThan(
        reproductionEnergy / 2 / digestionEnergyPerTick,
      );
    }

    const { boids, tallies } = runBeforeSecondReproduction();

    // The run shows what the case exercises: Bites land and Boids reproduce, but none is killed.
    expect(tallies.bites).toBeGreaterThan(0);
    expect(tallies.reproductions).toBeGreaterThan(0);
    expect(tallies.kills).toBe(0);
    expectRecorded(boids, BEFORE_STAGE_4);
  });
});
