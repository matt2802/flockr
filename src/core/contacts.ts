import { mayChaseBoids } from "./attitudes";
import type { BitingBoids } from "./bites";
import type { WorldBounds } from "./bounds";
import { growInt32 } from "./buffers";
import { CARCASS_EATING } from "./eating";
import { TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import type { NeighbourGrid } from "./neighbourGrid";
import { DEFAULT_SEED } from "./tunables";

/**
 * Cell size for the grid that finds Boids touching: as far apart as two default-sized Boids can be
 * while touching. Much finer than the Sight grid, since a flock packs many Boids into one Sight
 * cell and touching needs only the nearest few.
 */
export const CONTACT_CELL_SIZE = 2 * DEFAULT_SEED.size;
// Room for a few touching pairs a tick before the ledger first has to grow.
const MIN_LEDGER_CAPACITY = 16;

/** Pairs of Boids of different Species that touch this tick, each pair once, the lower index first. Reused across ticks. */
export interface ContactLedger {
  /** How many pairs are written down; the arrays below hold them at indices 0 to count − 1. */
  count: number;
  lower: Int32Array;
  higher: Int32Array;
}

export function createContactLedger(): ContactLedger {
  return {
    count: 0,
    lower: new Int32Array(MIN_LEDGER_CAPACITY),
    higher: new Int32Array(MIN_LEDGER_CAPACITY),
  };
}

/**
 * Whether Boid `i` searches for what it touches: every Bite has a Boid in it that may chase
 * Boids, and every Swallow a Boid that eats meat.
 */
function searchesForContact(traits: Float64Array, i: number): boolean {
  return mayChaseBoids(traits, i) || CARCASS_EATING.mayChase(traits, i);
}

function recordContact(ledger: ContactLedger, a: number, b: number): void {
  if (ledger.count === ledger.lower.length) {
    const capacity = ledger.count * 2;
    ledger.lower = growInt32(ledger.lower, capacity);
    ledger.higher = growInt32(ledger.higher, capacity);
  }
  ledger.lower[ledger.count] = a < b ? a : b;
  ledger.higher[ledger.count] = a < b ? b : a;
  ledger.count++;
}

/**
 * The one contact search a Tick makes, for Swallowing and Biting alike. Two Boids touch when their
 * bodies overlap, judged on where they are now and needing no Sight. It searches from every Boid
 * that may chase Boids (`mayChaseBoids`) or may swallow (`CARCASS_EATING.mayChase`), since only
 * they can Bite first or swallow. Two searchers are one pair, found from the lower index. Rebuilds
 * `grid`, with cells of CONTACT_CELL_SIZE, and leaves the pairs in `ledger`. Called in the hot
 * path; allocates nothing once the ledger has grown to fit.
 */
export function findContacts(
  boids: BitingBoids,
  grid: NeighbourGrid,
  ledger: ContactLedger,
  bounds: WorldBounds,
): void {
  const { species, traits, x: xs, y: ys } = boids;
  ledger.count = 0;
  let searchers = 0;
  // The biggest Boid now alive sets how far apart two Boids can be and still touch.
  let largestSize = 0;
  for (let i = 0; i < boids.count; i++) {
    if (searchesForContact(traits, i)) searchers++;
    const size = traits[i * TRAIT_COUNT + TRAIT_INDEX.size] ?? 0;
    if (size > largestSize) largestSize = size;
  }
  if (searchers === 0) return;
  grid.rebuild(xs, ys, boids.count);
  // Read after rebuilding, which may have replaced the buffer to fit more Boids.
  const found = grid.found;
  for (let i = 0; i < boids.count; i++) {
    if (!searchesForContact(traits, i)) continue;
    const x = xs[i] ?? 0;
    const y = ys[i] ?? 0;
    const size = traits[i * TRAIT_COUNT + TRAIT_INDEX.size] ?? 0;
    const candidates = grid.collectNear(x, y, size + largestSize, bounds.wraparound);
    for (let c = 0; c < candidates; c++) {
      const j = found[c] ?? 0;
      if (j === i || species[j] === species[i]) continue;
      if (j < i && searchesForContact(traits, j)) continue;
      const dx = bounds.offsetX((xs[j] ?? 0) - x);
      const dy = bounds.offsetY((ys[j] ?? 0) - y);
      const touching = size + (traits[j * TRAIT_COUNT + TRAIT_INDEX.size] ?? 0);
      if (dx * dx + dy * dy > touching * touching) continue;
      recordContact(ledger, i, j);
    }
  }
}
