import { energyCapacityOf, gutCapacityOf, mouthfulOf } from "./mass";
import type { RunningTallies } from "./tallies";

// Everything a Boid eats goes into its Gut, and Digestion turns it into Energy, both at rates set
// by laws through Mass (ADR 0005).

// Digestion can leave a Gut's room a hair short of what it is asked to take through rounding; that
// much short still counts as room for it.
const ROOM_ROUNDING = 1e-9;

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
 * The one rule for what fits (ADR 0005, amended): whether Boid i's Gut has room for all of
 * `taken`, as taken, before its Diet scales it, allowing for rounding. A Mouthful asks it of a
 * whole Mouthful, a Swallow of the swallowed Boid's whole worth, a drink of the drink.
 */
export function hasRoomFor(boids: GutStores, i: number, taken: number): boolean {
  return taken <= roomInGut(boids, i) * (1 + ROOM_ROUNDING);
}

/**
 * Sated: no room for a whole Mouthful, `hasRoomFor(boids, i, mouthfulOf(mass))` false, whatever
 * the Boid eats. The same test a Mouthful asks, so a Boid either takes Mouthfuls or is Sated.
 * Read for snapshots.
 */
export function isSated(boids: GutStores, i: number): boolean {
  return !hasRoomFor(boids, i, mouthfulOf(boids.mass[i] ?? 0));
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
 * full and wastes nothing; Gestation holding a well-fed Boid back from reproducing gets it there.
 * Counts in `tally` the Boids whose capacity held their Digestion back, whether it stopped it or
 * cut it to the room left: Upkeep is spent after Digestion, so a Boid banked at its capacity starts
 * each tick a little under it. Called in the hot path; allocates nothing.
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
    const digestible = Math.min(held, digestionEnergyPerTick[i] ?? 0);
    if (room < digestible) paused++;
    if (room <= 0) continue;
    const moved = Math.min(digestible, room);
    gut[i] = held - moved;
    energy[i] = current + moved;
  }
  tally.digestionPaused += paused;
}
