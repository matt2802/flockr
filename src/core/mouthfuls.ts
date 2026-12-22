import { growFloat64, growInt32 } from "./buffers";
import { carcassShareOf, foodShareOf } from "./genome";
import { fillGut, roomInGut, type GutStores } from "./gut";
import { eatingTicksOf, mouthfulOf } from "./mass";
import type { MouthfulTally } from "./tallies";

// Food and Carcasses are eaten in Mouthfuls, each of which holds its eater still for its Eating
// Time, both laws through Mass (ADR 0005).

// Room for a few Mouthfuls a tick before the ledger first has to grow.
const MIN_LEDGER_CAPACITY = 16;
// Digestion can leave a Gut's room a hair short of a whole Mouthful through rounding; that much
// short still counts as room for it.
const ROOM_ROUNDING = 1e-9;

/** What eating in Mouthfuls reads and changes of the Boids: the core's per-Boid buffers. */
export interface MouthfulEaters extends GutStores {
  /**
   * The ticks each Boid's Eating Time still holds it still: 0 when it isn't eating. A Boid takes
   * no Mouthful while it is above 0, so it eats one thing at a time.
   */
  readonly eatingTicksLeft: Float64Array;
  /**
   * The Food Richness of the Food each Boid is eating, or 0 while it eats a Carcass or its kill,
   * which have none. Written with each Mouthful, so it holds even once that Food is all eaten, and
   * read only while the Boid's Eating Time holds it.
   */
  readonly eatingFoodRichness: Float64Array;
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
 * `share` of it by its Diet: as much as `mouthfulAskedOf` allows.
 */
export function askForMouthful(
  ledger: MouthfulLedger,
  eaters: MouthfulEaters,
  i: number,
  target: number,
  left: number,
  share: number,
): void {
  const asked = mouthfulAskedOf(eaters, i, left, share);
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
 * Boid `i` swallows a Mouthful of `taken` Energy, keeping `share` of it by its Diet: what it keeps
 * goes into its Gut, and it is held still for its Eating Time, or for the part of it that its
 * Mouthful is of a whole one (ADR 0005). `foodRichness` is the Food Richness of the Food it is
 * eating, or 0 for a Carcass or a kill.
 */
export function swallow(
  eaters: MouthfulEaters,
  i: number,
  taken: number,
  share: number,
  foodRichness: number,
  tally: MouthfulTally,
): void {
  tally.mouthfuls++;
  tally.taken += taken;
  tally.kept += fillGut(eaters, i, taken * share);
  const mass = eaters.mass[i] ?? 0;
  eaters.eatingTicksLeft[i] = (eatingTicksOf(mass) * taken) / mouthfulOf(mass);
  eaters.eatingFoodRichness[i] = foodRichness;
}

/**
 * The most Energy of a target holding `left` that Boid `i` takes in a Mouthful, keeping `share` of
 * it by its Diet: a whole Mouthful, in proportion to its Mass, or what is left if that is less.
 * Nothing unless its Gut has room for all it would keep of a whole Mouthful, so a sated Boid stops
 * eating, free to flock or flee, until Digestion has made that room (ADR 0005). A Boid that keeps
 * none of it (share 0) needs only some room.
 */
export function mouthfulAskedOf(
  eaters: MouthfulEaters,
  i: number,
  left: number,
  share: number,
): number {
  if (!hasRoomForMouthful(eaters, i, share)) return 0;
  return Math.min(mouthfulOf(eaters.mass[i] ?? 0), left);
}

/**
 * Whether Boid `i`'s Gut has room for all it would keep, by `share`, of a whole Mouthful, allowing
 * for rounding. A Boid that keeps none of it (share 0) needs only some room.
 */
function hasRoomForMouthful(eaters: GutStores, i: number, share: number): boolean {
  const room = roomInGut(eaters, i);
  if (room <= 0) return false;
  return mouthfulOf(eaters.mass[i] ?? 0) * share <= room * (1 + ROOM_ROUNDING);
}

/**
 * Whether Boid `i`, of this `diet`, is Sated: its Gut has no room for what it would keep of a whole
 * Mouthful of what it keeps the most of, Food or Carcasses, so it takes no Mouthful of that.
 */
export function isSated(eaters: GutStores, i: number, diet: number): boolean {
  return !hasRoomForMouthful(eaters, i, Math.max(foodShareOf(diet), carcassShareOf(diet)));
}

/**
 * Settles every Mouthful written down, then clears the ledger. When a target's eaters ask for more
 * than it holds, what it holds is shared in proportion to what they asked. Each eater's Mouthful
 * goes into its Gut, scaled by its Diet, and holds it still for its Eating Time, or for the part of
 * it that its Mouthful is of a whole one. `targetEnergy` holds the targets' Energy, the first
 * `targetCount` of which can be eaten, and `targetFoodRichness` their Food Richness when they are
 * Food (null for Carcasses). Each is written down in `tally`.
 */
export function settleMouthfuls(
  ledger: MouthfulLedger,
  targetEnergy: Float64Array,
  targetFoodRichness: Float64Array | null,
  targetCount: number,
  eaters: MouthfulEaters,
  tally: MouthfulTally,
): void {
  if (ledger.count === 0) return;
  if (ledger.askedByTarget.length < targetCount) {
    // Doubling, like the other ledgers, so a growing Food supply reallocates only now and then.
    ledger.askedByTarget = new Float64Array(Math.max(targetCount, ledger.askedByTarget.length * 2));
  }
  const { eater, target, asked, share, askedByTarget } = ledger;
  for (let m = 0; m < ledger.count; m++) askedByTarget[target[m] ?? 0] = 0;
  for (let m = 0; m < ledger.count; m++) {
    const t = target[m] ?? 0;
    askedByTarget[t] = (askedByTarget[t] ?? 0) + (asked[m] ?? 0);
  }
  for (let m = 0; m < ledger.count; m++) {
    const t = target[m] ?? 0;
    // Worked out from the Energy the target held before this tick's Mouthfuls, so every eater of it
    // gets the same fraction of what it asked, whatever order they come in.
    const total = askedByTarget[t] ?? 0;
    const held = targetEnergy[t] ?? 0;
    const granted = total > held ? held / total : 1;
    const taken = (asked[m] ?? 0) * granted;
    const foodRichness = targetFoodRichness ? (targetFoodRichness[t] ?? 0) : 0;
    swallow(eaters, eater[m] ?? 0, taken, share[m] ?? 0, foodRichness, tally);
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
