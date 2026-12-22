import { growFloat64, growInt32 } from "./buffers";
import { fillGut, roomInGut, type GutStores } from "./gut";
import {
  EATING_TIME_MASS_EXPONENT,
  EATING_TIME_TICKS_PER_MASS,
  MOUTHFUL_ENERGY_PER_MASS,
} from "./tunables";

// Food and Carcasses are eaten in Mouthfuls, each of which holds its eater still for its Eating
// Time, both through Mass (ADR 0005). A Mouthful grows in proportion to Mass and Eating Time more
// slowly, so a big Boid takes in more per tick of eating but stands still longer each time.

// Room for a few Mouthfuls a tick before the ledger first has to grow.
const MIN_LEDGER_CAPACITY = 16;

/** The Energy of Food or Carcass a Boid of `mass` takes in a whole Mouthful. */
export function mouthfulOf(mass: number): number {
  return MOUTHFUL_ENERGY_PER_MASS * mass;
}

/** The ticks a whole Mouthful holds a Boid of `mass` still. */
export function eatingTicksOf(mass: number): number {
  return EATING_TIME_TICKS_PER_MASS * mass ** EATING_TIME_MASS_EXPONENT;
}

/** What eating in Mouthfuls reads and changes of the Boids: the core's per-Boid buffers. */
export interface MouthfulEaters extends GutStores {
  /**
   * The ticks each Boid's Eating Time still holds it still: 0 when it isn't eating. A Boid takes
   * no Mouthful while it is above 0, so it eats one thing at a time.
   */
  readonly eatingTicksLeft: Float64Array;
}

/**
 * The Mouthfuls asked for in one tick from one kind of thing (Food or Carcasses), written down as
 * they are found and settled together, so that the order Boids are visited in never changes who
 * gets what. Reused across ticks to keep the hot path allocation-free.
 */
export interface MouthfulLedger {
  /** How many Mouthfuls are written down; the arrays below hold them at indices 0 to count − 1. */
  count: number;
  eater: Int32Array;
  target: Int32Array;
  /** The Energy each eater asks to take from its target. */
  asked: Float64Array;
  /** The part of what it takes that each eater keeps, by its Diet. */
  share: Float64Array;
  /** Per target: the Energy all its eaters ask for together this tick. */
  askedByTarget: Float64Array;
}

export function createMouthfulLedger(): MouthfulLedger {
  return {
    count: 0,
    eater: new Int32Array(MIN_LEDGER_CAPACITY),
    target: new Int32Array(MIN_LEDGER_CAPACITY),
    asked: new Float64Array(MIN_LEDGER_CAPACITY),
    share: new Float64Array(MIN_LEDGER_CAPACITY),
    askedByTarget: new Float64Array(MIN_LEDGER_CAPACITY),
  };
}

/**
 * Writes down that Boid `i` takes a Mouthful from `target`, which holds `left` Energy, keeping
 * `share` of it by its Diet. The Mouthful is in proportion to its Mass, and no more than what is
 * left or what its Gut has room for once its Diet has scaled it. A Boid whose Gut is full takes
 * nothing. A Boid that keeps none of it (share 0) is limited by Mass and what is left alone.
 */
export function askForMouthful(
  ledger: MouthfulLedger,
  eaters: MouthfulEaters,
  i: number,
  target: number,
  left: number,
  share: number,
): void {
  const room = roomInGut(eaters, i);
  if (room <= 0) return;
  let asked = Math.min(mouthfulOf(eaters.mass[i] ?? 0), left);
  if (share > 0) asked = Math.min(asked, room / share);
  if (!(asked > 0)) return;
  if (ledger.count === ledger.eater.length) {
    const capacity = ledger.count * 2;
    ledger.eater = growInt32(ledger.eater, capacity);
    ledger.target = growInt32(ledger.target, capacity);
    ledger.asked = growFloat64(ledger.asked, capacity);
    ledger.share = growFloat64(ledger.share, capacity);
  }
  ledger.eater[ledger.count] = i;
  ledger.target[ledger.count] = target;
  ledger.asked[ledger.count] = asked;
  ledger.share[ledger.count] = share;
  ledger.count++;
}

/**
 * Settles every Mouthful written down, then clears the ledger. When a target's eaters ask for more
 * than it holds, what it holds is shared in proportion to what they asked. Each eater's Mouthful
 * goes into its Gut, scaled by its Diet, and holds it still for its Eating Time, or for the part of
 * it that its Mouthful is of a whole one. `targetEnergy` holds the targets' Energy, the first
 * `targetCount` of which can be eaten.
 */
export function settleMouthfuls(
  ledger: MouthfulLedger,
  targetEnergy: Float64Array,
  targetCount: number,
  eaters: MouthfulEaters,
): void {
  if (ledger.count === 0) return;
  if (ledger.askedByTarget.length < targetCount) {
    ledger.askedByTarget = new Float64Array(targetCount);
  }
  const { eater, target, asked, share, askedByTarget } = ledger;
  for (let m = 0; m < ledger.count; m++) askedByTarget[target[m] ?? 0] = 0;
  for (let m = 0; m < ledger.count; m++) {
    const t = target[m] ?? 0;
    askedByTarget[t] = (askedByTarget[t] ?? 0) + (asked[m] ?? 0);
  }
  const { eatingTicksLeft, mass } = eaters;
  for (let m = 0; m < ledger.count; m++) {
    const t = target[m] ?? 0;
    // Worked out from the Energy the target held before this tick's Mouthfuls, so every eater of it
    // gets the same fraction of what it asked, whatever order they come in.
    const total = askedByTarget[t] ?? 0;
    const held = targetEnergy[t] ?? 0;
    const granted = total > held ? held / total : 1;
    const taken = (asked[m] ?? 0) * granted;
    const i = eater[m] ?? 0;
    fillGut(eaters, i, taken * (share[m] ?? 0));
    const boidMass = mass[i] ?? 0;
    eatingTicksLeft[i] = (eatingTicksOf(boidMass) * taken) / mouthfulOf(boidMass);
  }
  // Taken off once every eater's share is known.
  for (let m = 0; m < ledger.count; m++) {
    const t = target[m] ?? 0;
    const total = askedByTarget[t] ?? 0;
    if (total === 0) continue;
    targetEnergy[t] = Math.max(0, (targetEnergy[t] ?? 0) - total);
    askedByTarget[t] = 0;
  }
  ledger.count = 0;
}
