import {
  createWorld,
  landscapeNamed,
  physiqueOf,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  SIGHT_CONE_BOUNDS,
  type Genome,
  type RatingName,
  type Landscape,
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
