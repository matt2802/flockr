import { describe, expect, it } from "vitest";
import { createWorld, type BoidPlacement, type Genome, type InitialConditions } from ".";

const EAST = 0;
const PREY = 0;
const BITER = 1;

// A roomy walled World with two Species, so a Boid of one can Bite a Boid of the other.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  species: [
    { name: "Prey", colour: "#7fd4ff" },
    { name: "Biters", colour: "#ff7f7f" },
  ],
} as const;

// Chases any Boid retreating from it, as prey fleeing ahead of it does: the approach Cue reads −1.
const HUNTER: Partial<Genome> = { approachAttitude: -5 };
// Slow, so a biter just behind its prey stays touching it for the whole run.
const SLOW: Partial<Genome> = { speed: 0.2 };
// Bites nothing back, so the prey's Energy changes only through what is done to it.
const HARMLESS: Partial<Genome> = { bite: 0 };

function placed(
  speciesId: number,
  x: number,
  y: number,
  genome: Partial<Genome>,
  energy?: number,
): BoidPlacement {
  return {
    x,
    y,
    headingRadians: EAST,
    speciesId,
    genome: { ...SLOW, ...genome },
    ...(energy !== undefined && { energy }),
  };
}

/**
 * Each Boid's Energy after `ticks` ticks, in placement order, counting what is still in its Gut:
 * what a biter keeps goes into its Gut first, and Digestion turns it into Energy only over time.
 */
function energiesAfter(conditions: InitialConditions, ticks: number): number[] {
  const world = createWorld(conditions);
  world.advance(ticks);
  return world.snapshot().boids.map((boid) => boid.energy + boid.gut);
}

/**
 * Energy each Boid gained from Bites over `ticks` ticks, in placement order (negative for Energy
 * drained from it), counting what is still in its Gut: against a run with the same Boids spread
 * far apart, which spends the same on living and moving because that charge never depends on where
 * a Boid goes.
 */
function energyFromBites(boids: readonly BoidPlacement[], ticks = 20): number[] {
  const together = energiesAfter({ ...roomy, boids }, ticks);
  const apart = energiesAfter(
    { ...roomy, boids: boids.map((boid, i) => ({ ...boid, x: 100 + 200 * i, y: 100 })) },
    ticks,
  );
  return together.map((energy, i) => energy - (apart[i] ?? NaN));
}

describe("Bites", () => {
  it("a Boid that chases a Boid it touches Bites it, a carnivore keeping all the Energy drained and a generalist less than half", () => {
    const carnivore = energyFromBites([
      placed(PREY, 500, 500, HARMLESS),
      placed(BITER, 494, 500, { ...HUNTER, diet: 1, bite: 1 }),
    ]);
    const generalist = energyFromBites([
      placed(PREY, 500, 500, HARMLESS),
      placed(BITER, 494, 500, { ...HUNTER, diet: 0.5, bite: 1 }),
    ]);

    const [preyGain, carnivoreGain] = carnivore;
    // One Bite a tick for 20 ticks, at a Bite of 1 Energy per tick.
    expect(preyGain).toBeCloseTo(-20, 9);
    expect(carnivoreGain).toBeCloseTo(20, 9);
    expect(generalist[0]).toBeCloseTo(-20, 9);
    expect(generalist[1]).toBeGreaterThan(0);
    expect(generalist[1]).toBeLessThan(10);
  });

  it("two Boids Biting one target drain it faster than one, and each keeps what it drains", () => {
    // Biters that don't push each other apart, so both stay on the prey.
    const biter = { ...HUNTER, diet: 1, bite: 1, separationWeight: 0 };
    const [preyAgainstOne] = energyFromBites([
      placed(PREY, 500, 500, HARMLESS),
      placed(BITER, 494, 500, biter),
    ]);
    const [preyAgainstTwo, first, second] = energyFromBites([
      placed(PREY, 500, 500, HARMLESS),
      placed(BITER, 494, 500, biter),
      placed(BITER, 496, 504, biter),
    ]);

    expect(preyAgainstOne).toBeCloseTo(-20, 9);
    expect(preyAgainstTwo).toBeCloseTo(-40, 9);
    expect(first).toBeCloseTo(20, 9);
    expect(second).toBeCloseTo(20, 9);
  });

  it("two Boids Biting a tough target drain it faster than one", () => {
    const biter = { ...HUNTER, diet: 1, bite: 2, separationWeight: 0 };
    const tough = { ...HARMLESS, toughness: 1 };
    const [preyAgainstOne] = energyFromBites([
      placed(PREY, 500, 500, tough),
      placed(BITER, 494, 500, biter),
    ]);
    const [preyAgainstTwo] = energyFromBites([
      placed(PREY, 500, 500, tough),
      placed(BITER, 494, 500, biter),
      placed(BITER, 496, 504, biter),
    ]);

    // One Bites 2 a tick, 1 past the Toughness; two Bite 4, 3 past it.
    expect(preyAgainstOne).toBeCloseTo(-20, 9);
    expect(preyAgainstTwo).toBeCloseTo(-60, 9);
  });

  it("higher Toughness reduces the drain of Bites on a Boid", () => {
    const biter = placed(BITER, 494, 500, { ...HUNTER, diet: 1, bite: 3 });
    const [soft] = energyFromBites([placed(PREY, 500, 500, HARMLESS), biter]);
    const [tough, biterOnTough] = energyFromBites([
      placed(PREY, 500, 500, { ...HARMLESS, toughness: 1 }),
      biter,
    ]);
    const [tougher] = energyFromBites([
      placed(PREY, 500, 500, { ...HARMLESS, toughness: 2.5 }),
      biter,
    ]);

    // Toughness comes off the Bite: 3 a tick, then 2, then 0.5, for 20 ticks.
    expect(soft).toBeCloseTo(-60, 9);
    expect(tough).toBeCloseTo(-40, 9);
    expect(biterOnTough).toBeCloseTo(40, 9);
    expect(tougher).toBeCloseTo(-10, 9);
  });

  it("a solo heavy hitter: one Bite stronger than the target's Toughness drains it on its own", () => {
    const [prey, biter] = energyFromBites([
      placed(PREY, 500, 500, { ...HARMLESS, toughness: 4 }),
      placed(BITER, 494, 500, { ...HUNTER, diet: 1, bite: 5 }),
    ]);

    expect(prey).toBeCloseTo(-20, 9);
    expect(biter).toBeCloseTo(20, 9);
  });

  it("pack hunters: Bites that each fall short of the target's Toughness drain it together", () => {
    const hunter = { ...HUNTER, diet: 1, bite: 1.5, separationWeight: 0 };
    const tough = { ...HARMLESS, toughness: 2 };
    const [preyAgainstOne] = energyFromBites([
      placed(PREY, 500, 500, tough),
      placed(BITER, 494, 500, hunter),
    ]);
    const [preyAgainstPack, first, second] = energyFromBites([
      placed(PREY, 500, 500, tough),
      placed(BITER, 494, 500, hunter),
      placed(BITER, 496, 504, hunter),
    ]);

    expect(preyAgainstOne).toBeCloseTo(0, 9);
    // Together they Bite 3 a tick, 1 past the Toughness, and each drains half of that.
    expect(preyAgainstPack).toBeCloseTo(-20, 9);
    expect(first).toBeCloseTo(10, 9);
    expect(second).toBeCloseTo(10, 9);
  });

  it("each Boid Biting one target drains a share of it in proportion to its Bite", () => {
    const hunter = { ...HUNTER, diet: 1, separationWeight: 0 };
    const [prey, weak, strong] = energyFromBites([
      placed(PREY, 500, 500, { ...HARMLESS, toughness: 2 }),
      placed(BITER, 494, 500, { ...hunter, bite: 1 }),
      placed(BITER, 496, 504, { ...hunter, bite: 3 }),
    ]);

    // Together they Bite 4 a tick, 2 past the Toughness: a quarter to one, three quarters to the other.
    expect(prey).toBeCloseTo(-40, 9);
    expect(weak).toBeCloseTo(10, 9);
    expect(strong).toBeCloseTo(30, 9);
  });

  it("an armoured grazer: a lone Bite no stronger than the target's Toughness drains nothing", () => {
    const [even, biterOnEven] = energyFromBites([
      placed(PREY, 500, 500, { ...HARMLESS, toughness: 2 }),
      placed(BITER, 494, 500, { ...HUNTER, diet: 1, bite: 2 }),
    ]);
    const [armoured, biterOnArmoured] = energyFromBites([
      placed(PREY, 500, 500, { ...HARMLESS, toughness: 3 }),
      placed(BITER, 494, 500, { ...HUNTER, diet: 1, bite: 1 }),
    ]);

    expect(even).toBeCloseTo(0, 9);
    expect(biterOnEven).toBeCloseTo(0, 9);
    expect(armoured).toBeCloseTo(0, 9);
    expect(biterOnArmoured).toBeCloseTo(0, 9);
  });

  it("a Bitten Boid Bites its biter back, even when it doesn't chase it", () => {
    // The prey ignores its biter, which it can't even see behind it, and is a herbivore.
    const [prey, biter] = energyFromBites([
      placed(PREY, 500, 500, { bite: 2, diet: 0 }),
      placed(BITER, 494, 500, { ...HUNTER, diet: 1, bite: 1 }),
    ]);

    expect(prey).toBeCloseTo(-20, 9);
    // It keeps 20 from its own Bites and loses 40 to the prey's.
    expect(biter).toBeCloseTo(-20, 9);
  });

  it("Boids never Bite their own Species", () => {
    const [target, biter] = energyFromBites([
      placed(PREY, 500, 500, {}),
      placed(PREY, 494, 500, { ...HUNTER, diet: 1, bite: 5 }),
    ]);

    expect(target).toBe(0);
    expect(biter).toBe(0);
  });

  it("Boids Bite only what they touch", () => {
    // Close behind its prey and chasing it, but a gap away from touching it.
    const [prey, biter] = energyFromBites([
      placed(PREY, 500, 500, HARMLESS),
      placed(BITER, 490, 500, { ...HUNTER, diet: 1, bite: 1 }),
    ]);

    expect(prey).toBe(0);
    expect(biter).toBe(0);
  });

  it("Boids touching across a wrapping edge Bite", () => {
    const [prey, biter] = energyFromBites([
      placed(PREY, 2, 500, HARMLESS),
      placed(BITER, 996, 500, { ...HUNTER, diet: 1, bite: 1 }),
    ]);
    expect(prey).toBe(0);

    const wrapping = { ...roomy, wraparound: true };
    const boids = [
      placed(PREY, 2, 500, HARMLESS),
      placed(BITER, 996, 500, { ...HUNTER, diet: 1, bite: 1 }),
    ];
    const [preyWrapped, biterWrapped] = energiesAfter({ ...wrapping, boids }, 20);
    const [preyApart, biterApart] = energiesAfter(
      { ...wrapping, boids: boids.map((boid, i) => ({ ...boid, x: 100 + 200 * i })) },
      20,
    );
    expect(biter).toBe(0);
    expect((preyWrapped ?? NaN) - (preyApart ?? NaN)).toBeCloseTo(-20, 9);
    expect((biterWrapped ?? NaN) - (biterApart ?? NaN)).toBeCloseTo(20, 9);
  });
});

describe("Death by Bites", () => {
  it("a Boid drained to zero Energy by Bites dies", () => {
    const world = createWorld({
      ...roomy,
      boids: [
        placed(PREY, 500, 500, HARMLESS, 5),
        placed(BITER, 494, 500, { ...HUNTER, diet: 1, bite: 1 }),
      ],
    });
    world.advance(4);
    expect(world.snapshot().species[PREY]?.population).toBe(1);

    world.advance(2);
    const { boids, species } = world.snapshot();
    expect(boids.map((boid) => boid.speciesId)).toEqual([BITER]);
    expect(species[PREY]?.extinct).toBe(true);
  });

  it("Bites never drain more Energy than their target has, and share out what it has", () => {
    const biter = { ...HUNTER, diet: 1, bite: 1, separationWeight: 0 };
    const boids = [
      placed(PREY, 500, 500, HARMLESS, 2.5),
      placed(BITER, 494, 500, biter),
      placed(BITER, 496, 504, biter),
    ];
    // The prey dies, so only the biters are left to compare, in order.
    const [first, second] = energiesAfter({ ...roomy, boids }, 5);
    const [, firstApart, secondApart] = energiesAfter(
      { ...roomy, boids: boids.map((boid, i) => ({ ...boid, x: 100 + 200 * i, y: 100 })) },
      5,
    );
    const firstGain = (first ?? NaN) - (firstApart ?? NaN);
    const secondGain = (second ?? NaN) - (secondApart ?? NaN);

    // The prey dies on the second tick, its 2.5 Energy less one tick of living spent on Bites.
    expect(firstGain).toBeCloseTo(secondGain, 9);
    expect(firstGain + secondGain).toBeLessThan(2.5);
    expect(firstGain + secondGain).toBeGreaterThan(2.4);
  });
});
