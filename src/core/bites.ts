import { attitudeTowardsBoid, mayChaseBoids, type CueSource } from "./attitudes";
import { TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { nearestOffset } from "./geometry";
import type { NeighbourGrid } from "./neighbourGrid";
import { DEFAULT_SEED } from "./tunables";

// Where each Trait Biting reads sits within a Boid's stretch of the Trait buffer.
const SIZE = TRAIT_INDEX.size;
const DIET = TRAIT_INDEX.diet;
const BITE = TRAIT_INDEX.bite;
const TOUGHNESS = TRAIT_INDEX.toughness;
/**
 * Cell size for the grid that finds Boids touching: as far apart as two default-sized Boids can be
 * while touching. Much finer than the Sight grid, since a flock packs many Boids into one Sight
 * cell and touching needs only the nearest few.
 */
export const CONTACT_CELL_SIZE = 2 * DEFAULT_SEED.size;
// Room for a few Bites a tick before the ledger first has to grow.
const MIN_LEDGER_CAPACITY = 16;

/** What a Bite reads and changes of the Boids that Bite: the core's per-Boid buffers. */
export interface BiteEaters {
  readonly traits: Float64Array;
  readonly energy: Float64Array;
}

/** What Biting other Boids reads and changes of them: the core's per-Boid buffers. */
export interface BitingBoids extends CueSource, BiteEaters {
  readonly count: number;
  readonly species: Int32Array;
  readonly x: Float64Array;
  readonly y: Float64Array;
}

/**
 * The Bites made in one tick, written down as they are found and settled together, so that the
 * order Boids are visited in never changes who gets what. Anything with Energy can be the target,
 * a Boid or a Carcass, each kind in a ledger of its own. Reused across ticks to keep the hot path
 * allocation-free.
 */
export interface BiteLedger {
  /** How many Bites are written down; the arrays below hold them at indices 0 to count − 1. */
  count: number;
  biter: Int32Array;
  target: Int32Array;
  /** The Energy each Bite would drain this tick, if its target has that much to give. */
  drain: Float64Array;
  /** Per target: the Energy all its Bites ask for, then the share of it they get. */
  share: Float64Array;
}

export function createBiteLedger(): BiteLedger {
  return {
    count: 0,
    biter: new Int32Array(MIN_LEDGER_CAPACITY),
    target: new Int32Array(MIN_LEDGER_CAPACITY),
    drain: new Float64Array(MIN_LEDGER_CAPACITY),
    share: new Float64Array(MIN_LEDGER_CAPACITY),
  };
}

/**
 * The Energy one Bite from Boid `biter` drains each tick from a target of `toughness`. Toughness
 * divides a Bite rather than subtracting from it, so that a pack of weak Bites still wears down a
 * tough target, just more slowly (each Bite keeps a share of its strength however tough the target).
 */
export function biteDrain(traits: Float64Array, biter: number, toughness: number): number {
  return (traits[biter * TRAIT_COUNT + BITE] ?? 0) / (1 + toughness);
}

/** Writes down that `biter` Bites `target` this tick, draining up to `drain` Energy from it. */
export function recordBite(ledger: BiteLedger, biter: number, target: number, drain: number): void {
  if (!(drain > 0)) return;
  if (ledger.count === ledger.biter.length) {
    const capacity = ledger.count * 2;
    ledger.biter = growInt32(ledger.biter, capacity);
    ledger.target = growInt32(ledger.target, capacity);
    ledger.drain = growFloat64(ledger.drain, capacity);
  }
  ledger.biter[ledger.count] = biter;
  ledger.target[ledger.count] = target;
  ledger.drain[ledger.count] = drain;
  ledger.count++;
}

/**
 * Settles every Bite written down, then clears the ledger. Each target loses what its Bites drain,
 * and they stack, but never more than the Energy it had: when they ask for more, each Bite gets
 * the same share of what is there. Each biter keeps what it drained, scaled by the carnivore end
 * of its Diet; the rest is lost. `targetEnergy` holds the targets' Energy, the first `targetCount`
 * of which can be Bitten.
 */
export function settleBites(
  ledger: BiteLedger,
  targetEnergy: Float64Array,
  targetCount: number,
  biters: BiteEaters,
): void {
  if (ledger.count === 0) return;
  if (ledger.share.length < targetCount) ledger.share = new Float64Array(targetCount);
  const { biter, target, drain, share } = ledger;
  share.fill(0, 0, targetCount);
  for (let b = 0; b < ledger.count; b++) {
    const t = target[b] ?? 0;
    share[t] = (share[t] ?? 0) + (drain[b] ?? 0);
  }
  // Worked out for every target before any Energy moves, so a Boid's own Bites this tick don't
  // change how much can be drained from it.
  for (let t = 0; t < targetCount; t++) {
    const asked = share[t] ?? 0;
    if (asked === 0) continue;
    const available = Math.max(0, targetEnergy[t] ?? 0);
    share[t] = asked > available ? available / asked : 1;
  }
  const { traits, energy } = biters;
  for (let b = 0; b < ledger.count; b++) {
    const i = biter[b] ?? 0;
    const t = target[b] ?? 0;
    const drained = (drain[b] ?? 0) * (share[t] ?? 0);
    targetEnergy[t] = (targetEnergy[t] ?? 0) - drained;
    energy[i] = (energy[i] ?? 0) + drained * (traits[i * TRAIT_COUNT + DIET] ?? 0);
  }
  ledger.count = 0;
}

/**
 * Every Bite between Boids this tick. Two Boids of different Species whose bodies touch fight when
 * either's Attitude towards the other is to chase: each Bites the other, so a Boid Bitten by an
 * attacker always Bites back with whatever Bite it has (a herbivore keeps none of the Energy, but
 * still drains its attacker). A Boid never Bites its own Species. Contact needs no Sight: a Boid
 * feels what touches it from behind. Run after moving, on where Boids have got to; the approach Cue
 * reads headings from the start of the tick, as steering did. `grid` is the World's contact grid,
 * with cells of CONTACT_CELL_SIZE.
 */
export function biteBoids(
  boids: BitingBoids,
  grid: NeighbourGrid,
  ledger: BiteLedger,
  width: number,
  height: number,
  wraparound: boolean,
): void {
  const { species, traits, x: xs, y: ys } = boids;
  // Every fight has a chaser in it, so only the Boids that may chase need to look for one.
  let chasers = 0;
  // The biggest Boid now alive sets how far apart two Boids can be and still touch.
  let largestSize = 0;
  for (let i = 0; i < boids.count; i++) {
    if (mayChaseBoids(traits, i)) chasers++;
    const size = traits[i * TRAIT_COUNT + SIZE] ?? 0;
    if (size > largestSize) largestSize = size;
  }
  if (chasers === 0) return;
  grid.rebuild(xs, ys, boids.count);
  // Read after rebuilding, which may have replaced the buffer to fit more Boids.
  const found = grid.found;
  for (let i = 0; i < boids.count; i++) {
    if (!mayChaseBoids(traits, i)) continue;
    const x = xs[i] ?? 0;
    const y = ys[i] ?? 0;
    const size = traits[i * TRAIT_COUNT + SIZE] ?? 0;
    const candidates = grid.collectNear(x, y, size + largestSize, wraparound);
    for (let c = 0; c < candidates; c++) {
      const j = found[c] ?? 0;
      if (j === i || species[j] === species[i]) continue;
      // Two Boids that may both chase are one pair, looked at once from the lower index.
      if (j < i && mayChaseBoids(traits, j)) continue;
      let dx = (xs[j] ?? 0) - x;
      let dy = (ys[j] ?? 0) - y;
      if (wraparound) {
        dx = nearestOffset(dx, width);
        dy = nearestOffset(dy, height);
      }
      const touching = size + (traits[j * TRAIT_COUNT + SIZE] ?? 0);
      const distanceSquared = dx * dx + dy * dy;
      // Two Boids exactly on top of each other have no direction between them to read Cues by.
      if (distanceSquared > touching * touching || distanceSquared === 0) continue;
      const distance = Math.sqrt(distanceSquared);
      if (
        attitudeTowardsBoid(boids, i, j, dx, dy, distance) <= 0 &&
        attitudeTowardsBoid(boids, j, i, -dx, -dy, distance) <= 0
      ) {
        continue;
      }
      recordBite(ledger, i, j, biteDrain(traits, i, traits[j * TRAIT_COUNT + TOUGHNESS] ?? 0));
      recordBite(ledger, j, i, biteDrain(traits, j, traits[i * TRAIT_COUNT + TOUGHNESS] ?? 0));
    }
  }
  settleBites(ledger, boids.energy, boids.count, boids);
}

function growInt32(buffer: Int32Array, capacity: number): Int32Array {
  const grown = new Int32Array(capacity);
  grown.set(buffer);
  return grown;
}

function growFloat64(buffer: Float64Array, capacity: number): Float64Array {
  const grown = new Float64Array(capacity);
  grown.set(buffer);
  return grown;
}
