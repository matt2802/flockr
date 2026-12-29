import { attitudeTowardsBoid, type CueSource } from "./attitudes";
import { growFloat64, growInt32 } from "./buffers";
import type { ContactLedger } from "./contacts";
import { endEatingTime, type EatingTimes } from "./eating";
import { woundOf } from "./health";
import type { BiteTally } from "./tallies";

// Room for a few Bites a tick before the ledger first has to grow.
const MIN_LEDGER_CAPACITY = 16;
// Room for a few Boids Bitten to Death a tick before their record first has to grow.
const MIN_BITTEN_TO_DEATH_CAPACITY = 4;

/**
 * What Biting other Boids reads and changes of them: the core's per-Boid buffers, with each Boid's
 * Eating Time, which any Bite on it ends (ADR 0005).
 */
export interface BitingBoids extends CueSource, EatingTimes {
  readonly count: number;
  readonly traits: Float64Array;
  /** Each Boid's Bite and Toughness, as its Ratings give them (`PhysiqueCache`). */
  readonly bite: Float64Array;
  readonly toughness: Float64Array;
  /** What a Bite takes: Health, never Energy (ADR 0006). */
  readonly health: Float64Array;
  /** 1 for each Boid Bitten this tick, cleared when the next tick's Biting starts. */
  readonly bitten: Uint8Array;
  /** 1 for each Boid swallowed this tick, which Bites nothing and is Bitten by nothing. */
  readonly swallowed: Uint8Array;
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
  /**
   * How many Boids Bitten this tick have died and been removed, a swallowed Boid counting as one:
   * where each was and its Species, at indices 0 to bittenToDeathCount − 1. Its `bitten` flag goes
   * with it, so this record stands in for it until the next tick's Biting starts, and that tick's
   * steering still alarms the flockmates that saw it (`recordBittenToDeath`).
   */
  bittenToDeathCount: number;
  bittenToDeathX: Float64Array;
  bittenToDeathY: Float64Array;
  bittenToDeathSpecies: Int32Array;
}

export function createBiteLedger(): BiteLedger {
  return {
    count: 0,
    biter: new Int32Array(MIN_LEDGER_CAPACITY),
    target: new Int32Array(MIN_LEDGER_CAPACITY),
    wound: new Float64Array(MIN_LEDGER_CAPACITY),
    bittenToDeathCount: 0,
    bittenToDeathX: new Float64Array(MIN_BITTEN_TO_DEATH_CAPACITY),
    bittenToDeathY: new Float64Array(MIN_BITTEN_TO_DEATH_CAPACITY),
    bittenToDeathSpecies: new Int32Array(MIN_BITTEN_TO_DEATH_CAPACITY),
  };
}

/**
 * Writes down that a Boid of `speciesId` Bitten this tick died at (x, y) and is being removed, so
 * the next tick's steering can alarm its flockmates as if it were still there, Bitten.
 */
export function recordBittenToDeath(
  ledger: BiteLedger,
  x: number,
  y: number,
  speciesId: number,
): void {
  const n = ledger.bittenToDeathCount;
  if (n === ledger.bittenToDeathX.length) {
    const capacity = n * 2;
    ledger.bittenToDeathX = growFloat64(ledger.bittenToDeathX, capacity);
    ledger.bittenToDeathY = growFloat64(ledger.bittenToDeathY, capacity);
    ledger.bittenToDeathSpecies = growInt32(ledger.bittenToDeathSpecies, capacity);
  }
  ledger.bittenToDeathX[n] = x;
  ledger.bittenToDeathY[n] = y;
  ledger.bittenToDeathSpecies[n] = speciesId;
  ledger.bittenToDeathCount = n + 1;
}

/**
 * Writes down that `biter` Bites `target` this tick with a Bite of strength `bite`, cut by the
 * target's Toughness, from each Boid's `toughness`.
 */
function recordBite(
  ledger: BiteLedger,
  toughness: Float64Array,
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
  ledger.wound[ledger.count] = woundOf(bite, toughness[target] ?? 0);
  ledger.count++;
}

/**
 * Takes every Bite written down off its target's Health, and flags its target Bitten. Toughness has
 * already cut each Bite by the same fraction, so Bites from several Boids add up and a pack can
 * kill what no lone biter can. No Energy moves: a biter feeds only by eating what it kills. A Boid
 * whose Health this brings to 0 dies of its wounds, and its killers eat it (`settleDeaths`).
 */
function settleBites(
  ledger: BiteLedger,
  bites: Float64Array,
  health: Float64Array,
  bitten: Uint8Array,
  tally: BiteTally,
): void {
  const { biter, target, wound } = ledger;
  for (let b = 0; b < ledger.count; b++) {
    const t = target[b] ?? 0;
    health[t] = (health[t] ?? 0) - (wound[b] ?? 0);
    bitten[t] = 1;
    tally.strength += bites[biter[b] ?? 0] ?? 0;
    tally.wounds += wound[b] ?? 0;
  }
  tally.bites += ledger.count;
}

/**
 * Every Bite between Boids this tick, from the pairs touching (`findContacts`). Two Boids of
 * different Species that touch fight when either's Attitude towards the other is to chase: each
 * Bites the other, so a Boid that is Bitten always Bites back with whatever Bite it has, wounding
 * its biter. A Bite takes Health and moves no Energy (ADR 0006). A Boid never Bites its own
 * Species. Contact needs no Sight: a Boid feels what touches it from behind. A Boid swallowed this
 * tick fights no one, so it never Bites back. Any Bite on an eating Boid ends its Eating Time at
 * once, even one its Toughness absorbs, so it can flee; a Bite never holds its biter. Leaves this
 * tick's Bites written down in `ledger`, and counts them in `tally`. Flags every Boid Bitten this
 * tick, after clearing last tick's flags and its record of Boids Bitten to Death.
 */
export function biteBoids(
  boids: BitingBoids,
  contacts: ContactLedger,
  ledger: BiteLedger,
  tally: BiteTally,
): void {
  const { bite: bites, toughness, swallowed } = boids;
  ledger.count = 0;
  ledger.bittenToDeathCount = 0;
  boids.bitten.fill(0, 0, boids.count);
  const { lower, higher } = contacts;
  for (let p = 0; p < contacts.count; p++) {
    const i = lower[p] ?? 0;
    const j = higher[p] ?? 0;
    if (swallowed[i] === 1 || swallowed[j] === 1) continue;
    if (attitudeTowardsBoid(boids, i, j) <= 0 && attitudeTowardsBoid(boids, j, i) <= 0) continue;
    // Each Bite's strength: the Health it takes each tick from a target of no Toughness.
    const biteOfI = bites[i] ?? 0;
    const biteOfJ = bites[j] ?? 0;
    recordBite(ledger, toughness, i, j, biteOfI);
    recordBite(ledger, toughness, j, i, biteOfJ);
    // Ending it twice is the same as once, so the order pairs are visited in can't matter.
    if (biteOfI > 0 && endEatingTime(boids, j)) tally.mealsInterrupted++;
    if (biteOfJ > 0 && endEatingTime(boids, i)) tally.mealsInterrupted++;
  }
  settleBites(ledger, bites, boids.health, boids.bitten, tally);
}
