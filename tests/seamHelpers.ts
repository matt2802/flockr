import {
  createWorld,
  DEFAULT_WORLD,
  landscapeNamed,
  massLawsOf,
  physiqueOf,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  SIGHT_CONE_RADIANS,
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

/**
 * So little Energy and Health that a Boid placed with them starves on its first Tick, whatever its
 * Traits cost. Both are above 0: a Boid placed with no Health dies of its wounds instead.
 */
export const LAST_GASP = { energy: 0.001, health: 1e-12 } as const;

/** The default World's Species. */
export const species = DEFAULT_WORLD.species ?? [];

/** A Species is a herbivore or a carnivore by its Seed's Diet, never by its name or id. */
export function isCarnivore(entry: SpeciesSnapshot): boolean {
  return entry.seed.diet === "carnivore";
}

/** The default World's Species, each starting with `count(carnivore)` Boids. */
export function speciesStartingWith(count: (carnivore: boolean) => number) {
  return species.map((definition) => ({
    ...definition,
    boidCount: count(definition.seed?.diet === "carnivore"),
  }));
}

/**
 * Energy a Species kept from Boids it killed: from the Carcasses of its kills, and from the Boids it
 * swallowed.
 */
export function keptFromKills(meat: MeatTally): number {
  return meat.killKept + meat.swallowKept;
}

/**
 * The kill test, for one Random Seed. The default World's carnivore Seed, alone among 40 Spawned
 * herbivores with no Food, starts at 0.99 × its Reproduction Energy. It is true at the first tick,
 * within 1,500, at which both hold: its Energy rose; and its Species' Food Web shows
 * `keptFromKills` > 0.
 */
export function carnivoreGainsFromAKill(randomSeed: number): boolean {
  // It starts with Energy enough to hunt for the whole time, but not to reproduce. It is placed with
  // its Seed's exact Genome: Spawned with a jittered one, a lighter Boid needs less Energy to
  // reproduce, and could reproduce on its first tick, halving its Energy.
  const carnivoreId = species.findIndex(({ seed }) => seed?.diet === "carnivore");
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

/** The Sight Rating that gives Sight reaching `range` World units, as near as its bounds allow. */
export function sightOf(range: number): Pick<Genome, "sightRating"> {
  // A Sight Rating sets the area Sight covers.
  return { sightRating: ratingOf("sightRating", (range * range * SIGHT_CONE_RADIANS) / 2) };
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
 * How far a Boid grown from `genome` turns in a tick while fleeing hard from a carnivore of another
 * Species just ahead of it, so that it wants to turn right round and turns as sharply as it can:
 * its heading with the carnivore there minus its heading with it far out of Sight. It draws the
 * same wander either way, so the difference is the steering alone. Fleeing, it sprints, so it turns
 * at its Sprint speed.
 */
export function hardestTurn(genome: Partial<Genome>): number {
  const headingWithCarnivoreAt = (x: number, y: number) => {
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 400,
      species: [
        { name: "Fleers", colour: "#7fd4ff", seed: genome },
        { name: "Feared", colour: "#ff7f7f", seed: PLAIN_CARNIVORE_SEED },
      ],
      boids: [
        { x: 200, y: 200, headingRadians: 0, genome: { ...genome, dietAttitude: -5 } },
        { x, y, headingRadians: 0, speciesId: 1, genome: PLAIN_CARNIVORE_SEED },
      ],
    });
    world.advance(1);
    return world.snapshot().boids[0]?.headingRadians ?? NaN;
  };
  return Math.abs(headingWithCarnivoreAt(220, 199) - headingWithCarnivoreAt(350, 350));
}
