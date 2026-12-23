import { clamp } from "./geometry";
import { DEFAULT_ENVIRONMENT, ENVIRONMENT_BOUNDS } from "./tunables";

/**
 * The World-wide conditions that shape selection without touching any Genome. The user can change
 * them at any time.
 */
export interface Environment {
  /**
   * A multiplier on the Energy every Boid spends moving, which grows with its Mass × speed²: 1 is
   * normal, 0 makes moving free, and higher values push evolution towards slower, lighter bodies.
   */
  readonly movementCost: number;
  /**
   * A multiplier on how fast Food regrows in its Food Patches: 1 is normal, 0 stops regrowth, and
   * higher values make a richer World that sustains more Boids. Fertile Ground grows at its own
   * pace, the normal one, whatever this is.
   */
  readonly foodRegrowthRate: number;
  /**
   * The largest change Mutation makes to each Trait of a Child, as a fraction of the range the
   * Trait can take: 0 makes every Child an exact copy of its parent, higher values speed evolution
   * up at the cost of stability.
   */
  readonly mutationRate: number;
  /**
   * Ticks a Carcass takes to fade to nothing, losing the same share of the Energy it was left with
   * each tick. Slower fading leaves more for scavengers.
   */
  readonly carcassFadeTicks: number;
  /**
   * How far a Child and its parent must both have diverged from their Species' average Traits for
   * the Child to found a new Species (Speciation). Divergence runs from 0 (the average itself) to
   * 1, so lower values split Species more often, and 1 never does.
   */
  readonly speciationThreshold: number;
}

const ENVIRONMENT_PARTS = Object.keys(DEFAULT_ENVIRONMENT) as (keyof Environment)[];

/**
 * `current` with the parts `changes` gives, each kept inside its bounds. Parts it leaves out, or
 * gives as something other than a finite number, keep their current value. Frozen, since
 * snapshots pass it on as it is.
 */
export function changeEnvironment(
  current: Environment,
  changes: Partial<Environment>,
): Environment {
  const environment = { ...current };
  for (const name of ENVIRONMENT_PARTS) {
    const value = changes[name];
    if (value === undefined || !Number.isFinite(value)) continue;
    const { min, max } = ENVIRONMENT_BOUNDS[name];
    environment[name] = clamp(value, min, max);
  }
  return Object.freeze(environment);
}
