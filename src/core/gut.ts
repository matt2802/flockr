import { energyCapacityOf, gutCapacityOf } from "./mass";
import type { RunningTallies } from "./tallies";

// Everything a Boid eats goes into its Gut, and Digestion turns it into Energy, both at rates set
// by laws through Mass (ADR 0005).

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
  /** How much each Boid digests per tick, from the per-Boid cache (`MassLawCache`). */
  readonly digestionEnergyPerTick: Float64Array;
}

/**
 * Moves Energy from every Boid's Gut into its Energy, at no more than its Digestion rate and never
 * past its Energy Capacity. So Digestion pauses while a Boid is at its capacity, and its Gut stays
 * full and wastes nothing; in play a Boid reproduces before it gets there, so this rarely happens.
 * Counts in `tally` the Boids it paused for. Called in the hot path; allocates nothing.
 */
export function digest(
  boids: DigestingBoids,
  tally: Pick<RunningTallies, "digestionPaused">,
): void {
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
  tally.digestionPaused += paused;
}
