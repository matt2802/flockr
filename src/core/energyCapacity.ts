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
