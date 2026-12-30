import {
  CARNIVORE_DIET_THRESHOLD,
  createWorld,
  DEFAULT_WORLD,
  landscapeNamed,
  massLawsOf,
  physiqueOf,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  SIGHT_CONE_BOUNDS,
  type Genome,
  type MeatTally,
  type RatingName,
  type Landscape,
  type SpeciesSnapshot,
  type WorldSnapshot,
} from "../src/core";

// Helpers the core's tests share. Each is built only on the core's seam, its public entry point,
// so the tests that use them still test through it.

/** The Landscape called `name`, failing the test that asks if there is none. */
export function landscape(name: string): Landscape {
  const found = landscapeNamed(name);
  if (!found) throw new Error(`${name} is missing from the Landscapes`);
  return found;
}

/** The default World's Species. */
export const species = DEFAULT_WORLD.species ?? [];

/** A Species is a herbivore or a carnivore by its Seed's Diet, never by its name or id. */
export function isCarnivore(entry: SpeciesSnapshot): boolean {
  return entry.seed.diet > CARNIVORE_DIET_THRESHOLD;
}

/** The default World's Species, each starting with `count(carnivore)` Boids. */
export function speciesStartingWith(count: (carnivore: boolean) => number) {
  return species.map((definition) => ({
    ...definition,
    boidCount: count((definition.seed?.diet ?? 0) > CARNIVORE_DIET_THRESHOLD),
  }));
}

/**
 * Energy a Species kept from Boids it killed: from the Carcasses of its kills, whether Bitten to
 * Death or drunk dry, and from the Boids it swallowed. Not what it drank from Boids still living.
 */
export function keptFromKills(meat: MeatTally): number {
  return meat.killKept + meat.swallowKept;
}

/**
 * The kill test, for one Random Seed. The default World's carnivore Seed, alone among 40 Spawned
 * herbivores with no Food, starts at 0.99 × its Reproduction Energy. It is true at the first tick,
 * within 1,500, at which both hold: its Energy rose; and its Species' Food Web shows
 * `keptFromKills` > 0. A drink from a Boid it never kills doesn't count, so the carnivore Seed's
 * Feeding style, between drinking and killing, can't pass it without a kill.
 */
export function carnivoreGainsFromAKill(randomSeed: number): boolean {
  // In a World with no Food, a carnivore with any herbivore Diet left can't gain Energy any other
  // way than from the Boids it kills. It starts with Energy enough to hunt for the whole time, but
  // not to reproduce. It is placed with its Seed's exact Genome: Spawned with a jittered one, a
  // lighter Boid needs less Energy to reproduce, and could reproduce on its first tick, halving its
  // Energy.
  const carnivoreId = species.findIndex(
    (definition) => (definition.seed?.diet ?? 0) > CARNIVORE_DIET_THRESHOLD,
  );
  const carnivoreSeed = { ...PLAIN_HERBIVORE_SEED, ...species[carnivoreId]?.seed };
  const { reproductionEnergy } = massLawsOf(carnivoreSeed);
  const world = createWorld({
    randomSeed,
    width: 800,
    height: 600,
    species: speciesStartingWith(() => 0),
    boids: [
      {
        x: 400,
        y: 300,
        headingRadians: 0,
        speciesId: carnivoreId,
        genome: carnivoreSeed,
        energy: 0.99 * reproductionEnergy,
      },
    ],
  });
  const herbivoreId = world.snapshot().species.findIndex((entry) => !isCarnivore(entry));
  world.submit({
    type: "spawn",
    tick: 0,
    speciesId: herbivoreId,
    x: 400,
    y: 300,
    count: 40,
    radius: 150,
  });

  let previous = Infinity;
  for (let tick = 0; tick < 1_500; tick++) {
    world.advance(1);
    const { boids, tallies } = world.snapshot();
    const energy = boids
      .filter((boid) => boid.speciesId === carnivoreId)
      .reduce((total, boid) => total + boid.energy, 0);
    const kept = (tallies.foodWeb[carnivoreId]?.meat ?? []).reduce(
      (total, meat) => total + keptFromKills(meat),
      0,
    );
    if (energy > previous && kept > 0) return true;
    previous = energy;
  }
  return false;
}

/** How many Species have a living Boid. */
export function livingSpecies({ species }: WorldSnapshot): number {
  return species.filter((entry) => entry.population > 0).length;
}

/**
 * `run`, remembered for each Random Seed, so that a test of each Random Seed and a test across
 * them all run each slow World only once. Each per-seed test then stays within the timeout, and
 * the test across them all only reads what those tests ran.
 */
export function oncePerRandomSeed<T>(run: (randomSeed: number) => T): (randomSeed: number) => T {
  const results = new Map<number, T>();
  return (randomSeed) => {
    if (!results.has(randomSeed)) results.set(randomSeed, run(randomSeed));
    return results.get(randomSeed) as T;
  };
}

/**
 * The Sight Rating and Sight shape that give Sight reaching `range` World units across a cone
 * `coneWidthRadians` wide, as near as their bounds allow: Sight Rating sets the area it covers,
 * range² × cone width / 2, and Sight shape the cone.
 */
export function sightOf(
  range: number,
  coneWidthRadians: number,
): Pick<Genome, "sightRating" | "sightShape"> {
  const { min, max } = SIGHT_CONE_BOUNDS;
  return {
    sightRating: ratingOf("sightRating", (range * range * coneWidthRadians) / 2),
    sightShape: (coneWidthRadians - min) / (max - min),
  };
}

/**
 * The value of Rating `name` that gives a Boid with `genome`'s other Ratings (the plain herbivore's
 * where it leaves them out) a Power of `power`, found by halving the Rating's range so that it holds
 * whatever the price curve. Throws, failing the test, when no Rating in its bounds reaches it.
 */
export function ratingForPower(genome: Partial<Genome>, name: RatingName, power: number): number {
  const powerAt = (rating: number) =>
    physiqueOf({ ...PLAIN_HERBIVORE_SEED, ...genome, [name]: rating }).power;
  let [low, high] = [0, 20];
  if (power < powerAt(low) || power > powerAt(high)) {
    throw new Error(`no ${name} gives a Power of ${power}`);
  }
  for (let halving = 0; halving < 60; halving++) {
    const middle = (low + high) / 2;
    if (powerAt(middle) < power) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/**
 * How far a lone Boid grown from `genome` turns in `ticks` ticks while fleeing hard from a Player
 * just ahead of it, so that it wants to turn right round and turns as sharply as it can: its
 * heading with the Player there minus its heading without one. It draws the same wander either
 * way, so the difference is the steering alone. The Player never makes a Boid sprint, so it turns
 * at its Cruise speed.
 */
export function hardestTurn(genome: Partial<Genome>, ticks = 1): number {
  const heading = (withPlayer: boolean) => {
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 400,
      boids: [{ x: 200, y: 200, headingRadians: 0, genome: { ...genome, playerAttitude: -5 } }],
    });
    if (withPlayer) world.submit({ type: "movePlayer", tick: 0, x: 220, y: 199 });
    world.advance(ticks);
    return world.snapshot().boids[0]?.headingRadians ?? NaN;
  };
  return Math.abs(heading(true) - heading(false));
}
