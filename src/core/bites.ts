import { attitudeTowardsBoid, mayChaseBoids, type CueSource } from "./attitudes";
import type { WorldBounds } from "./bounds";
import { growFloat64, growInt32 } from "./buffers";
import { biteShareOf, TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { fillGut, type GutStores } from "./gut";
import type { NeighbourGrid } from "./neighbourGrid";
import { DEFAULT_SEED } from "./tunables";

/**
 * Cell size for the grid that finds Boids touching: as far apart as two default-sized Boids can be
 * while touching. Much finer than the Sight grid, since a flock packs many Boids into one Sight
 * cell and touching needs only the nearest few.
 */
export const CONTACT_CELL_SIZE = 2 * DEFAULT_SEED.size;
// Room for a few Bites a tick before the ledger first has to grow.
const MIN_LEDGER_CAPACITY = 16;

/** What a Bite reads and changes of the Boids that Bite: the core's per-Boid buffers. */
interface BiteEaters extends GutStores {
  readonly traits: Float64Array;
}

/** What Biting other Boids reads and changes of them: the core's per-Boid buffers. */
export interface BitingBoids extends CueSource, BiteEaters {
  readonly count: number;
  /** What a Bite drains: the Energy itself, not the Gut. */
  readonly energy: Float64Array;
  /** Each Boid's Eating Time left, which any Bite on it ends (ADR 0005). */
  readonly eatingTicksLeft: Float64Array;
  readonly species: Int32Array;
  readonly x: Float64Array;
  readonly y: Float64Array;
}

/**
 * The Bites made in one tick, written down as they are found and settled together, so that the
 * order Boids are visited in never changes who gets what. Reused across ticks to keep the hot path
 * allocation-free.
 */
export interface BiteLedger {
  /** How many Bites are written down; the arrays below hold them at indices 0 to count − 1. */
  count: number;
  biter: Int32Array;
  target: Int32Array;
  /** The strength of each Bite: the Energy it would drain from a target with no Toughness. */
  bite: Float64Array;
  /** The Toughness of each Bite's target, the same for every Bite on one target. */
  toughness: Float64Array;
  /** Per target: the strength of all its Bites together this tick. */
  totalByTarget: Float64Array;
  /** Per target: the Toughness its Bites together have to get past. */
  toughnessByTarget: Float64Array;
  /**
   * Per target: the fraction of each Bite's strength it drains, once Toughness and the Energy the
   * target has are taken off the total.
   */
  grantedByTarget: Float64Array;
}

export function createBiteLedger(): BiteLedger {
  return {
    count: 0,
    biter: new Int32Array(MIN_LEDGER_CAPACITY),
    target: new Int32Array(MIN_LEDGER_CAPACITY),
    bite: new Float64Array(MIN_LEDGER_CAPACITY),
    toughness: new Float64Array(MIN_LEDGER_CAPACITY),
    totalByTarget: new Float64Array(MIN_LEDGER_CAPACITY),
    toughnessByTarget: new Float64Array(MIN_LEDGER_CAPACITY),
    grantedByTarget: new Float64Array(MIN_LEDGER_CAPACITY),
  };
}

/**
 * The strength of Boid `biter`'s Bite: the Energy it drains each tick from a target of no Toughness.
 */
function biteOf(traits: Float64Array, biter: number): number {
  return traits[biter * TRAIT_COUNT + TRAIT_INDEX.bite] ?? 0;
}

/** Writes down that `biter` Bites `target`, of `toughness`, this tick with a Bite of strength `bite`. */
function recordBite(
  ledger: BiteLedger,
  biter: number,
  target: number,
  bite: number,
  toughness: number,
): void {
  if (!(bite > 0)) return;
  if (ledger.count === ledger.biter.length) {
    const capacity = ledger.count * 2;
    ledger.biter = growInt32(ledger.biter, capacity);
    ledger.target = growInt32(ledger.target, capacity);
    ledger.bite = growFloat64(ledger.bite, capacity);
    ledger.toughness = growFloat64(ledger.toughness, capacity);
  }
  ledger.biter[ledger.count] = biter;
  ledger.target[ledger.count] = target;
  ledger.bite[ledger.count] = bite;
  ledger.toughness[ledger.count] = toughness;
  ledger.count++;
}

/**
 * Settles every Bite written down, then clears the ledger. A target's Toughness comes off the
 * total of all the Bites on it this tick, not off each Bite: it drains max(0, total − Toughness),
 * and never more than the Energy it had. So a lone Bite no stronger than the Toughness drains
 * nothing, while a pack whose Bites each fall short still drains the target once their total
 * gets past it. Each Bite drains its share of that in proportion to its strength, whatever its
 * biter can hold, and its biter keeps what it drained, scaled by the carnivore end of its Diet's
 * curve, in its Gut as far as there is room (ADR 0005); the rest is lost.
 * `targetEnergy` holds the targets' Energy, the first `targetCount` of which can be Bitten.
 */
function settleBites(
  ledger: BiteLedger,
  targetEnergy: Float64Array,
  targetCount: number,
  biters: BiteEaters,
): void {
  if (ledger.count === 0) return;
  if (ledger.totalByTarget.length < targetCount) {
    ledger.totalByTarget = new Float64Array(targetCount);
    ledger.toughnessByTarget = new Float64Array(targetCount);
    ledger.grantedByTarget = new Float64Array(targetCount);
  }
  const { biter, target, bite, toughness, totalByTarget, toughnessByTarget, grantedByTarget } =
    ledger;
  totalByTarget.fill(0, 0, targetCount);
  for (let b = 0; b < ledger.count; b++) {
    const t = target[b] ?? 0;
    totalByTarget[t] = (totalByTarget[t] ?? 0) + (bite[b] ?? 0);
    toughnessByTarget[t] = toughness[b] ?? 0;
  }
  // Worked out for every target before any Energy moves, so a Boid's own Bites this tick don't
  // change how much can be drained from it.
  for (let t = 0; t < targetCount; t++) {
    const total = totalByTarget[t] ?? 0;
    if (total === 0) continue;
    const drain = Math.min(
      Math.max(0, total - (toughnessByTarget[t] ?? 0)),
      Math.max(0, targetEnergy[t] ?? 0),
    );
    grantedByTarget[t] = drain / total;
  }
  const { traits } = biters;
  for (let b = 0; b < ledger.count; b++) {
    const i = biter[b] ?? 0;
    const t = target[b] ?? 0;
    const drained = (bite[b] ?? 0) * (grantedByTarget[t] ?? 0);
    targetEnergy[t] = (targetEnergy[t] ?? 0) - drained;
    const diet = traits[i * TRAIT_COUNT + TRAIT_INDEX.diet] ?? 0;
    fillGut(biters, i, drained * biteShareOf(diet));
  }
  ledger.count = 0;
}

/**
 * Every Bite between Boids this tick. Two Boids of different Species whose bodies touch fight when
 * either's Attitude towards the other is to chase: each Bites the other, so a Boid that is Bitten
 * always Bites back with whatever Bite it has (a herbivore keeps none of the Energy, but can still
 * drain its biter). A Boid never Bites its own Species. Contact needs no Sight: a Boid
 * feels what touches it from behind. Any Bite on an eating Boid ends its Eating Time at once, even
 * one its Toughness absorbs, so it can flee; a Bite never holds its biter. Run after moving and
 * eating, on where Boids have got to; the approach Cue reads headings from the start of the tick,
 * as steering did. `grid` is the World's contact grid, with cells of CONTACT_CELL_SIZE.
 */
export function biteBoids(
  boids: BitingBoids,
  grid: NeighbourGrid,
  ledger: BiteLedger,
  bounds: WorldBounds,
): void {
  const { species, traits, x: xs, y: ys, eatingTicksLeft } = boids;
  // Every fight has a chaser in it, so only the Boids that may chase need to look for one.
  let chasers = 0;
  // The biggest Boid now alive sets how far apart two Boids can be and still touch.
  let largestSize = 0;
  for (let i = 0; i < boids.count; i++) {
    if (mayChaseBoids(traits, i)) chasers++;
    const size = traits[i * TRAIT_COUNT + TRAIT_INDEX.size] ?? 0;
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
    const size = traits[i * TRAIT_COUNT + TRAIT_INDEX.size] ?? 0;
    const candidates = grid.collectNear(x, y, size + largestSize, bounds.wraparound);
    for (let c = 0; c < candidates; c++) {
      const j = found[c] ?? 0;
      if (j === i || species[j] === species[i]) continue;
      // Two Boids that may both chase are one pair, looked at once from the lower index.
      if (j < i && mayChaseBoids(traits, j)) continue;
      const dx = bounds.offsetX((xs[j] ?? 0) - x);
      const dy = bounds.offsetY((ys[j] ?? 0) - y);
      const touching = size + (traits[j * TRAIT_COUNT + TRAIT_INDEX.size] ?? 0);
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
      const biteOfI = biteOf(traits, i);
      const biteOfJ = biteOf(traits, j);
      recordBite(ledger, i, j, biteOfI, traits[j * TRAIT_COUNT + TRAIT_INDEX.toughness] ?? 0);
      recordBite(ledger, j, i, biteOfJ, traits[i * TRAIT_COUNT + TRAIT_INDEX.toughness] ?? 0);
      // Setting it to 0 twice is the same as once, so the order Boids are visited in can't matter.
      if (biteOfI > 0) eatingTicksLeft[j] = 0;
      if (biteOfJ > 0) eatingTicksLeft[i] = 0;
    }
  }
  settleBites(ledger, boids.energy, boids.count, boids);
}
