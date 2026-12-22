import { energyCapacityOf } from "./energyCapacity";
import type { Genome } from "./genome";
import { massOf } from "./mass";
import { mouthfulOf } from "./mouthfuls";
import {
  DIGESTION_ENERGY_PER_MASS,
  DIGESTION_MASS_EXPONENT,
  GUT_CAPACITY_PER_MASS,
} from "./tunables";

// Everything a Boid eats goes into its Gut, and Digestion turns it into Energy, both through Mass
// (ADR 0005). Gut capacity grows in proportion to Mass and Digestion more slowly, so a big Boid can
// take in a big meal but takes longer to digest it, and a small one fills up fast and must stop.

/** The most Energy the Gut of a Boid of `mass` can hold. */
export function gutCapacityOf(mass: number): number {
  return GUT_CAPACITY_PER_MASS * mass;
}

/** The most Energy Digestion moves from the Gut of a Boid of `mass` into its Energy each tick. */
export function digestionEnergyPerTickOf(mass: number): number {
  return DIGESTION_ENERGY_PER_MASS * mass ** DIGESTION_MASS_EXPONENT;
}

/** What eating and Digestion read and change of the Boids: the core's per-Boid buffers. */
export interface GutStores {
  /** The Energy each Boid has eaten and not yet digested, already scaled by its Diet. */
  readonly gut: Float64Array;
  readonly mass: Float64Array;
}

/** How much more Energy Boid `i`'s Gut can take: 0 when it is full. */
export function roomInGut(boids: GutStores, i: number): number {
  return Math.max(0, gutCapacityOf(boids.mass[i] ?? 0) - (boids.gut[i] ?? 0));
}

/**
 * Puts `eaten` Energy into Boid `i`'s Gut, losing whatever there is no room for. Returns how much
 * went in.
 */
export function fillGut(boids: GutStores, i: number, eaten: number): number {
  const taken = Math.min(Math.max(0, eaten), roomInGut(boids, i));
  boids.gut[i] = (boids.gut[i] ?? 0) + taken;
  return taken;
}

/** What Digestion reads and changes of the Boids: the core's per-Boid buffers. */
export interface DigestingBoids extends GutStores {
  readonly count: number;
  readonly energy: Float64Array;
  /** How much each Boid digests per tick, worked out once from its Mass when it is added. */
  readonly digestionEnergyPerTick: Float64Array;
}

/**
 * Moves Energy from every Boid's Gut into its Energy, at no more than its Digestion rate and never
 * past its Energy Capacity. So Digestion pauses while a Boid is at its capacity, and its Gut stays
 * full and wastes nothing; in play a Boid reproduces before it gets there, so this rarely happens.
 * Returns how many Boids it paused for. Called in the hot path; allocates nothing.
 */
export function digest(boids: DigestingBoids): number {
  const { energy, gut, mass, digestionEnergyPerTick } = boids;
  let paused = 0;
  for (let i = 0; i < boids.count; i++) {
    const held = gut[i] ?? 0;
    if (held <= 0) continue;
    const current = energy[i] ?? 0;
    const room = energyCapacityOf(mass[i] ?? 0) - current;
    if (room <= 0) {
      paused++;
      continue;
    }
    const moved = Math.min(held, digestionEnergyPerTick[i] ?? 0, room);
    gut[i] = held - moved;
    energy[i] = current + moved;
  }
  return paused;
}

/** A Boid's Gut capacity, Digestion rate and Mouthful, as derived from its Genome. */
export interface GutAndDigestion {
  /** The most Energy its Gut can hold. */
  readonly gutCapacity: number;
  /** The most Energy Digestion moves from its Gut into its Energy each tick. */
  readonly digestionEnergyPerTick: number;
  /**
   * The Energy of Food or Carcass it takes in a whole Mouthful. It starts one only when its Gut has
   * room for what it keeps of it.
   */
  readonly mouthful: number;
}

/**
 * The Gut capacity, Digestion rate and Mouthful of a Boid with `genome`. Pure, so the UI derives them
 * exactly as the core does, from a Boid's Genome.
 */
export function gutAndDigestionOf(genome: Pick<Genome, "size" | "toughness">): GutAndDigestion {
  const mass = massOf(genome.size, genome.toughness);
  return {
    gutCapacity: gutCapacityOf(mass),
    digestionEnergyPerTick: digestionEnergyPerTickOf(mass),
    mouthful: mouthfulOf(mass),
  };
}
