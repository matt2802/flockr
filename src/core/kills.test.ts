import { describe, expect, it } from "vitest";
import {
  BITE_SIZE_FADE,
  CARCASS_ENERGY_PER_MASS,
  createWorld,
  EATING_TIME_FIXED_SHARE,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  SWALLOW_MASS_RATIO,
  type BoidPlacement,
  type Genome,
  type SpeciesDefinition,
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
    { name: "Killers", colour: "#ff7f7f", seed: { diet: "carnivore" } },
  ],
} as const;

/** The same two Species, both carnivores, so that the Prey can Bite first too. */
const BOTH_CARNIVORES = roomy.species.map((definition) => ({
  ...definition,
  seed: { diet: "carnivore" as const },
}));

// Chases any Boid and keeps all the Energy of the Carcasses it eats. Slow, so it stays touching its
// prey.
const HUNTER: Partial<Genome> = {
  smallerAttitude: 5,
  similarAttitude: 5,
  largerAttitude: 5,
  herding: 0,
  sprintRating: 0,
  diet: "carnivore",
  biteRating: ratingOf("biteRating", 2),
};
// Chases Carcasses, so it eats what it kills.
const EATS_KILLS: Partial<Genome> = { carcassAttitude: 1 };
// Ignores Carcasses, so it moves on from what it kills.
const MOVES_ON: Partial<Genome> = { carcassAttitude: 0 };
// Bites nothing back, and is one Bite from Death, so it dies on the first tick.
const DOOMED: Partial<Genome> = { biteRating: 0, sprintRating: 0 };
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
function after(
  boids: readonly BoidPlacement[],
  ticks = 1,
  species: readonly SpeciesDefinition[] = roomy.species,
): WorldSnapshot {
  const world = createWorld({ ...roomy, species, boids });
  world.advance(ticks);
  return world.snapshot();
}

/** The Energy all the Carcasses hold together. */
function inCarcasses(snapshot: WorldSnapshot): number {
  return snapshot.carcasses.reduce((total, carcass) => total + carcass.energy, 0);
}

describe("A kill leaves a Carcass", () => {
  it("a kill leaves a whole Carcass, worth all its Boid was, which its killer starts eating the next Tick", () => {
    // A big Boid, worth many Mouthfuls.
    const prey = placed(PREY, 500, 500, { ...DOOMED, size: 8 }, 30, LAST_HEALTH);
    const world = createWorld({
      ...roomy,
      boids: [prey, placed(KILLERS, 490, 500, { ...HUNTER, ...EATS_KILLS })],
    });
    const before = world.snapshot();
    const [victim, killerBefore] = before.boids;

    // The killing Tick. No Food is in the World, so the dead Boid's Energy and Gut are as they
    // were before Bites.
    world.advance(1);
    const killed = world.snapshot();
    expect(killed.boids.map((boid) => boid.speciesId)).toEqual([KILLERS]);
    expect(killed.carcasses).toHaveLength(1);
    const { mass } = massLawsOf(victim?.genome ?? PLAIN_HERBIVORE_SEED);
    expect(killed.carcasses[0]?.energy).toBeCloseTo(
      mass * CARCASS_ENERGY_PER_MASS + (victim?.energy ?? NaN) + (victim?.gut ?? NaN),
      9,
    );
    expect(killed.boids[0]?.gut).toBe(killerBefore?.gut);
    expect(killed.boids[0]?.eating).toBe(false);

    // The next Tick, it eats from the Carcass, as its kill.
    world.advance(1);
    const eating = world.snapshot();
    const killer = eating.boids[0];
    expect(killer?.eatingWhat).toEqual({ type: "carcass" });
    expect(killer?.gut).toBeGreaterThan(killed.boids[0]?.gut ?? NaN);
    const eaten = eating.tallies.foodWeb[KILLERS]?.meat.find((meat) => meat.speciesId === PREY);
    expect(eaten?.killKept).toBeGreaterThan(0);
    expect(eaten?.carcassKept).toBe(0);
  });

  it("a killer's Mouthful of its kill keeps the whole fixed part of Eating Time", () => {
    // A small Boid, worth one Mouthful and a half of its big killer, so the killer's second
    // Mouthful of it is cut short by what is left.
    const killerGenome = { ...HUNTER, ...EATS_KILLS, size: 8 };
    const killerLaws = massLawsOf({
      ...PLAIN_HERBIVORE_SEED,
      ...killerGenome,
      toughnessRating: 0,
    });
    // Meat for 1.5 of the killer's Mouthfuls: Mass grows with the square of size, and a Boid of
    // size 4 is of Mass 1. Heavier than it could swallow, and than a Bite fades to nothing on, so it
    // is killed.
    const preyMass = (1.5 * killerLaws.mouthful) / CARCASS_ENERGY_PER_MASS;
    expect(preyMass).toBeGreaterThan(SWALLOW_MASS_RATIO * killerLaws.mass);
    const preySize = 4 * Math.sqrt(preyMass);
    expect(preyMass).toBeGreaterThan(killerLaws.mass / BITE_SIZE_FADE.noneFrom);
    // So little Health that the killer's Bite, faded on a Boid so much smaller, still kills it.
    const prey = placed(PREY, 500, 500, { ...DOOMED, size: preySize }, 0.001, 0.001);
    const world = createWorld({ ...roomy, boids: [prey, placed(KILLERS, 494, 500, killerGenome)] });
    world.advance(1);
    expect(world.snapshot().tallies.kills).toBe(1);
    const killer = () => world.snapshot().boids[0];
    expect(world.snapshot().carcasses).toHaveLength(1);
    const { eatingTicks, mouthful } = massLawsOf(killer()?.genome ?? PLAIN_HERBIVORE_SEED);
    expect(world.snapshot().carcasses[0]?.energy).toBeGreaterThan(mouthful);
    expect(world.snapshot().carcasses[0]?.energy).toBeLessThan(2 * mouthful);

    // The whole Mouthful first, then the crumb left, once that has let it go.
    for (let ticks = 0; ticks < 2 * eatingTicks && world.snapshot().carcasses.length > 0; ticks++) {
      world.advance(1);
    }
    expect(killer()?.eatingWhat).toEqual({ type: "carcass" });
    expect(world.snapshot().carcasses).toHaveLength(0);
    let heldTicks = 0;
    while (killer()?.eating === true && heldTicks <= eatingTicks + 1) {
      heldTicks++;
      world.advance(1);
    }
    // Part of a tick left holds it for the whole tick.
    const fixedTicks =
      EATING_TIME_FIXED_SHARE *
      massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 }).eatingTicks;
    expect(heldTicks).toBeLessThanOrEqual(Math.ceil(eatingTicks));
    expect(heldTicks).toBeGreaterThan(fixedTicks);
  });

  it("a killer and a scavenger touching a kill's Carcass share it by their Mouthfuls, the killer's Mouthfuls counting as its kill", () => {
    // The scavenger, of a third Species, has twice the killer's Mass, so twice its Mouthful; it
    // Bites nothing. The dead Boid is worth more than either Mouthful, but less than both.
    const CARRION = 2;
    const { mouthful } = massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 });
    // Meat and 1 Energy left make two and a half of the killer's Mouthfuls: Mass grows with the
    // square of size, and a Boid of size 4 is of Mass 1.
    const preySize = 4 * Math.sqrt((2.5 * mouthful - 1) / CARCASS_ENERGY_PER_MASS);
    const prey = placed(PREY, 500, 500, { ...DOOMED, size: preySize }, 1, LAST_HEALTH);
    const scavenger: Partial<Genome> = {
      smallerAttitude: 0,
      similarAttitude: 0,
      largerAttitude: 0,
      herding: 0,
      sprintRating: 0,
      biteRating: 0,
      diet: "carnivore",
      carcassAttitude: 1,
      size: 4 * Math.SQRT2,
    };
    const run = (boids: readonly BoidPlacement[]) => {
      const world = createWorld({
        ...roomy,
        species: [
          ...roomy.species,
          { name: "Carrion", colour: "#ffd27f", seed: { diet: "carnivore" } },
        ],
        boids,
      });
      world.advance(1);
      const worth = inCarcasses(world.snapshot());
      world.advance(1);
      const { carcasses, tallies } = world.snapshot();
      const meatOf = (speciesId: number) =>
        tallies.foodWeb[speciesId]?.meat.find((meat) => meat.speciesId === PREY);
      return { worth, carcasses, killer: meatOf(KILLERS), carrion: meatOf(CARRION) };
    };
    const killer = placed(KILLERS, 496, 500, { ...HUNTER, ...EATS_KILLS, size: 4 });
    const carrion = placed(CARRION, 506, 500, scavenger);
    const shared = run([prey, killer, carrion]);

    expect(shared.worth).toBeGreaterThan(2 * mouthful);
    expect(shared.worth).toBeLessThan(3 * mouthful);
    // Eaten to nothing, all of it into their Guts, with nothing created or lost.
    expect(shared.carcasses).toHaveLength(0);
    expect(shared.killer?.carcassKept).toBe(0);
    expect(shared.carrion?.killKept).toBe(0);
    expect(shared.carrion?.kills).toBe(0);
    const killerKept = shared.killer?.killKept ?? NaN;
    const carrionKept = shared.carrion?.carcassKept ?? NaN;
    expect(killerKept + carrionKept).toBeCloseTo(shared.worth, 9);
    expect(carrionKept).toBeCloseTo(2 * killerKept, 9);

    // The order they are visited in never changes who gets what.
    const swapped = run([prey, carrion, killer]);
    expect(swapped.killer?.killKept).toBeCloseTo(killerKept, 9);
    expect(swapped.carrion?.carcassKept).toBeCloseTo(carrionKept, 9);
  });

  it("a killer's Mouthful of its kill's Carcass is in proportion to its Mass", () => {
    const prey = placed(PREY, 500, 500, { ...DOOMED, size: 8 }, undefined, LAST_HEALTH);
    const keptOfItsKill = (genome: Partial<Genome>, x: number) => {
      const world = createWorld({
        ...roomy,
        boids: [prey, placed(KILLERS, x, 500, { ...HUNTER, ...EATS_KILLS, ...genome })],
      });
      world.advance(2);
      return (
        world.snapshot().tallies.foodWeb[KILLERS]?.meat.find((meat) => meat.speciesId === PREY)
          ?.killKept ?? NaN
      );
    };
    // Mass 1 and Mass 2.
    const plain = keptOfItsKill({ size: 4 }, 490);
    const heavy = keptOfItsKill({ size: 4 * Math.SQRT2 }, 489);

    expect(plain).toBeGreaterThan(0);
    expect(heavy).toBeCloseTo(2 * plain, 9);
  });

  it("a killer that doesn't chase Carcasses moves on, leaving all its kill was worth in the Carcass", () => {
    // A Boid that kills the hunter Biting it, in self-defence.
    const hunter = placed(PREY, 494, 500, { ...HUNTER, biteRating: 0 }, undefined, LAST_HEALTH);
    const defender = (genome: Partial<Genome>) =>
      placed(KILLERS, 500, 500, {
        biteRating: ratingOf("biteRating", 2),
        diet: "carnivore",
        sprintRating: 0,
        ...genome,
      });
    const ticks = 5;
    const fleeing = after([hunter, defender({ carcassAttitude: -1 })], ticks, BOTH_CARNIVORES);
    const ignoring = after([hunter, defender(MOVES_ON)], ticks, BOTH_CARNIVORES);
    const chasing = after([hunter, defender(EATS_KILLS)], ticks, BOTH_CARNIVORES);
    // A herbivore can eat no Carcass, so it moves on whatever its Genome asks for.
    const [hunters, grazers] = [BOTH_CARNIVORES[PREY], { name: "Grazers", colour: "#ff7f7f" }];
    const herbivore = after(
      [hunter, defender({ ...EATS_KILLS, diet: "herbivore" })],
      ticks,
      hunters ? [hunters, grazers] : [],
    );

    for (const snapshot of [fleeing, ignoring, herbivore]) {
      expect(snapshot.boids.map((boid) => boid.speciesId)).toEqual([KILLERS]);
      expect(snapshot.boids[0]?.eating).toBe(false);
      expect(snapshot.boids[0]?.gut).toBe(0);
      expect(snapshot.carcasses).toHaveLength(1);
    }
    expect(inCarcasses(fleeing)).toBe(inCarcasses(ignoring));
    expect(inCarcasses(herbivore)).toBe(inCarcasses(ignoring));
    // One that chases Carcasses eats from it.
    expect(chasing.boids[0]?.eating).toBe(true);
    expect(inCarcasses(chasing)).toBeLessThan(inCarcasses(ignoring));
  });

  it("two Boids that kill each other each leave all they were worth", () => {
    const fighter = (speciesId: number, x: number, attitude: Partial<Genome>) =>
      placed(speciesId, x, 500, { ...HUNTER, ...attitude }, undefined, LAST_HEALTH);
    const carcassesOf = (attitude: Partial<Genome>) =>
      after([fighter(PREY, 500, attitude), fighter(KILLERS, 494, attitude)], 1, BOTH_CARNIVORES);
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
