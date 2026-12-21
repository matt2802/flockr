import { describe, expect, it } from "vitest";
import { createWorld, type BoidPlacement, type Genome } from ".";

const EAST = 0;
const DEAD = 0;
const EATERS = 1;
// Enough Energy to die on the first tick, whatever the Boid's Traits cost.
const LAST_GASP = 0.001;

// A roomy walled World with two Species, so a Boid of one can eat a Carcass of the other.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  species: [
    { name: "Doomed", colour: "#7fd4ff" },
    { name: "Scavengers", colour: "#ff7f7f" },
  ],
} as const;

function placed(
  speciesId: number,
  x: number,
  y: number,
  genome: Partial<Genome> = {},
  energy?: number,
): BoidPlacement {
  return {
    x,
    y,
    headingRadians: EAST,
    speciesId,
    genome,
    ...(energy !== undefined && { energy }),
  };
}

// Eats Carcasses it touches; slow, so it stays touching the one beside it for the whole run.
const SCAVENGER: Partial<Genome> = { carcassAttitude: 1, speed: 0.2, bite: 1 };

interface Feast {
  /**
   * Energy the eater gained from the Carcass, counting what is still in its Gut: its Energy against
   * a run where it ignores Carcasses.
   */
  readonly eaterGain: number;
  /** Energy the Carcass lost to Bites: its Energy against a run with no eater beside it. */
  readonly carcassLoss: number;
}

/**
 * A Boid of `eaterSpecies` and `eater` Traits beside a Boid of DEAD that dies on the first tick,
 * run for `ticks` ticks of eating its Carcass. Spending on living and moving never depends on
 * where a Boid goes, so the comparison runs isolate what eating did.
 */
function feast(eater: Partial<Genome>, ticks: number, eaterSpecies = EATERS): Feast {
  function run(eaterGenome: Partial<Genome>, withEater: boolean) {
    const world = createWorld({
      ...roomy,
      boids: [
        placed(DEAD, 500, 500, {}, LAST_GASP),
        ...(withEater ? [placed(eaterSpecies, 497, 500, eaterGenome)] : []),
      ],
    });
    // The first tick kills the Boid and leaves its Carcass; eating starts on the next.
    world.advance(1 + ticks);
    const { boids, carcasses } = world.snapshot();
    const eater = boids[0];
    return {
      eaterEnergy: (eater?.energy ?? NaN) + (eater?.gut ?? NaN),
      carcassEnergy: carcasses[0]?.energy ?? 0,
    };
  }
  const eating = run(eater, true);
  const ignoring = run({ ...eater, carcassAttitude: 0 }, true);
  const alone = run(eater, false);
  return {
    eaterGain: eating.eaterEnergy - ignoring.eaterEnergy,
    carcassLoss: alone.carcassEnergy - eating.carcassEnergy,
  };
}

describe("Carcasses", () => {
  it("every Death leaves a Carcass where the Boid died, holding Energy in proportion to its size", () => {
    const world = createWorld({
      ...roomy,
      boids: [
        placed(DEAD, 200, 500, { size: 4 }, LAST_GASP),
        placed(DEAD, 800, 500, { size: 8 }, LAST_GASP),
      ],
    });
    world.advance(1);

    const { boids, carcasses } = world.snapshot();
    expect(boids).toHaveLength(0);
    expect(carcasses).toHaveLength(2);
    const [small, big] = carcasses;
    // Where it got to on its last tick of moving, within a tick's travel of where it started.
    expect(Math.abs((small?.x ?? NaN) - 200)).toBeLessThanOrEqual(2);
    expect(Math.abs((big?.x ?? NaN) - 800)).toBeLessThanOrEqual(2);
    expect(small?.size).toBe(4);
    expect(small?.speciesId).toBe(DEAD);
    expect(small?.energy).toBeGreaterThan(0);
    expect(big?.energy).toBeCloseTo(2 * (small?.energy ?? NaN), 9);
  });

  // A Carcass also holds whatever Energy its Boid had left, but Death comes only once a Boid's
  // Energy has run out, so through the seam that part is always nothing. This pins down that it
  // adds nothing, and that nothing comes off for a Boid that died owing Energy.
  it("a Boid dies with no Energy left over, so its Carcass holds its size's worth alone", () => {
    const world = createWorld({
      ...roomy,
      boids: [
        placed(DEAD, 200, 500, { size: 4 }, LAST_GASP),
        placed(DEAD, 500, 500, { size: 4 }, 0),
        placed(DEAD, 800, 500, { size: 4 }, -50),
      ],
    });
    world.advance(1);

    const [barelyAlive, empty, owing] = world.snapshot().carcasses;
    expect(barelyAlive?.energy).toBeGreaterThan(0);
    expect(empty?.energy).toBeCloseTo(barelyAlive?.energy ?? NaN, 9);
    expect(owing?.energy).toBeCloseTo(barelyAlive?.energy ?? NaN, 9);
  });

  it("a Carcass fades steadily to nothing over the Environment's Carcass fade time", () => {
    const carcassFadeTicks = 600;
    const world = createWorld({
      ...roomy,
      environment: { carcassFadeTicks },
      boids: [placed(DEAD, 500, 500, {}, LAST_GASP)],
    });
    world.advance(1);
    const left = world.snapshot().carcasses[0]?.energy ?? NaN;

    world.advance(carcassFadeTicks / 2);
    expect(world.snapshot().carcasses[0]?.energy).toBeCloseTo(left / 2, 9);
    world.advance(carcassFadeTicks / 2 - 1);
    expect(world.snapshot().carcasses).toHaveLength(1);
    world.advance(1);
    expect(world.snapshot().carcasses).toHaveLength(0);
  });

  it("fades by default over its Environment's Carcass fade time, lasting a while", () => {
    const world = createWorld({ ...roomy, boids: [placed(DEAD, 500, 500, {}, LAST_GASP)] });
    world.advance(1);
    const { carcassFadeTicks } = world.snapshot().environment;
    // Coarse, so that tuning the default doesn't break it: long enough for scavengers to find.
    expect(carcassFadeTicks).toBeGreaterThanOrEqual(10 * 60);

    world.advance(carcassFadeTicks / 2);
    expect(world.snapshot().carcasses).toHaveLength(1);
    world.advance(carcassFadeTicks);
    expect(world.snapshot().carcasses).toHaveLength(0);
  });

  it("fades at a new rate from the tick a setEnvironment action is stamped with", () => {
    const world = createWorld({
      ...roomy,
      environment: { carcassFadeTicks: 1000 },
      boids: [placed(DEAD, 500, 500, {}, LAST_GASP)],
    });
    world.submit({ type: "setEnvironment", tick: 101, environment: { carcassFadeTicks: 2000 } });
    world.advance(1);
    const left = world.snapshot().carcasses[0]?.energy ?? NaN;

    // 100 ticks at a tenth of the Carcass per 100 ticks, then 200 at half that.
    world.advance(300);
    expect(world.snapshot().carcasses[0]?.energy).toBeCloseTo(left * 0.8, 9);
  });

  it("a Boid whose Attitude towards Carcasses is to chase Bites one it touches, a carnivore keeping all the Energy drained, a generalist less than half and a herbivore none", () => {
    const carnivore = feast({ ...SCAVENGER, diet: 1 }, 20);
    const generalist = feast({ ...SCAVENGER, diet: 0.5 }, 20);
    const herbivore = feast({ ...SCAVENGER, diet: 0 }, 20);

    // One Bite a tick for 20 ticks, at a Bite of 1 Energy per tick.
    expect(carnivore.carcassLoss).toBeCloseTo(20, 9);
    expect(carnivore.eaterGain).toBeCloseTo(20, 9);
    expect(generalist.carcassLoss).toBeCloseTo(20, 9);
    expect(generalist.eaterGain).toBeGreaterThan(0);
    expect(generalist.eaterGain).toBeLessThan(10);
    expect(herbivore.carcassLoss).toBeCloseTo(20, 9);
    expect(herbivore.eaterGain).toBeCloseTo(0, 9);
  });

  it("a Boid that ignores or flees Carcasses never Bites one", () => {
    expect(feast({ ...SCAVENGER, diet: 1, carcassAttitude: 0 }, 20).carcassLoss).toBe(0);
    expect(feast({ ...SCAVENGER, diet: 1, carcassAttitude: -1 }, 20).carcassLoss).toBe(0);
  });

  it("a Boid never Bites the Carcass of its own Species", () => {
    const sameSpecies = feast({ ...SCAVENGER, diet: 1 }, 20, DEAD);
    expect(sameSpecies.carcassLoss).toBe(0);
    expect(sameSpecies.eaterGain).toBe(0);
  });

  it("Bites on one Carcass stack, sharing what it holds when they ask for more, and leave nothing behind", () => {
    const eater = { ...SCAVENGER, diet: 1, bite: 10 };
    const world = createWorld({
      ...roomy,
      boids: [
        placed(DEAD, 500, 500, { size: 1 }, LAST_GASP),
        placed(EATERS, 497, 500, eater),
        placed(EATERS, 503, 500, eater),
      ],
    });
    world.advance(1);
    const held = world.snapshot().carcasses[0]?.energy ?? NaN;
    // Counting what is in each Gut, where eating puts Energy before Digestion turns it into Energy.
    const before = world.snapshot().boids.map((boid) => boid.energy + boid.gut);
    // Two Bites of 10 ask for more than a size-1 Carcass holds.
    expect(held).toBeLessThan(20);

    world.advance(1);
    const { boids, carcasses } = world.snapshot();
    expect(carcasses).toHaveLength(0);
    for (const [i, boid] of boids.entries()) {
      // Each got half of what the Carcass held, less one tick of living and moving, which costs
      // far less than one Energy.
      const spent = (before[i] ?? NaN) + held / 2 - (boid.energy + boid.gut);
      expect(spent).toBeGreaterThan(0);
      expect(spent).toBeLessThan(0.5);
    }
  });
});

describe("Attitude towards Carcasses", () => {
  // A Boid at (500, 500) heading east, and a Boid that dies on the first tick at (x, y).
  function boidNearOneCarcass(
    carcassX: number,
    carcassY: number,
    carcassAttitude: number,
    observerSpecies = EATERS,
    ticks = 15,
  ) {
    const world = createWorld({
      ...roomy,
      boids: [
        placed(DEAD, carcassX, carcassY, {}, LAST_GASP),
        placed(observerSpecies, 500, 500, { carcassAttitude }),
      ],
    });
    world.advance(ticks);
    const { boids, carcasses } = world.snapshot();
    expect(carcasses).toHaveLength(1);
    const boid = boids[0];
    const carcass = carcasses[0];
    return {
      x: boid?.x ?? NaN,
      y: boid?.y ?? NaN,
      distance: Math.hypot(
        (boid?.x ?? NaN) - (carcass?.x ?? NaN),
        (boid?.y ?? NaN) - (carcass?.y ?? NaN),
      ),
    };
  }

  it("a Boid with a positive Attitude towards Carcasses steers towards a Carcass in its Sight", () => {
    // Ahead and off to one side, inside the default Sight range and cone.
    const ignoring = boidNearOneCarcass(530, 470, 0);
    const chasing = boidNearOneCarcass(530, 470, 2);
    expect(chasing.distance).toBeLessThan(ignoring.distance - 5);
  });

  it("a Boid with a negative Attitude towards Carcasses steers away from a Carcass in its Sight", () => {
    const ignoring = boidNearOneCarcass(530, 470, 0);
    const fleeing = boidNearOneCarcass(530, 470, -2);
    expect(fleeing.distance).toBeGreaterThan(ignoring.distance + 5);
  });

  it("a Boid doesn't react to a Carcass outside its Sight", () => {
    // Straight behind it, outside the default Sight cone.
    const ignoring = boidNearOneCarcass(460, 500, 0);
    const chasing = boidNearOneCarcass(460, 500, 2);
    expect(chasing).toEqual(ignoring);
  });

  it("a Boid doesn't react to a Carcass of its own Species, which it never Bites", () => {
    const ignoring = boidNearOneCarcass(530, 470, 0, DEAD);
    const chasing = boidNearOneCarcass(530, 470, 2, DEAD);
    expect(chasing).toEqual(ignoring);
  });
});
