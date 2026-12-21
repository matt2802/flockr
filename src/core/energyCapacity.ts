import { massOf } from "./mass";
import type { Genome } from "./genome";
import { ENERGY_CAPACITY_PER_REPRODUCTION_ENERGY, REPRODUCTION_ENERGY_PER_MASS } from "./tunables";

// How much Energy a Boid breeds at and can hold, both in proportion to its Mass (ADR 0003). Small
// Boids breed fast on little Energy; big ones breed slowly but store more against a famine.

/** The Energy at which a Boid of `mass` reproduces. */
export function reproductionEnergyOf(mass: number): number {
  return REPRODUCTION_ENERGY_PER_MASS * mass;
}

/** The most Energy a Boid of `mass` can hold: always above what its Reproduction needs. */
export function energyCapacityOf(mass: number): number {
  return ENERGY_CAPACITY_PER_REPRODUCTION_ENERGY * reproductionEnergyOf(mass);
}

/** What gaining Energy reads and changes of the Boids: the core's per-Boid buffers. */
export interface EnergyStores {
  readonly energy: Float64Array;
  readonly mass: Float64Array;
}

/**
 * Adds `gain` to Boid `i`'s Energy, losing whatever would take it past its Energy Capacity. A Boid
 * placed beyond its capacity keeps what it has, but gains nothing until it is back under.
 */
export function gainEnergy(boids: EnergyStores, i: number, gain: number): void {
  const energy = boids.energy[i] ?? 0;
  const room = energyCapacityOf(boids.mass[i] ?? 0) - energy;
  if (room > 0) boids.energy[i] = energy + Math.min(gain, room);
}

/** The Energy a Boid reproduces at, and its Energy Capacity, as derived from its Genome. */
export interface ReproductionAndCapacity {
  readonly reproductionEnergy: number;
  readonly energyCapacity: number;
}

/**
 * The Energy a Boid with `genome` reproduces at, and its Energy Capacity. Pure, so the UI derives
 * them exactly as the core does, from a Boid's Genome.
 */
export function reproductionAndCapacityOf(
  genome: Pick<Genome, "size" | "toughness">,
): ReproductionAndCapacity {
  const mass = massOf(genome.size, genome.toughness);
  return {
    reproductionEnergy: reproductionEnergyOf(mass),
    energyCapacity: energyCapacityOf(mass),
  };
}
