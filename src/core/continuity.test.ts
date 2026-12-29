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

// The neutral values of the Movement and Drives Traits: cruise at the full Sprint speed, chase at
// any Hunger, and ignore Alarm and Confidence. A Boid with all four moves as Boids did before them.
// Feeding style 1, the kill end, is today's Bite.
const NEUTRAL: Partial<Genome> = {
  feedingStyle: 1,
  cruiseSpeed: 1,
  hungerThreshold: 0,
  alarmResponse: 0,
  confidenceResponse: 0,
};
const GRAZER: Genome = { ...PLAIN_HERBIVORE_SEED, ...NEUTRAL };
// Grazers that flee the hunters and any larger Boid, so the pull of other Boids that pushes away,
// and not only the pull that draws in, is covered.
const FLEEING_GRAZER: Genome = { ...GRAZER, dietAttitude: -2, largerAttitude: -1 };
const HUNTER: Genome = { ...PLAIN_CARNIVORE_SEED, ...NEUTRAL };
const GRAZERS = 0;
const HUNTERS = 1;
const TICKS = 300;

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

/** Every Boid's x, y and Energy after `TICKS` ticks, in snapshot order. */
function run(grazer: Genome): readonly (readonly [number, number, number])[] {
  const world = worldOf(placements(grazer));
  world.advance(TICKS);
  return world.snapshot().boids.map(({ x, y, energy }) => [x, y, energy] as const);
}

// Recorded from the code at the start of stage 3's Task 3, before cruise, sprint and Stamina, when
// every Boid moved at its full speed every tick. In those 300 ticks the hunters Bite the grazers,
// kill one and eat it, and the grazers graze. Each row is one Boid's x, y and Energy.
const BEFORE_THIS_STAGE: readonly (readonly [number, number, number])[] = [
  [408.93026044197586, 213.89302114905115, 55.06649934040835],
  [376.58410290995675, 280.4418746389327, 65.20999146397145],
  [352.15733952037965, 287.53680572173687, 56.29865601200596],
  [364.41729988228707, 277.8646734359853, 50.30104184575794],
  [301.2545349550425, 244.83956590231782, 66.71820158523671],
  [318.14482954015847, 274.03635415795094, 9.104556995966368],
  [326.2355187517013, 258.1748989138676, 56.45075048264946],
  [421.52287741495866, 512.3769082020569, 13.095750748745626],
  [194.4119372664333, 235.90216555006162, 66.66832187517825],
  [561.5886798826076, 68.58247356263155, 16.429084082078884],
  [343.67121410884505, 275.7063502658757, 8.654525469038061],
  [552.151761379831, 80.17180773446087, 5.762417415412635],
];

// Recorded from the same code, with the grazers fleeing: the hunters chase them, and they run.
const FLEEING_BEFORE_THIS_STAGE: readonly (readonly [number, number, number])[] = [
  [474.0181886959666, 554.515206445329, 62.90446262805205],
  [555.129266623928, 443.57713126695245, 50.40639395057011],
  [543.7945936497248, 458.78115487275267, 42.03053671370857],
  [538.7708165784026, 220.59364416606033, 55.92279877514448],
  [555.0930402976771, 60.79258544231943, 42.03053671370857],
  [560.3625376478731, 426.8129915581633, 55.289188746442996],
  [557.7616626844293, 461.2762352530976, 62.96532267867268],
  [458.72343866309603, 545.9402543394667, 42.53072665135025],
  [397.3478175874784, 162.52887851583444, 56.94657073293714],
  [257.8133106311906, 184.48052707096676, 32.03293435755084],
  [542.859218310876, 415.0661647138458, 9.762417415412463],
  [527.9874757396366, 420.9042863822735, 5.737150521575507],
];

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

describe("continuity with the Boids before Movement and Drives", () => {
  it("a Boid with cruise speed 1, Hunger threshold 0 and both Drive responses 0 moves exactly as before this stage", () => {
    expectRecorded(run(GRAZER), BEFORE_THIS_STAGE);
  });

  it("grazers that flee, with those neutral values, flee exactly as before this stage", () => {
    expectRecorded(run(FLEEING_GRAZER), FLEEING_BEFORE_THIS_STAGE);
  });
});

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
