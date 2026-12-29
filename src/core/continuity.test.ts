import { describe, expect, it } from "vitest";
import {
  createWorld,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  type BoidPlacement,
  type Genome,
} from ".";

// The neutral values of the Movement and Drives Traits: cruise at the full Sprint speed, chase at
// any Hunger, and ignore Alarm and Confidence. A Boid with all four moves as Boids did before them.
const NEUTRAL: Partial<Genome> = {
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

/** Ten grazers in a ring round the Food Patch and three hunters just outside it, facing about. */
function placements(grazer: Genome): BoidPlacement[] {
  const boids: BoidPlacement[] = [];
  for (let k = 0; k < 10; k++) {
    const angle = (k / 10) * 2 * Math.PI;
    boids.push({
      x: 300 + 60 * Math.cos(angle),
      y: 300 + 60 * Math.sin(angle),
      headingRadians: angle + 1,
      speciesId: GRAZERS,
      genome: grazer,
    });
  }
  for (let k = 0; k < 3; k++) {
    const angle = (k / 3) * 2 * Math.PI + 0.4;
    boids.push({
      x: 300 + 110 * Math.cos(angle),
      y: 300 + 110 * Math.sin(angle),
      headingRadians: angle + Math.PI,
      speciesId: HUNTERS,
      genome: HUNTER,
    });
  }
  return boids;
}

/** Every Boid's x, y and Energy after `TICKS` ticks, in snapshot order. */
function run(grazer: Genome): readonly (readonly [number, number, number])[] {
  const world = createWorld({
    randomSeed: 7,
    width: 600,
    height: 600,
    environment: { mutationRate: 0 },
    species: [
      { name: "Grazers", colour: "#7fd4ff" },
      { name: "Hunters", colour: "#ff7f7f" },
    ],
    foodPatches: [{ x: 300, y: 300, radius: 80 }],
    boids: placements(grazer),
  });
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
