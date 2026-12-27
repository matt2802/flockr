import { describe, expect, it } from "vitest";
import {
  createWorld,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  type BoidPlacement,
  type Genome,
  type WorldSnapshot,
} from ".";

const EAST = 0;
const PREY = 0;
const KILLERS = 1;

// A roomy walled World with two Species, so a Boid of one can kill a Boid of the other.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  environment: { mutationRate: 0 },
  species: [
    { name: "Prey", colour: "#7fd4ff" },
    { name: "Killers", colour: "#ff7f7f" },
  ],
} as const;

// Chases any Boid and keeps all the Energy of
// the Boids it eats. Slow, so it stays touching its prey.
const HUNTER: Partial<Genome> = {
  smallerAttitude: 5,
  similarAttitude: 5,
  largerAttitude: 5,
  separationWeight: 0,
  speedRating: 0,
  diet: 1,
  biteRating: ratingOf("biteRating", 2),
};
// Chases Carcasses, so it eats what it kills.
const EATS_KILLS: Partial<Genome> = { carcassAttitude: 1 };
// Ignores Carcasses, so it moves on from what it kills.
const MOVES_ON: Partial<Genome> = { carcassAttitude: 0 };
// Bites nothing back, and is one Bite from Death, so it dies on the first tick.
const DOOMED: Partial<Genome> = { biteRating: 0, speedRating: 0 };
const LAST_HEALTH = 0.5;

function placed(
  speciesId: number,
  x: number,
  y: number,
  genome: Partial<Genome>,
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

/** A World of `boids` after `ticks` ticks. */
function after(boids: readonly BoidPlacement[], ticks = 1): WorldSnapshot {
  const world = createWorld({ ...roomy, boids });
  world.advance(ticks);
  return world.snapshot();
}

/** The Energy all the Carcasses hold together. */
function inCarcasses(snapshot: WorldSnapshot): number {
  return snapshot.carcasses.reduce((total, carcass) => total + carcass.energy, 0);
}

/**
 * A kill on the first tick by killers of `killers` Traits, placed just behind the prey at the
 * points given: what the Carcass holds, and what each killer gained, counting its Gut, against
 * the same kill by killers that ignore Carcasses and take nothing.
 */
function killBy(
  prey: BoidPlacement,
  killers: readonly { readonly genome: Partial<Genome>; readonly x: number; readonly y: number }[],
) {
  const run = (attitude: Partial<Genome>) =>
    after([
      prey,
      ...killers.map(({ genome, x, y }) => placed(KILLERS, x, y, { ...genome, ...attitude })),
    ]);
  const eating = run(EATS_KILLS);
  const movingOn = run(MOVES_ON);
  return {
    eating,
    movingOn,
    /** What the dead Boid was worth: all of it is left in the Carcass when no killer eats. */
    worth: inCarcasses(movingOn),
    gains: eating.boids.map(
      (boid, k) =>
        boid.energy +
        boid.gut -
        (movingOn.boids[k]?.energy ?? NaN) -
        (movingOn.boids[k]?.gut ?? NaN),
    ),
  };
}

describe("Kill, then eat", () => {
  it("a killer that chases Carcasses takes a Mouthful of its kill at once, gaining Energy through its Gut, and is held by its Eating Time", () => {
    // A big Boid, worth more than one Mouthful.
    const prey = placed(PREY, 500, 500, { ...DOOMED, size: 8 }, undefined, LAST_HEALTH);
    const { eating, movingOn, gains } = killBy(prey, [{ genome: HUNTER, x: 490, y: 500 }]);

    expect(eating.boids.map((boid) => boid.speciesId)).toEqual([KILLERS]);
    const [killer] = eating.boids;
    const [movedOn] = movingOn.boids;
    expect(gains[0]).toBeGreaterThan(0);
    // Digestion has already turned some of it into Energy on the tick of the kill.
    expect((killer?.energy ?? NaN) - (movedOn?.energy ?? NaN)).toBeGreaterThan(0);
    expect(killer?.eating).toBe(true);
    expect(movedOn?.eating).toBe(false);
    // The rest of the dead Boid is left as the Carcass.
    expect(inCarcasses(eating)).toBeGreaterThan(0);

    // Held still beside its kill on the next tick, while the one that moved on keeps going.
    const world = createWorld({
      ...roomy,
      boids: [prey, placed(KILLERS, 490, 500, { ...HUNTER, ...EATS_KILLS })],
    });
    world.advance(1);
    const heldAt = world.snapshot().boids[0]?.x;
    world.advance(1);
    expect(world.snapshot().boids[0]?.x).toBe(heldAt);
  });

  it("a killer eating its kill reports a Carcass, and one that moves on reports nothing", () => {
    const prey = placed(PREY, 500, 500, { ...DOOMED, size: 8 }, undefined, LAST_HEALTH);
    const { eating, movingOn } = killBy(prey, [{ genome: HUNTER, x: 490, y: 500 }]);

    expect(eating.boids[0]?.eatingWhat).toEqual({ type: "carcass" });
    expect(movingOn.boids[0]?.eatingWhat).toBeNull();
  });

  it("a killer's Mouthful of its kill is in proportion to its Mass", () => {
    const prey = placed(PREY, 500, 500, { ...DOOMED, size: 8 }, undefined, LAST_HEALTH);
    // Mass 1 and Mass 2.
    const [plain] = killBy(prey, [{ genome: { ...HUNTER, size: 4 }, x: 490, y: 500 }]).gains;
    const [heavy] = killBy(prey, [
      { genome: { ...HUNTER, size: 4 * Math.SQRT2 }, x: 489, y: 500 },
    ]).gains;

    expect(plain).toBeGreaterThan(0);
    expect(heavy).toBeCloseTo(2 * (plain ?? NaN), 9);
  });

  it("a killer that doesn't chase Carcasses moves on, leaving its share in the Carcass", () => {
    // A herbivore that kills the hunter Biting it, in self-defence.
    const hunter = placed(PREY, 494, 500, { ...HUNTER, biteRating: 0 }, undefined, LAST_HEALTH);
    const grazer = (attitude: Partial<Genome>) =>
      placed(KILLERS, 500, 500, {
        biteRating: ratingOf("biteRating", 2),
        diet: 0,
        speedRating: 0,
        ...attitude,
      });
    const fleeing = after([hunter, grazer({ carcassAttitude: -1 })]);
    const ignoring = after([hunter, grazer(MOVES_ON)]);

    for (const snapshot of [fleeing, ignoring]) {
      expect(snapshot.boids.map((boid) => boid.speciesId)).toEqual([KILLERS]);
      expect(snapshot.boids[0]?.eating).toBe(false);
      expect(snapshot.boids[0]?.gut).toBe(0);
      expect(snapshot.carcasses).toHaveLength(1);
    }
    expect(inCarcasses(fleeing)).toBe(inCarcasses(ignoring));
  });

  it("two killers share a dead Boid too small for both their Mouthfuls in proportion to their Bites, leaving nothing", () => {
    // A tiny Boid, worth less than one Mouthful of either big killer.
    const prey = placed(PREY, 500, 500, { ...DOOMED, size: 1 }, 0.001, LAST_HEALTH);
    const weak = { ...HUNTER, size: 8, biteRating: ratingOf("biteRating", 1) };
    const strong = { ...HUNTER, size: 8, biteRating: ratingOf("biteRating", 3) };
    const { eating, worth, gains } = killBy(prey, [
      { genome: weak, x: 494, y: 500 },
      { genome: strong, x: 494, y: 505 },
    ]);
    const [weakGain, strongGain] = gains;

    expect(eating.carcasses).toHaveLength(0);
    expect((weakGain ?? NaN) + (strongGain ?? NaN)).toBeCloseTo(worth, 9);
    expect(strongGain).toBeCloseTo(3 * (weakGain ?? NaN), 9);

    // The order the killers are visited in never changes who gets what.
    const swapped = killBy(prey, [
      { genome: strong, x: 494, y: 505 },
      { genome: weak, x: 494, y: 500 },
    ]).gains;
    expect(swapped[0]).toBeCloseTo(strongGain ?? NaN, 9);
    expect(swapped[1]).toBeCloseTo(weakGain ?? NaN, 9);
  });

  it("what the killers don't take becomes the Carcass, and nothing is created or lost", () => {
    const prey = placed(PREY, 500, 500, { ...DOOMED, size: 8 }, 80, LAST_HEALTH);
    const { eating, worth, gains } = killBy(prey, [
      { genome: HUNTER, x: 490, y: 500 },
      { genome: HUNTER, x: 490, y: 505 },
    ]);
    const taken = (gains[0] ?? NaN) + (gains[1] ?? NaN);

    expect(gains[0]).toBeGreaterThan(0);
    expect(gains[1]).toBeGreaterThan(0);
    expect(eating.carcasses).toHaveLength(1);
    expect(taken + inCarcasses(eating)).toBeCloseTo(worth, 9);
  });

  it("a killer whose Gut has no room for a whole Mouthful takes nothing, leaving its share in the Carcass", () => {
    // Prey Spawn small, slow and harmless; one Bite of a killer kills one. Killers chase what is
    // smaller than themselves.
    const CARRION = 2;
    const killer: Partial<Genome> = {
      ...HUNTER,
      smallerAttitude: 4,
      similarAttitude: 0,
      largerAttitude: 0,
      biteRating: ratingOf("biteRating", 3),
    };
    const world = (attitude: Partial<Genome>, boids: readonly BoidPlacement[]) =>
      createWorld({
        ...roomy,
        species: [
          {
            name: "Prey",
            colour: "#7fd4ff",
            seed: { size: 1, toughnessRating: 0, biteRating: 0, speedRating: 0 },
          },
          {
            name: "Killers",
            colour: "#ff7f7f",
            seed: { ...killer, toughnessRating: 0, ...attitude },
          },
          { name: "Carrion", colour: "#ffd27f" },
        ],
        boids,
      });
    const preyCarcass = (snapshot: WorldSnapshot) =>
      snapshot.carcasses.find((carcass) => carcass.speciesId === PREY);

    // A killer that moves on leaves all the Prey Boid was worth in its Carcass.
    const movingOn = world(MOVES_ON, [placed(KILLERS, 490, 500, {})]);
    movingOn.submit({ type: "spawn", tick: 0, speciesId: PREY, x: 486, y: 500 });
    movingOn.advance(1);
    const worth = preyCarcass(movingOn.snapshot())?.energy ?? NaN;
    expect(worth).toBeGreaterThan(0);

    // A killer that eats a big Carcass until its Gut has no room for a whole Mouthful.
    const sated = world(EATS_KILLS, [
      placed(CARRION, 500, 500, { size: 8 }, 0.001),
      placed(KILLERS, 490, 500, {}),
    ]);
    const { gutCapacity, mouthful } = massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 });
    const killerNow = () => sated.snapshot().boids.find((boid) => boid.speciesId === KILLERS);
    const isSated = () => {
      const boid = killerNow();
      return boid !== undefined && !boid.eating && gutCapacity - boid.gut < mouthful;
    };
    for (let tick = 0; tick < 200 && !isSated(); tick++) sated.advance(1);
    expect(isSated()).toBe(true);
    const before = killerNow();
    sated.submit({
      type: "spawn",
      tick: sated.snapshot().tick,
      speciesId: PREY,
      x: (before?.x ?? NaN) - 4,
      y: before?.y ?? NaN,
    });
    sated.advance(1);

    const after = sated.snapshot();
    expect(after.tallies.kills).toBe(1);
    expect(killerNow()?.eating).toBe(false);
    // Its Gut only emptied by Digestion.
    expect(killerNow()?.gut).toBeLessThan(before?.gut ?? NaN);
    expect(preyCarcass(after)?.energy).toBeCloseTo(worth, 9);
  });

  it("two Boids that kill each other take nothing, and each leaves all it was worth", () => {
    const fighter = (speciesId: number, x: number, attitude: Partial<Genome>) =>
      placed(speciesId, x, 500, { ...HUNTER, ...attitude }, undefined, LAST_HEALTH);
    const carcassesOf = (attitude: Partial<Genome>) =>
      after([fighter(PREY, 500, attitude), fighter(KILLERS, 494, attitude)]);
    const eaters = carcassesOf(EATS_KILLS);
    const ignorers = carcassesOf(MOVES_ON);

    expect(eaters.boids).toHaveLength(0);
    expect(eaters.carcasses).toHaveLength(2);
    expect(inCarcasses(eaters)).toBe(inCarcasses(ignorers));
  });
});

describe("What a dead Boid is worth", () => {
  /** The Carcass a Boid of `genome` with `energy` leaves when a killer that moves on kills it. */
  function worthOf(genome: Partial<Genome>, energy: number): number {
    return inCarcasses(
      after([
        placed(PREY, 500, 500, { ...DOOMED, ...genome }, energy, LAST_HEALTH),
        placed(KILLERS, 494, 500, { ...HUNTER, ...MOVES_ON }),
      ]),
    );
  }

  it("a bigger Boid leaves a Carcass worth more, in proportion to its Mass", () => {
    // Mass 1 and Mass 4, with no Energy to speak of.
    const plain = worthOf({ size: 4 }, 0.001);
    const big = worthOf({ size: 8 }, 0.001);
    expect(plain).toBeGreaterThan(0);
    expect(big - 0.001).toBeCloseTo(4 * (plain - 0.001), 9);
    // Toughness adds Mass, and so meat.
    expect(
      worthOf({ size: 4, toughnessRating: ratingOf("toughnessRating", 2) }, 0.001),
    ).toBeGreaterThan(plain);
  });

  it("a better-fed Boid leaves a Carcass worth more, by all the Energy it had left", () => {
    const lean = worthOf({}, 10);
    const fed = worthOf({}, 150);
    expect(fed - lean).toBeCloseTo(140, 9);
  });
});
