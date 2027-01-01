import { smoothstep } from "./geometry";
import {
  BITE_SIZE_FADE,
  HEALING_ENERGY_PER_HEALTH,
  STARVING_ENERGY_PER_HEALTH,
  TOUGHNESS_HALVING_BITES,
} from "./tunables";

// Bites take Health, a pool of its own beside Energy, and Toughness cuts every Bite by the same
// fraction (ADR 0006). Maximum Health and healing are laws through Mass; healing is paid for from
// Energy. A Boid with no Energy burns Health to pay its Upkeep (ADR 0018).

// The fade's two ends as logs, so it is judged by how many times heavier the biter is.
const LOG_FULL_TO = Math.log(BITE_SIZE_FADE.fullTo);
const LOG_NONE_FROM = Math.log(BITE_SIZE_FADE.noneFrom);

/**
 * The Health a Bite of strength `bite` takes from a Boid of `toughness`. Toughness always helps,
 * with diminishing returns, and never makes a Boid immune to any Bite.
 */
export function woundOf(bite: number, toughness: number): number {
  return (bite * TOUGHNESS_HALVING_BITES) / (TOUGHNESS_HALVING_BITES + toughness);
}

/**
 * The share of its strength a Bite from a Boid of `biterMass` lands with on one of `targetMass`: 1
 * until the biter is far heavier, 0 once it is heavier still (BITE_SIZE_FADE). A heavier target is
 * always Bitten in full.
 */
export function biteSizeShareOf(biterMass: number, targetMass: number): number {
  return 1 - smoothstep(LOG_FULL_TO, LOG_NONE_FROM, Math.log(biterMass / targetMass));
}

/** What starving changes of the Boids: the core's per-Boid buffers. */
export interface StarvingBoids {
  readonly health: Float64Array;
  /** The Energy each Boid got by burning Health and hasn't healed back. */
  readonly burnt: Float64Array;
}

/** What healing reads and changes of the Boids: the core's per-Boid buffers. */
export interface HealingBoids extends StarvingBoids {
  /** The Health each Boid has when whole, from the per-Boid cache (`MassLawCache`). */
  readonly maxHealth: Float64Array;
  /** How much Health each Boid heals per tick, from the per-Boid cache (`MassLawCache`). */
  readonly healthHealedPerTick: Float64Array;
}

/**
 * Heals Boid `i` by up to its healing rate, out of `energy`, the Energy it has left this tick, and
 * returns the Energy that is left after paying for it. A Boid heals only when it can pay for this
 * tick's healing and still have Energy left, so healing never starves it. Healing builds back what
 * the Boid has burnt first, whether starving or Bites cost it the Health.
 */
export function heal(boids: HealingBoids, i: number, energy: number): number {
  const health = boids.health[i] ?? 0;
  const missing = (boids.maxHealth[i] ?? 0) - health;
  if (missing <= 0 || health <= 0) return energy;
  const healed = Math.min(missing, boids.healthHealedPerTick[i] ?? 0);
  const cost = healed * HEALING_ENERGY_PER_HEALTH;
  if (cost >= energy) return energy;
  boids.health[i] = health + healed;
  boids.burnt[i] = Math.max(0, (boids.burnt[i] ?? 0) - healed * STARVING_ENERGY_PER_HEALTH);
  return energy - cost;
}

/**
 * Burns Boid `i`'s Health for the `owed` Energy of its Upkeep that it hasn't the Energy to pay, at
 * STARVING_ENERGY_PER_HEALTH, and no more than it has left: its last Tick may go part unpaid. What
 * it gets is added to `burnt`, which its Carcass is short by (`worthAtDeathOf`).
 */
export function burnHealth(boids: StarvingBoids, i: number, owed: number): void {
  const health = boids.health[i] ?? 0;
  const healthBurnt = Math.min(health, owed / STARVING_ENERGY_PER_HEALTH);
  boids.health[i] = health - healthBurnt;
  boids.burnt[i] = (boids.burnt[i] ?? 0) + healthBurnt * STARVING_ENERGY_PER_HEALTH;
}
