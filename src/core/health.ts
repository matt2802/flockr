import type { Genome } from "./genome";
import { massOf } from "./mass";
import {
  HEALING_ENERGY_PER_HEALTH,
  HEALING_MASS_EXPONENT,
  HEALTH_HEALED_PER_MASS,
  HEALTH_PER_MASS,
  TOUGHNESS_HALVING_BITES,
} from "./tunables";

// Bites take Health, a pool of its own beside Energy, and Toughness cuts every Bite by the same
// fraction (ADR 0006). Health is whole in proportion to Mass and heals more slowly than that, paid
// for from Energy.

/** The Health a Boid of `mass` has when whole. */
export function maxHealthOf(mass: number): number {
  return HEALTH_PER_MASS * mass;
}

/** The most Health a wounded Boid of `mass` heals in one tick. */
export function healthHealedPerTickOf(mass: number): number {
  return HEALTH_HEALED_PER_MASS * mass ** HEALING_MASS_EXPONENT;
}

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
  /** How much Health each Boid heals per tick, worked out once from its Mass when it is added. */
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

/** A Boid's Health when whole and how it heals, as derived from its Genome. */
export interface HealthAndHealing {
  /** The Health it has when whole, and at birth. */
  readonly maxHealth: number;
  /** The most Health it heals in one tick while wounded. */
  readonly healthHealedPerTick: number;
  /** The Energy it spends on healing in a tick it heals as much as it can. */
  readonly healingEnergyPerTick: number;
}

/**
 * The Health a Boid with `genome` has when whole, and how fast it heals and at what cost. Pure, so
 * the renderer and UI derive them exactly as the core does, from a Boid's Genome.
 */
export function healthAndHealingOf(genome: Pick<Genome, "size" | "toughness">): HealthAndHealing {
  const mass = massOf(genome.size, genome.toughness);
  const healthHealedPerTick = healthHealedPerTickOf(mass);
  return {
    maxHealth: maxHealthOf(mass),
    healthHealedPerTick,
    healingEnergyPerTick: healthHealedPerTick * HEALING_ENERGY_PER_HEALTH,
  };
}
