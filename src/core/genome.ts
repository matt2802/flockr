import type { Random } from "./random";
import { DEFAULT_SEED, MAX_SIGHT_AREA, TRAIT_BOUNDS } from "./tunables";

/**
 * Every Trait a Genome holds, in a fixed order. A Genome is a flat record of numbers keyed by
 * these names, so that code which treats Traits alike (Species averages, and later Mutation) can
 * loop over them. Adding a Trait means adding its name here, its bounds in `TRAIT_BOUNDS` and its
 * value in `DEFAULT_SEED`; the compiler then asks for its row on the Species Card.
 */
export const TRAIT_NAMES = [
  // Physical Traits.
  /** World units a Boid moves each tick. */
  "speed",
  /** The Boid's body radius, in World units. */
  "size",
  /** How far the Boid can see, in World units. */
  "sightRange",
  /** Full width of the Boid's forward-facing Sight cone. */
  "sightConeWidthRadians",
  /**
   * Energy per tick the Boid drains from a Boid it Bites, before the target's Toughness reduces
   * it. Its Diet scales how much of that it keeps.
   */
  "bite",
  /**
   * How much the Boid shrinks each Bite it takes: a Bite drains 1 / (1 + toughness) of its
   * strength, so Toughness 1 halves it.
   */
  "toughness",
  // Flocking Rule weights, towards the Boid's own Species only.
  "separationWeight",
  "alignmentWeight",
  "cohesionWeight",
  /**
   * Where the Boid sits from herbivore (0) to carnivore (1). Other Boids see it as the Diet
   * signal Cue. Energy from Food is scaled by (1 − diet), and Energy from Bites by diet.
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
   * Attitude towards other Boids by the Diet signal Cue, the other's Diet from 0 (herbivore) to 1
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
  /** Attitude towards Carcasses it can see. Carcasses (#15) will read it; nothing steers by it yet. */
  "carcassAttitude",
  /** Attitude towards the Player. */
  "playerAttitude",
] as const;

export type TraitName = (typeof TRAIT_NAMES)[number];

/** The full set of Traits a Boid carries. */
export type Genome = { readonly [Name in TraitName]: number };

/** Where each Trait in a Boid's Genome is kept in the core's per-Boid buffer. */
export const TRAIT_INDEX = Object.fromEntries(TRAIT_NAMES.map((name, index) => [name, index])) as {
  readonly [Name in TraitName]: number;
};

export const TRAIT_COUNT = TRAIT_NAMES.length;

/**
 * A full Genome every Boid can live with, from a partial one: Traits it leaves out come from the
 * default Seed, each Trait is kept inside its bounds, and Sight is kept within the Sight area, so
 * that range and cone width trade off against each other.
 */
export function constrainGenome(partial: Partial<Genome>): Genome {
  const genome = { ...DEFAULT_SEED };
  for (const name of TRAIT_NAMES) {
    const value = partial[name];
    if (value !== undefined && Number.isFinite(value)) genome[name] = clampTrait(name, value);
  }
  return constrainSight(genome);
}

/**
 * A Child's Genome: `parent`'s with a Mutation to every Trait, each a uniformly random change of
 * up to `mutationRate` times the range the Trait can take, then constrained like any Genome. At a
 * rate of zero it is an exact copy, untouched even by the constraints' rounding.
 */
export function mutateGenome(parent: Genome, mutationRate: number, random: Random): Genome {
  if (mutationRate === 0) return parent;
  const child: { [Name in TraitName]?: number } = {};
  for (const name of TRAIT_NAMES) {
    const { min, max } = TRAIT_BOUNDS[name];
    child[name] = parent[name] + (random() * 2 - 1) * mutationRate * (max - min);
  }
  return constrainGenome(child);
}

function clampTrait(name: TraitName, value: number): number {
  const { min, max } = TRAIT_BOUNDS[name];
  return Math.min(max, Math.max(min, value));
}

/**
 * Shrinks Sight whose area is over the budget. Range and cone width give way together, so neither
 * is privileged: asking for a wider cone costs some range, and asking for more range some width.
 */
function constrainSight(genome: Genome): Genome {
  const area = sightArea(genome.sightRange, genome.sightConeWidthRadians);
  if (area <= MAX_SIGHT_AREA) return genome;
  // Area grows with range² × width, so scaling range by the fourth root of the excess and width by
  // its square root splits the cut evenly between them.
  const excess = MAX_SIGHT_AREA / area;
  const sightConeWidthRadians = clampTrait(
    "sightConeWidthRadians",
    genome.sightConeWidthRadians * Math.sqrt(excess),
  );
  // If the width stopped at its lower bound, the range takes whatever cut is left.
  const sightRange = clampTrait(
    "sightRange",
    Math.min(
      genome.sightRange * Math.sqrt(Math.sqrt(excess)),
      Math.sqrt((2 * MAX_SIGHT_AREA) / sightConeWidthRadians),
    ),
  );
  return { ...genome, sightRange, sightConeWidthRadians };
}

function sightArea(range: number, coneWidthRadians: number): number {
  return (range * range * coneWidthRadians) / 2;
}
