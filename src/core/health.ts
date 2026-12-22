import { maxHealthOf } from "./mass";
import { HEALING_ENERGY_PER_HEALTH, TOUGHNESS_HALVING_BITES } from "./tunables";

// Bites take Health, a pool of its own beside Energy, and Toughness cuts every Bite by the same
// fraction (ADR 0006). Maximum Health and healing are laws through Mass; healing is paid for from
// Energy.

/**
 * The Health a Bite of strength `bite` takes from a Boid of `toughness`. Toughness always helps,
 * with diminishing returns, and never makes a Boid immune to any Bite.
 */
export function woundOf(bite: number, toughness: number): number {
  return (bite * TOUGHNESS_HALVING_BITES) / (TOUGHNESS_HALVING_BITES + toughness);
}

/** What healing reads and changes of the Boids: the core's per-Boid buffers. */
export interface HealingBoids {
  readonly health: Float64Array;
  readonly mass: Float64Array;
  /** How much Health each Boid heals per tick, from the per-Boid cache (`MassLawCache`). */
  readonly healthHealedPerTick: Float64Array;
}

/**
 * Heals Boid `i` by up to its healing rate, out of `energy`, the Energy it has left this tick, and
 * returns the Energy that is left after paying for it. A Boid heals only when it can pay for this
 * tick's healing and still have Energy left, so healing never starves it.
 */
export function heal(boids: HealingBoids, i: number, energy: number): number {
  const health = boids.health[i] ?? 0;
  const missing = maxHealthOf(boids.mass[i] ?? 0) - health;
  if (missing <= 0 || health <= 0) return energy;
  const healed = Math.min(missing, boids.healthHealedPerTick[i] ?? 0);
  const cost = healed * HEALING_ENERGY_PER_HEALTH;
  if (cost >= energy) return energy;
  boids.health[i] = health + healed;
  return energy - cost;
}
