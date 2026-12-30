import { clamp } from "./geometry";
import type { Random } from "./random";
import {
  CARNIVORE_DIET_THRESHOLD,
  DEFAULT_SEED,
  DIET_CURVE_EXPONENT,
  FEEDING_STYLE_CURVE_EXPONENT,
  TRAIT_BOUNDS,
} from "./tunables";

/**
 * Every Trait a Genome holds, in a fixed order. A Genome is a flat record of numbers keyed by
 * these names, so that code which treats Traits alike (Species averages, Mutation, Power)
 * can loop over them. Adding a Trait means adding its name here, its bounds in `TRAIT_BOUNDS` and its
 * value in `DEFAULT_SEED`; the compiler then asks for its row on the Species Card.
 */
export const TRAIT_NAMES = [
  // Physical Traits: the Ratings, from 0 to 20 and priced as Power (ADR 0010), with size and Sight
  // shape. Each Rating's physical quantity is worked out by the Rating maths (`physiqueOf`).
  /** The sprint Rating: World units a Boid moves each tick. */
  "sprintRating",
  /** The Boid's radius, in World units. Outside Power: it is paid for through Mass alone. */
  "size",
  /** The Sight Rating: the area the Boid's Sight covers. */
  "sightRating",
  /**
   * How the Boid's Sight area splits between range and cone width, from narrow and far (0) to wide
   * and near (1). Outside Power: it sets how the Boid sees, not how much.
   */
  "sightShape",
  /**
   * The Bite Rating: how much the Boid's Bite does per tick to a Boid it Bites, before the target's
   * Toughness cuts it and Feeding style splits it into Health taken and Energy drunk (ADR 0013).
   */
  "biteRating",
  /**
   * The Toughness Rating: how much the Boid cuts each Bite on it. A Bite takes bite × K / (K +
   * toughness) of its Health, K being TOUGHNESS_HALVING_BITES, so more always helps, with
   * diminishing returns, and never makes it immune (ADR 0006). Toughness also adds Mass.
   */
  "toughnessRating",
  /**
   * The Stamina Rating: how many ticks of sprinting a Boid's full Stamina pool lasts. It is the
   * fifth Rating, priced through Power.
   */
  "staminaRating",
  // Movement and Drives: free behavioural Traits, outside Power. Each has a neutral value that
  // leaves a Boid as it was before the Drives.
  /** The Cruise speed: the fraction of its Sprint speed a Boid moves at when it is not sprinting. 1 is neutral. */
  "cruiseSpeed",
  /** The Hunger threshold: how hungry a Boid must be before it goes looking for Food, Carcasses or prey. 0 is neutral (never fades a chase). */
  "hungerThreshold",
  /** The Alarm response: how much Alarm strengthens its flight from Boids and makes it sprint. 0 ignores Alarm. */
  "alarmResponse",
  /** The Confidence response: how much its own Species around it emboldens it towards Boids its size or larger. 0 ignores Confidence. */
  "confidenceResponse",
  // Other behavioural Traits.
  /**
   * How the Boid steers towards its own Species in Sight: positive herds (cohesion and alignment),
   * 0 ignores them, negative avoids them (cohesion reversed, no alignment). Separation is a law,
   * not a Trait.
   */
  "herding",
  /**
   * Where the Boid sits from herbivore (0) to carnivore (1). Other Boids see it as the Diet
   * Cue. Energy from Food is scaled by `foodShareOf(diet)`, and Energy from Carcasses by
   * `carcassShareOf(diet)`: a curve that makes a generalist earn less than a specialist.
   */
  "diet",
  /**
   * Feeding style: how a Bite splits, after Toughness, between drinking the victim's Energy (0)
   * and taking its Health (1). Free, outside Power.
   */
  "feedingStyle",
  // Attitudes: negative flees, 0 ignores, positive chases, and the size is how strongly, weighed
  // like a Flocking Rule weight.
  /**
   * Attitude towards other Boids much smaller than it, by the relative size Cue (a Size band).
   * Positive chases them, negative flees.
   */
  "smallerAttitude",
  /** Attitude towards other Boids about its size (a Size band). */
  "similarAttitude",
  /** Attitude towards other Boids much larger than it (a Size band). */
  "largerAttitude",
  /**
   * Attitude towards other Boids by the Diet Cue, the other's Diet from 0 (herbivore) to 1
   * (carnivore). Negative flees carnivores.
   */
  "dietAttitude",
  /**
   * Attitude towards small Food (a Food band): Food whose Food Richness is under about one of the
   * Boid's own Mouthfuls. A Boid's Attitude towards a Food blends its two Food bands by that Food's
   * Food Richness in its own Mouthfuls (`foodBandAttitudeOf`), and it eats only Food that blend
   * chases (positive).
   */
  "smallFoodAttitude",
  /** Attitude towards rich Food (a Food band): Food holding several of the Boid's own Mouthfuls. */
  "richFoodAttitude",
  /**
   * Attitude towards the nearest Carcass it can see, other than its own Species'. Only a Boid that
   * chases Carcasses (positive) eats them.
   */
  "carcassAttitude",
  /** Attitude towards the Player. */
  "playerAttitude",
  /**
   * Attitude towards Thicket it can see. Positive heads into Thicket and, once in, keeps away from
   * its edge; negative keeps out of Thicket and, once in, heads for the open ground it sees.
   */
  "thicketAttitude",
] as const;

export type TraitName = (typeof TRAIT_NAMES)[number];

/** The full set of Traits a Boid carries. */
export type Genome = { readonly [Name in TraitName]: number };

/** Where each Trait in a Boid's Genome is kept in the core's per-Boid buffer. */
export const TRAIT_INDEX = Object.fromEntries(TRAIT_NAMES.map((name, index) => [name, index])) as {
  readonly [Name in TraitName]: number;
};

export const TRAIT_COUNT = TRAIT_NAMES.length;

// Each Trait's bounds and default in TRAIT_NAMES order, so that code working on the core's
// per-Boid Trait buffer can loop by index without allocating.
const TRAIT_MIN = Float64Array.from(TRAIT_NAMES, (name) => TRAIT_BOUNDS[name].min);
const TRAIT_MAX = Float64Array.from(TRAIT_NAMES, (name) => TRAIT_BOUNDS[name].max);
const TRAIT_DEFAULT = Float64Array.from(TRAIT_NAMES, (name) => DEFAULT_SEED[name]);

/**
 * A full Genome every Boid can live with, from a partial one: Traits it leaves out come from the
 * default Seed, and each Trait is kept inside its bounds. Range and cone width trade off through
 * the Sight Rating and Sight shape, so Sight needs no constraint of its own.
 */
export function constrainGenome(partial: Partial<Genome>): Genome {
  const traits = new Float64Array(TRAIT_COUNT);
  TRAIT_NAMES.forEach((name, t) => {
    traits[t] = partial[name] ?? NaN;
  });
  constrainTraits(traits, 0);
  return readGenome(traits, 0);
}

/**
 * Writes a Child's Genome into `traits` at `childBase`: the parent's at `parentBase` with a
 * Mutation to every Trait, each a uniformly random change of up to `mutationRate` times the range
 * the Trait can take, then constrained like any Genome. At a rate of zero it is an exact copy,
 * untouched even by the constraints' rounding. This is not the whole of Mutation: the pull towards
 * Power 100 is applied by the caller (`pullTowardsPower`), which this module cannot import. Called in the hot path, so it works on the buffer
 * in place rather than building a Genome.
 */
export function mutateTraits(
  traits: Float64Array,
  parentBase: number,
  childBase: number,
  mutationRate: number,
  random: Random,
): void {
  if (mutationRate === 0) {
    traits.copyWithin(childBase, parentBase, parentBase + TRAIT_COUNT);
    return;
  }
  for (let t = 0; t < TRAIT_COUNT; t++) {
    traits[childBase + t] = jittered(traits[parentBase + t] ?? 0, t, mutationRate, random);
  }
  constrainTraits(traits, childBase);
}

/**
 * How far to jitter each Trait of a Genome, as a share of the Trait's range: one share for every
 * Trait, or a share per Trait, those left out kept as they are.
 */
export type TraitShares = number | Partial<Record<TraitName, number>>;

/**
 * A Genome jittered around `seed`: each Trait moved by a uniformly random change of up to its share
 * of `jitter` times the Trait's range, then constrained like any Genome. The same change a Mutation
 * makes, applied to a whole Genome at once, outside the hot path. At a jitter of zero it is `seed`
 * itself, and draws nothing from `random`.
 */
export function jitterGenome(seed: Genome, jitter: TraitShares, random: Random): Genome {
  if (jitter === 0) return seed;
  const varied: Partial<Record<TraitName, number>> = {};
  TRAIT_NAMES.forEach((name, t) => {
    const share = typeof jitter === "number" ? jitter : (jitter[name] ?? 0);
    varied[name] = jittered(seed[name], t, share, random);
  });
  return constrainGenome(varied);
}

/** `value` of Trait `t` moved by a uniformly random change of up to `share` of the Trait's range. */
function jittered(value: number, t: number, share: number, random: Random): number {
  const range = (TRAIT_MAX[t] ?? 0) - (TRAIT_MIN[t] ?? 0);
  return value + (random() * 2 - 1) * share * range;
}

/** Writes `genome` into `traits` at `base`, in TRAIT_NAMES order. */
export function writeGenome(traits: Float64Array, base: number, genome: Genome): void {
  for (let t = 0; t < TRAIT_COUNT; t++) {
    const name = TRAIT_NAMES[t];
    if (name !== undefined) traits[base + t] = genome[name];
  }
}

/** A Genome read from `traits` at `base`. Allocates, so it stays out of the hot path. */
export function readGenome(traits: Float64Array, base: number): Genome {
  const genome = { ...DEFAULT_SEED };
  for (let t = 0; t < TRAIT_COUNT; t++) {
    const name = TRAIT_NAMES[t];
    if (name !== undefined) genome[name] = traits[base + t] ?? 0;
  }
  return genome;
}

/** Whether a Boid or Seed of this Diet is a carnivore; at or below the threshold, a herbivore. */
export function isCarnivore(diet: number): boolean {
  return diet > CARNIVORE_DIET_THRESHOLD;
}

/** The share of a Food's Energy a Boid of this Diet keeps: all of it for a pure herbivore. */
export function foodShareOf(diet: number): number {
  return (1 - diet) ** DIET_CURVE_EXPONENT;
}

/** The share of a Carcass's Energy a Boid of this Diet keeps: all of it for a pure carnivore. */
export function carcassShareOf(diet: number): number {
  return diet ** DIET_CURVE_EXPONENT;
}

/** The share of a Bite, once Toughness has cut it, that wounds: all of it at the kill end. */
export function killShareOf(feedingStyle: number): number {
  return feedingStyle ** FEEDING_STYLE_CURVE_EXPONENT;
}

/** The share of a Bite, once Toughness has cut it, that drinks: all of it at the drink end. */
export function drinkShareOf(feedingStyle: number): number {
  return (1 - feedingStyle) ** FEEDING_STYLE_CURVE_EXPONENT;
}

/**
 * Makes the Traits at `base` ones a Boid can live with: a Trait that isn't a finite number takes
 * its default, and each is kept inside its bounds.
 */
function constrainTraits(traits: Float64Array, base: number): void {
  for (let t = 0; t < TRAIT_COUNT; t++) {
    const value = traits[base + t] ?? NaN;
    traits[base + t] = Number.isFinite(value)
      ? clamp(value, TRAIT_MIN[t] ?? 0, TRAIT_MAX[t] ?? 0)
      : (TRAIT_DEFAULT[t] ?? 0);
  }
}
