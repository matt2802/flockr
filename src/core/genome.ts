import { clamp } from "./geometry";
import type { Random } from "./random";
import { DEFAULT_SEED, TRAIT_BOUNDS } from "./tunables";

/**
 * What a Boid lives on, fixed for good (ADR 0016): a herbivore eats Food and never chases a Boid; a
 * carnivore eats Carcasses, Bites and swallows. It is its Species', and every Child's and founded
 * Species' is their parent's. Other Boids see it as the Diet Cue.
 */
export type Diet = "herbivore" | "carnivore";

/**
 * Every Trait a Genome holds, in a fixed order. Traits are a flat record of numbers keyed by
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
   * Toughness cuts it down to the Health it takes.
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
   * Attitude towards carnivores, by the Diet Cue, on top of the Size bands'. Negative flees them.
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

/** A number for every Trait: a Boid's, or its Species' averages or Spreads. */
export type Traits = { readonly [Name in TraitName]: number };

/** What a Boid is born with and keeps: its Traits, and the Diet it never evolves away from. */
export type Genome = Traits & { readonly diet: Diet };

/**
 * The Attitudes each Diet has no use for, held at 0 in every Seed and Child: a herbivore eats no
 * Carcasses, and a carnivore no Food.
 */
export const ATTITUDES_HELD_AT_ZERO: Readonly<Record<Diet, readonly TraitName[]>> = {
  herbivore: ["carcassAttitude"],
  carnivore: ["smallFoodAttitude", "richFoodAttitude"],
};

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
// ATTITUDES_HELD_AT_ZERO by TRAIT_INDEX, for the same reason.
const HELD_AT_ZERO: Readonly<Record<Diet, Int32Array>> = {
  herbivore: Int32Array.from(ATTITUDES_HELD_AT_ZERO.herbivore, (name) => TRAIT_INDEX[name]),
  carnivore: Int32Array.from(ATTITUDES_HELD_AT_ZERO.carnivore, (name) => TRAIT_INDEX[name]),
};

/**
 * A full Genome every Boid can live with, from a partial one: Traits it leaves out come from the
 * default Seed, as its Diet does, each Trait is kept inside its bounds, and the Attitudes its Diet
 * can't use are held at 0. Range and cone width trade off through the Sight Rating and Sight shape,
 * so Sight needs no constraint of its own.
 */
export function constrainGenome(partial: Partial<Genome>): Genome {
  const traits = new Float64Array(TRAIT_COUNT);
  TRAIT_NAMES.forEach((name, t) => {
    traits[t] = partial[name] ?? NaN;
  });
  const diet = partial.diet ?? DEFAULT_SEED.diet;
  constrainTraits(traits, 0, diet);
  return readGenome(traits, 0, diet);
}

/**
 * Writes a Child's Traits into `traits` at `childBase`: the parent's at `parentBase` with a
 * Mutation to every Trait, each a uniformly random change of up to `mutationRate` times the range
 * the Trait can take, then constrained as any Genome of their `diet` is. At a rate of zero it is an
 * exact copy, untouched even by the constraints' rounding. This is not the whole of Mutation: the
 * pull towards Power 100 is applied by the caller (`pullTowardsPower`), which this module cannot
 * import. Called in the hot path, so it works on the buffer in place rather than building a Genome.
 */
export function mutateTraits(
  traits: Float64Array,
  parentBase: number,
  childBase: number,
  diet: Diet,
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
  constrainTraits(traits, childBase, diet);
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
  return constrainGenome({ ...varied, diet: seed.diet });
}

/** `value` of Trait `t` moved by a uniformly random change of up to `share` of the Trait's range. */
function jittered(value: number, t: number, share: number, random: Random): number {
  const range = (TRAIT_MAX[t] ?? 0) - (TRAIT_MIN[t] ?? 0);
  return value + (random() * 2 - 1) * share * range;
}

/** Writes `genome`'s Traits into `traits` at `base`, in TRAIT_NAMES order. */
export function writeTraits(traits: Float64Array, base: number, genome: Traits): void {
  for (let t = 0; t < TRAIT_COUNT; t++) {
    const name = TRAIT_NAMES[t];
    if (name !== undefined) traits[base + t] = genome[name];
  }
}

/** Traits read from `values` at `base`. Allocates, so it stays out of the hot path. */
export function readTraits(values: Float64Array, base: number): Traits {
  const traits = {} as Record<TraitName, number>;
  for (let t = 0; t < TRAIT_COUNT; t++) {
    const name = TRAIT_NAMES[t];
    if (name !== undefined) traits[name] = values[base + t] ?? 0;
  }
  return traits;
}

/** The Genome of a Boid of `diet` whose Traits are in `traits` at `base`. Allocates. */
export function readGenome(traits: Float64Array, base: number, diet: Diet): Genome {
  return { ...readTraits(traits, base), diet };
}

/**
 * Makes the Traits at `base` ones a Boid can live with: a Trait that isn't a finite number takes
 * its default, each is kept inside its bounds, and the Attitudes a `diet` can't use are held at 0.
 */
function constrainTraits(traits: Float64Array, base: number, diet: Diet): void {
  for (let t = 0; t < TRAIT_COUNT; t++) {
    const value = traits[base + t] ?? NaN;
    traits[base + t] = Number.isFinite(value)
      ? clamp(value, TRAIT_MIN[t] ?? 0, TRAIT_MAX[t] ?? 0)
      : (TRAIT_DEFAULT[t] ?? 0);
  }
  const held = HELD_AT_ZERO[diet];
  for (let h = 0; h < held.length; h++) traits[base + (held[h] ?? 0)] = 0;
}
