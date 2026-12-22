import { attitudeTowardsBoid, mayChaseBoids, type CueSource } from "./attitudes";
import type { WorldBounds } from "./bounds";
import { growFloat64, growInt32 } from "./buffers";
import { TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { woundOf } from "./health";
import type { NeighbourGrid } from "./neighbourGrid";
import type { BiteTally } from "./tallies";
import { DEFAULT_SEED } from "./tunables";

/**
 * Cell size for the grid that finds Boids touching: as far apart as two default-sized Boids can be
 * while touching. Much finer than the Sight grid, since a flock packs many Boids into one Sight
 * cell and touching needs only the nearest few.
 */
export const CONTACT_CELL_SIZE = 2 * DEFAULT_SEED.size;
// Room for a few Bites a tick before the ledger first has to grow.
const MIN_LEDGER_CAPACITY = 16;

/** What Biting other Boids reads and changes of them: the core's per-Boid buffers. */
export interface BitingBoids extends CueSource {
  readonly count: number;
  readonly traits: Float64Array;
  /** What a Bite takes: Health, never Energy (ADR 0006). */
  readonly health: Float64Array;
  /** Each Boid's Eating Time left, which any Bite on it ends (ADR 0005). */
  readonly eatingTicksLeft: Float64Array;
  readonly species: Int32Array;
  readonly x: Float64Array;
  readonly y: Float64Array;
}

/**
 * The Bites made in one tick, written down as they are found and settled together once all are
 * known, so that who Bit whom on a tick can be read back whatever order Boids are visited in. They
 * stay written down for the rest of the tick, so that the killers of a Boid Bitten to Death can be
 * found (`settleDeaths`), and are cleared when the next tick's Biting starts. Reused across ticks to
 * keep the hot path allocation-free.
 */
export interface BiteLedger {
  /** How many Bites are written down; the arrays below hold them at indices 0 to count − 1. */
  count: number;
  biter: Int32Array;
  target: Int32Array;
  /** The Health each Bite takes from its target, once the target's Toughness has cut it. */
  wound: Float64Array;
}

export function createBiteLedger(): BiteLedger {
  return {
    count: 0,
    biter: new Int32Array(MIN_LEDGER_CAPACITY),
    target: new Int32Array(MIN_LEDGER_CAPACITY),
    wound: new Float64Array(MIN_LEDGER_CAPACITY),
  };
}

/** The strength of Boid `biter`'s Bite: the Health it takes each tick from a target of no Toughness. */
function biteOf(traits: Float64Array, biter: number): number {
  return traits[biter * TRAIT_COUNT + TRAIT_INDEX.bite] ?? 0;
}

/**
 * Writes down that `biter` Bites `target` this tick with a Bite of strength `bite`, cut by the
 * target's Toughness.
 */
function recordBite(
  ledger: BiteLedger,
  traits: Float64Array,
  biter: number,
  target: number,
  bite: number,
): void {
  if (!(bite > 0)) return;
  if (ledger.count === ledger.biter.length) {
    const capacity = ledger.count * 2;
    ledger.biter = growInt32(ledger.biter, capacity);
    ledger.target = growInt32(ledger.target, capacity);
    ledger.wound = growFloat64(ledger.wound, capacity);
  }
  ledger.biter[ledger.count] = biter;
  ledger.target[ledger.count] = target;
  ledger.wound[ledger.count] = woundOf(
    bite,
    traits[target * TRAIT_COUNT + TRAIT_INDEX.toughness] ?? 0,
  );
  ledger.count++;
}

/**
 * Takes every Bite written down off its target's Health. Toughness has
 * already cut each Bite by the same fraction, so Bites from several Boids add up and a pack can
 * kill what no lone biter can. No Energy moves: a biter feeds only by eating what it kills. A Boid
 * whose Health this brings to 0 dies of its wounds, and its killers eat it (`settleDeaths`).
 */
function settleBites(
  ledger: BiteLedger,
  traits: Float64Array,
  health: Float64Array,
  tally: BiteTally,
): void {
  const { biter, target, wound } = ledger;
  for (let b = 0; b < ledger.count; b++) {
    const t = target[b] ?? 0;
    health[t] = (health[t] ?? 0) - (wound[b] ?? 0);
    tally.strength += biteOf(traits, biter[b] ?? 0);
    tally.wounds += wound[b] ?? 0;
  }
  tally.bites += ledger.count;
}

/**
 * Every Bite between Boids this tick. Two Boids of different Species whose bodies touch fight when
 * either's Attitude towards the other is to chase: each Bites the other, so a Boid that is Bitten
 * always Bites back with whatever Bite it has, wounding its biter. A Bite takes Health and moves
 * no Energy (ADR 0006). A Boid never Bites its own Species. Contact needs no Sight: a Boid
 * feels what touches it from behind. Any Bite on an eating Boid ends its Eating Time at once, even
 * one its Toughness absorbs, so it can flee; a Bite never holds its biter. Run after moving and
 * eating, on where Boids have got to; the approach Cue reads headings from the start of the tick,
 * as steering did. `grid` is the World's contact grid, with cells of CONTACT_CELL_SIZE. Leaves this
 * tick's Bites written down in `ledger`, and counts them in `tally`.
 */
export function biteBoids(
  boids: BitingBoids,
  grid: NeighbourGrid,
  ledger: BiteLedger,
  bounds: WorldBounds,
  tally: BiteTally,
): void {
  const { species, traits, x: xs, y: ys, eatingTicksLeft } = boids;
  ledger.count = 0;
  // Every fight has a chaser in it, so only the Boids that may chase need to search for one.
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
      recordBite(ledger, traits, i, j, biteOfI);
      recordBite(ledger, traits, j, i, biteOfJ);
      // Setting it to 0 twice is the same as once, so the order Boids are visited in can't matter.
      if (biteOfI > 0 && (eatingTicksLeft[j] ?? 0) > 0) {
        eatingTicksLeft[j] = 0;
        tally.mealsInterrupted++;
      }
      if (biteOfJ > 0 && (eatingTicksLeft[i] ?? 0) > 0) {
        eatingTicksLeft[i] = 0;
        tally.mealsInterrupted++;
      }
    }
  }
  settleBites(ledger, traits, boids.health, tally);
}
