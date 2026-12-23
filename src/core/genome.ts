import { clamp } from "./geometry";
import type { Random } from "./random";
import {
  CARNIVORE_DIET_THRESHOLD,
  DEFAULT_SEED,
  DIET_CURVE_EXPONENT,
  MAX_SIGHT_AREA,
  TRAIT_BOUNDS,
} from "./tunables";

/**
 * Every Trait a Genome holds, in a fixed order. A Genome is a flat record of numbers keyed by
 * these names, so that code which treats Traits alike (Species averages, Mutation, Energy costs)
 * can loop over them. Adding a Trait means adding its name here, its bounds in `TRAIT_BOUNDS` and its
 * value in `DEFAULT_SEED`; the compiler then asks for its row on the Species Card.
 */
export const TRAIT_NAMES = [
  // Physical Traits.
  /** World units a Boid moves each tick. */
  "speed",
  /** The Boid's radius, in World units. */
  "size",
  /** How far the Boid can see, in World units. */
  "sightRange",
  /** Full width of the Boid's forward-facing Sight cone. */
  "sightConeWidthRadians",
  /**
   * Health per tick the Boid takes from a Boid it Bites, before the target's Toughness cuts it. A
   * Bite moves no Energy: a biter feeds only by eating what it kills (ADR 0006).
   */
  "bite",
  /**
   * How much the Boid cuts each Bite on it: a Bite takes bite × K / (K + toughness) of its Health,
   * K being TOUGHNESS_HALVING_BITES, so more always helps, with diminishing returns, and never makes
   * it immune (ADR 0006).
   */
  "toughness",
  // Flocking Rule weights, towards the Boid's own Species only.
  "separationWeight",
  "alignmentWeight",
  "cohesionWeight",
  /**
   * Where the Boid sits from herbivore (0) to carnivore (1). Other Boids see it as the Diet
   * Cue. Energy from Food is scaled by `foodShareOf(diet)`, and Energy from Carcasses by
   * `carcassShareOf(diet)`: a curve that makes a generalist earn less than a specialist.
   */
  "diet",
  // Attitudes: negative flees, 0 ignores, positive chases, and the size is how strongly, weighed
  // like a Flocking Rule weight.
  /**
   * Attitude towards other Boids by the relative size Cue, which runs from -1 (the other is much
   * smaller) to 1 (much bigger). Negative chases smaller Boids and flees bigger ones.
   */
  "sizeAttitude",
  /**
   * Attitude towards other Boids by the approach Cue, which runs from -1 (heading straight away
   * from the Boid) to 1 (heading straight at it). Negative flees what comes at it.
   */
  "approachAttitude",
  /**
   * Attitude towards other Boids by the Diet Cue, the other's Diet from 0 (herbivore) to 1
   * (carnivore). Negative flees carnivores.
   */
  "dietAttitude",
  /**
   * Attitude towards other Boids by the group size Cue, which runs from 0 (alone) towards 1 (in a
   * crowd of its own Species). Negative flees groups.
   */
  "groupAttitude",
  /**
   * Attitude towards the nearest Food it can see. Only a Boid that chases Food (positive) eats it.
   */
  "foodAttitude",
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
const SIGHT_RANGE = TRAIT_INDEX.sightRange;
const SIGHT_CONE_WIDTH = TRAIT_INDEX.sightConeWidthRadians;

/**
 * A full Genome every Boid can live with, from a partial one: Traits it leaves out come from the
 * default Seed, each Trait is kept inside its bounds, and Sight is kept within the Sight area, so
 * that range and cone width trade off against each other.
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
 * untouched even by the constraints' rounding. Called in the hot path, so it works on the buffer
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

/**
 * Makes the Traits at `base` ones a Boid can live with: a Trait that isn't a finite number takes
 * its default, each is kept inside its bounds, then Sight is shrunk to fit the Sight area.
 */
function constrainTraits(traits: Float64Array, base: number): void {
  for (let t = 0; t < TRAIT_COUNT; t++) {
    const value = traits[base + t] ?? NaN;
    traits[base + t] = Number.isFinite(value)
      ? clamp(value, TRAIT_MIN[t] ?? 0, TRAIT_MAX[t] ?? 0)
      : (TRAIT_DEFAULT[t] ?? 0);
  }
  constrainSight(traits, base);
}

/**
 * Shrinks Sight whose area is over the budget. Range and cone width give way together, so neither
 * is privileged: asking for a wider cone costs some range, and asking for more range some width.
 */
function constrainSight(traits: Float64Array, base: number): void {
  const range = traits[base + SIGHT_RANGE] ?? 0;
  const width = traits[base + SIGHT_CONE_WIDTH] ?? 0;
  const area = sightArea(range, width);
  if (area <= MAX_SIGHT_AREA) return;
  // Area grows with range² × width, so scaling range by the fourth root of the excess and width by
  // its square root splits the cut evenly between them.
  const excess = MAX_SIGHT_AREA / area;
  const { sightConeWidthRadians, sightRange } = TRAIT_BOUNDS;
  const newWidth = clamp(
    width * Math.sqrt(excess),
    sightConeWidthRadians.min,
    sightConeWidthRadians.max,
  );
  // If the width stopped at its lower bound, the range takes whatever cut is left.
  traits[base + SIGHT_RANGE] = clamp(
    Math.min(range * Math.sqrt(Math.sqrt(excess)), Math.sqrt((2 * MAX_SIGHT_AREA) / newWidth)),
    sightRange.min,
    sightRange.max,
  );
  traits[base + SIGHT_CONE_WIDTH] = newWidth;
}

function sightArea(range: number, coneWidthRadians: number): number {
  return (range * range * coneWidthRadians) / 2;
}
