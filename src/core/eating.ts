import type { BiteLedger } from "./bites";
import type { WorldBounds } from "./bounds";
import { growFloat64, growInt32 } from "./buffers";
import type { CarcassSupply } from "./carcasses";
import { carcassShareOf, TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { fillGut, roomInGut, type GutStores } from "./gut";
import { eatingTicksOf, mouthfulOf } from "./mass";
import { tallyFoodKept, tallyMeatKept, type FoodWebTally, type MouthfulTally } from "./tallies";

// The eating module. Food and Carcasses are eaten in Mouthfuls, each of which holds its eater still
// for its Eating Time, both laws through Mass (ADR 0005). Eating either is one process, `eat`; each
// supplies only what differs as a `TargetSource`. A kill is a Carcass its killers eat at once,
// `eatKill`, by the same rule for who may eat and sharing it by their Bites (ADR 0006). Every
// Mouthful is written down in its Tally here.
//
// Eating Time is owned here too, and only changed here: a Mouthful starts it, `holdForTick` counts
// it down as Boids move, and `endEatingTime` ends it when a Bite lands. Other mechanics ask
// `isHeld` whether it holds a Boid now, and `wasHeldThisTick` whether it held one still this tick.

// Room for a few Mouthfuls a tick before the ledger first has to grow.
const MIN_LEDGER_CAPACITY = 16;
// Digestion can leave a Gut's room a hair short of a whole Mouthful through rounding; that much
// short still counts as room for it.
const ROOM_ROUNDING = 1e-9;

/** Each Boid's Eating Time: the core's per-Boid buffers that only this module changes. */
export interface EatingTimes {
  /**
   * The ticks each Boid's Eating Time still holds it still: 0 when it isn't eating. A Boid takes
   * no Mouthful while it is above 0, so it eats one thing at a time.
   */
  readonly eatingTicksLeft: Float64Array;
  /**
   * 1 for each Boid its Eating Time held still this tick, so it didn't move and pays nothing for
   * moving; 0 for the rest. Kept apart from `eatingTicksLeft`, which the same tick may count down
   * to 0 or a Bite may end, though the Boid still stood still.
   */
  readonly stoodStill: Uint8Array;
}

/** Whether Boid `i`'s Eating Time holds it now: it is eating, so it neither turns nor moves. */
export function isHeld(times: EatingTimes, i: number): boolean {
  return (times.eatingTicksLeft[i] ?? 0) > 0;
}

/**
 * Whether Boid `i`'s Eating Time holds it still for this tick, counting a tick of it off if so
 * (ADR 0005). Part of a tick left still holds it for the whole tick, so it may take its next
 * Mouthful this tick, from where it stands. Called once a tick for every Boid, as it moves.
 */
export function holdForTick(times: EatingTimes, i: number): boolean {
  const { eatingTicksLeft, stoodStill } = times;
  const eatingTicks = eatingTicksLeft[i] ?? 0;
  if (eatingTicks > 0) {
    eatingTicksLeft[i] = Math.max(0, eatingTicks - 1);
    stoodStill[i] = 1;
    return true;
  }
  stoodStill[i] = 0;
  return false;
}

/** Whether Boid `i`'s Eating Time held it still this tick (`holdForTick`), so it didn't move. */
export function wasHeldThisTick(times: EatingTimes, i: number): boolean {
  return times.stoodStill[i] === 1;
}

/**
 * A Bite on Boid `i` ends its Eating Time at once, so it can flee next tick (ADR 0005). Returns
 * whether it was eating; ending it twice is the same as once.
 */
export function endEatingTime(times: EatingTimes, i: number): boolean {
  if (!isHeld(times, i)) return false;
  times.eatingTicksLeft[i] = 0;
  return true;
}

/** What eating in Mouthfuls reads and changes of the Boids: the core's per-Boid buffers. */
export interface MouthfulEaters extends GutStores, EatingTimes {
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
  /** What each eater takes its Mouthful from, a Food or a Carcass; unused for a kill. */
  target: Int32Array;
  /**
   * For a kill, each eater's Bite on it, by its index in the Bite ledger, since that Bite sets the
   * eater's share of the kill (`settleKill`); unused for Food and Carcasses.
   */
  bite: Int32Array;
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
    bite: new Int32Array(MIN_LEDGER_CAPACITY),
    asked: new Float64Array(MIN_LEDGER_CAPACITY),
    share: new Float64Array(MIN_LEDGER_CAPACITY),
    askedByTarget: new Float64Array(MIN_LEDGER_CAPACITY),
  };
}

/**
 * Writes down that Boid `i` takes a Mouthful of something holding `left` Energy, keeping `share` of
 * it by its Diet: as much as `mouthfulAskedOf` allows. Returns where in the ledger it is written,
 * for the caller to write down what it is taken from, or -1 if the Boid takes none.
 */
function askForMouthful(
  ledger: MouthfulLedger,
  eaters: MouthfulEaters,
  i: number,
  left: number,
  share: number,
): number {
  const asked = mouthfulAskedOf(eaters, i, left, share);
  if (!(asked > 0)) return -1;
  if (ledger.count === ledger.eater.length) {
    const capacity = ledger.count * 2;
    ledger.eater = growInt32(ledger.eater, capacity);
    ledger.target = growInt32(ledger.target, capacity);
    ledger.bite = growInt32(ledger.bite, capacity);
    ledger.asked = growFloat64(ledger.asked, capacity);
    ledger.share = growFloat64(ledger.share, capacity);
  }
  const m = ledger.count++;
  ledger.eater[m] = i;
  ledger.asked[m] = asked;
  ledger.share[m] = share;
  return m;
}

/**
 * Boid `i` swallows a Mouthful of `taken` Energy, keeping `share` of it by its Diet: what it keeps
 * goes into its Gut, and it is held still for its Eating Time, or for the part of it that its
 * Mouthful is of a whole one (ADR 0005). `foodRichness` is the Food Richness of the Food it is
 * eating, or 0 for a Carcass or a kill. Returns what it kept.
 */
function swallow(
  eaters: MouthfulEaters,
  i: number,
  taken: number,
  share: number,
  foodRichness: number,
  tally: MouthfulTally,
): number {
  tally.mouthfuls++;
  tally.taken += taken;
  const kept = fillGut(eaters, i, taken * share);
  tally.kept += kept;
  const mass = eaters.mass[i] ?? 0;
  eaters.eatingTicksLeft[i] = (eatingTicksOf(mass) * taken) / mouthfulOf(mass);
  eaters.eatingFoodRichness[i] = foodRichness;
  return kept;
}

/**
 * The most Energy of a target holding `left` that Boid `i` takes in a Mouthful, keeping `share` of
 * it by its Diet: a whole Mouthful, in proportion to its Mass, or what is left if that is less.
 * Nothing unless its Gut has room for all it would keep of a whole Mouthful, so a sated Boid stops
 * eating, free to flock or flee, until Digestion has made that room (ADR 0005). A Boid that keeps
 * none of it (share 0) needs only some room.
 */
function mouthfulAskedOf(eaters: MouthfulEaters, i: number, left: number, share: number): number {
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
 * Whether Boid `i` is Sated, by the rule it takes a Mouthful by: of every kind of target in
 * `sources` that its Attitude lets it eat, its Gut has no room for what it would keep, by its Diet,
 * of a whole Mouthful, so it takes a Mouthful of none of them until Digestion has made room. A Boid
 * whose Attitudes let it eat none of them is never Sated: whatever its Gut holds, it isn't what
 * keeps the Boid from eating. Read for snapshots, not in the hot path.
 */
export function isSated(
  eaters: Eaters,
  i: number,
  sources: readonly Pick<TargetSource<Targets>, "attitudeTrait" | "shareOf">[],
): boolean {
  const diet = eaters.traits[i * TRAIT_COUNT + TRAIT_INDEX.diet] ?? 0;
  let eatsAny = false;
  for (const source of sources) {
    if (!chases(eaters, i, source.attitudeTrait)) continue;
    eatsAny = true;
    if (hasRoomForMouthful(eaters, i, source.shareOf(diet))) return false;
  }
  return eatsAny;
}

/**
 * Settles every Mouthful written down, then clears the ledger. When a target's eaters ask for more
 * than it holds, what it holds is shared in proportion to what they asked. Each eater's Mouthful
 * goes into its Gut, scaled by its Diet, and holds it still for its Eating Time, or for the part of
 * it that its Mouthful is of a whole one. `targetEnergy` holds the targets' Energy, the first
 * `targetCount` of which can be eaten, and `targetFoodRichness` their Food Richness when they are
 * Food (null for Carcasses), `targetSpecies` the Species of Carcasses and `targetKilledBy` the
 * Species that killed them (both null for Food). Each is written down in `tally`, and what it kept
 * in the eater's row of `web`: as eating its kill if its Species killed the Carcass.
 */
function settleMouthfuls(
  ledger: MouthfulLedger,
  targetEnergy: Float64Array,
  targetFoodRichness: Float64Array | null,
  targetSpecies: Int32Array | null,
  targetKilledBy: Int32Array | null,
  targetCount: number,
  eaters: Eaters,
  tally: MouthfulTally,
  web: FoodWebTally,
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
    const eaterIndex = eater[m] ?? 0;
    const kept = swallow(eaters, eaterIndex, taken, share[m] ?? 0, foodRichness, tally);
    const eaterSpecies = eaters.species[eaterIndex] ?? 0;
    if (targetSpecies) {
      const ownKill = targetKilledBy !== null && targetKilledBy[t] === eaterSpecies;
      tallyMeatKept(web, eaterSpecies, targetSpecies[t] ?? 0, kept, ownKill);
    } else tallyFoodKept(web, eaterSpecies, kept);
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

/** What eating reads and changes of the Boids: the core's per-Boid buffers. */
export interface Eaters extends MouthfulEaters {
  readonly count: number;
  readonly traits: Float64Array;
  readonly species: Int32Array;
  readonly x: Float64Array;
  readonly y: Float64Array;
}

/** Things Boids eat in Mouthfuls, held in parallel typed arrays at indices 0 to count − 1. */
export interface Targets {
  readonly count: number;
  /** The Energy each still holds. */
  readonly energy: Float64Array;
  /** The Mouthfuls Boids take of them this tick, shared out once all are known. */
  readonly mouthfuls: MouthfulLedger;
}

/**
 * What one kind of target supplies to eating: only what differs between Food and Carcasses. Each is
 * a constant beside its supply, so eating allocates nothing to use one.
 */
export interface TargetSource<Supply extends Targets> {
  /** The Trait that sets a Boid's Attitude towards these targets: it eats them only if it chases. */
  readonly attitudeTrait: number;
  /** The part of what it takes that a Boid of `diet` keeps: one end of its Diet's curve. */
  readonly shareOf: (diet: number) => number;
  /**
   * The target that a Boid of Species `species` and of `size` at (x, y) can reach and eats, since
   * it eats one thing at a time: the nearest it touches, the first found if two are as near; -1 if
   * none. Each kind of target says whether the eater's Species rules any out. The targets are
   * indexed this tick.
   */
  nearestReached(
    supply: Supply,
    x: number,
    y: number,
    size: number,
    species: number,
    bounds: WorldBounds,
  ): number;
  /** Each target's Food Richness, for targets that have one. */
  foodRichnessOf?(supply: Supply): Float64Array;
  /** The Species each target was a Boid of, for targets that were: Carcasses. */
  speciesOf?(supply: Supply): Int32Array;
  /**
   * The Species that killed each target, or `NO_KILLERS`, for targets that were Boids: its
   * Mouthfuls of them are tallied as eating its kill.
   */
  killedByOf?(supply: Supply): Int32Array;
  /** What happens to targets eaten to nothing, once this tick's Mouthfuls are settled, if anything. */
  afterEating?(supply: Supply): void;
}

/**
 * Who eats Carcasses and what they keep of them: a Boid whose Attitude towards Carcasses is to
 * chase, keeping the carnivore end of its Diet's curve. A kill is eaten as a Carcass by this same
 * rule (ADR 0006), so `CARCASS_SOURCE` and `eatKill` both take it from here.
 */
export const CARCASS_EATING: Pick<TargetSource<CarcassSupply>, "attitudeTrait" | "shareOf"> = {
  attitudeTrait: TRAIT_INDEX.carcassAttitude,
  shareOf: carcassShareOf,
};

/**
 * Whether Boid `i` may start eating a target whose Attitude is set by `attitudeTrait`: like a
 * Bite, eating needs a chasing Attitude, so a Boid that ignores or flees a kind of target never
 * eats it, and it isn't already eating, since a Boid eats one thing at a time. The one rule for
 * every target, a kill included (ADR 0006), so a herbivore that kills in self-defence moves on.
 */
function mayEat(eaters: Eaters, i: number, attitudeTrait: number): boolean {
  return !isHeld(eaters, i) && chases(eaters, i, attitudeTrait);
}

/** Whether Boid `i`'s Attitude set by `attitudeTrait` is to chase. */
function chases(eaters: Eaters, i: number, attitudeTrait: number): boolean {
  return (eaters.traits[i * TRAIT_COUNT + attitudeTrait] ?? 0) > 0;
}

/**
 * Every Boid that may eat (`mayEat`) takes a Mouthful of the target it reaches (ADR 0005), keeping
 * its Diet's share of it in its Gut and held still for its Eating Time. A Boid whose Gut has no
 * room for a whole Mouthful leaves the target for others. A target lasts until it has all been
 * eaten, and Boids taking more than is left of one share it in proportion to their Mouthfuls, so
 * the order Boids are visited in never changes who gets what. Called in the hot path, so it
 * allocates nothing once its buffers have grown to fit. Each Mouthful is written down in `tally`, and
 * what its eater kept in `web`.
 */
export function eat<Supply extends Targets>(
  supply: Supply,
  source: TargetSource<Supply>,
  eaters: Eaters,
  bounds: WorldBounds,
  tally: MouthfulTally,
  web: FoodWebTally,
): void {
  if (supply.count === 0) return;
  const { traits, species, x: xs, y: ys } = eaters;
  const { energy, mouthfuls } = supply;
  for (let i = 0; i < eaters.count; i++) {
    if (!mayEat(eaters, i, source.attitudeTrait)) continue;
    const traitBase = i * TRAIT_COUNT;
    const size = traits[traitBase + TRAIT_INDEX.size] ?? 0;
    const target = source.nearestReached(
      supply,
      xs[i] ?? 0,
      ys[i] ?? 0,
      size,
      species[i] ?? 0,
      bounds,
    );
    if (target === -1) continue;
    const share = source.shareOf(traits[traitBase + TRAIT_INDEX.diet] ?? 0);
    const m = askForMouthful(mouthfuls, eaters, i, energy[target] ?? 0, share);
    if (m !== -1) mouthfuls.target[m] = target;
  }
  if (mouthfuls.count === 0) return;
  const foodRichness = source.foodRichnessOf?.(supply) ?? null;
  const targetSpecies = source.speciesOf?.(supply) ?? null;
  const killedBy = source.killedByOf?.(supply) ?? null;
  settleMouthfuls(
    mouthfuls,
    energy,
    foodRichness,
    targetSpecies,
    killedBy,
    supply.count,
    eaters,
    tally,
    web,
  );
  source.afterEating?.(supply);
}

/** What eating a kill reads of the Boids besides what all eating does: which of its killers live. */
export interface KillEaters extends Eaters {
  readonly health: Float64Array;
}

/**
 * The killers of Boid `victim`, which this tick's Bites (`bites`) brought to 0 Health, eat it at
 * once as a Carcass worth `worth` (ADR 0006): every killer that is still alive and may eat a
 * Carcass (`mayEat`, by `CARCASS_EATING`) asks for a Mouthful of it, by the law of any Mouthful,
 * and is held by its Eating Time. If together they ask for more than it is worth, they share it by
 * their Bites, not their Mouthfuls (`settleKill`). Uses the Carcasses' Mouthful ledger, which is
 * empty between eatings. Called in the hot path, so it allocates nothing once that ledger has grown
 * to fit. Each Mouthful is written down in `tally`, and what its killer kept in `web`. Returns the
 * Energy the killers leave, which becomes its Carcass.
 */
export function eatKill(
  carcasses: CarcassSupply,
  victim: number,
  worth: number,
  bites: BiteLedger,
  eaters: KillEaters,
  tally: MouthfulTally,
  web: FoodWebTally,
): number {
  const { biter, target, wound } = bites;
  const { health, traits } = eaters;
  const { mouthfuls } = carcasses;
  let wounds = 0;
  for (let b = 0; b < bites.count; b++) {
    if (target[b] !== victim) continue;
    wounds += wound[b] ?? 0;
    const k = biter[b] ?? 0;
    // A killer Bitten to Death in the same fight eats nothing.
    if ((health[k] ?? 0) <= 0 || !mayEat(eaters, k, CARCASS_EATING.attitudeTrait)) continue;
    const share = CARCASS_EATING.shareOf(traits[k * TRAIT_COUNT + TRAIT_INDEX.diet] ?? 0);
    const m = askForMouthful(mouthfuls, eaters, k, worth, share);
    if (m !== -1) mouthfuls.bite[m] = b;
  }
  return settleKill(
    mouthfuls,
    wound,
    wounds,
    worth,
    eaters,
    tally,
    web,
    eaters.species[victim] ?? 0,
  );
}

/**
 * Settles the killers' Mouthfuls of a kill worth `worth`, written down against their Bites, then
 * clears the ledger. When they ask for more than it is worth, each gets no more than its share by
 * the Health its Bite took (`wound`, of `wounds` that all its killers took), so the Boids that did
 * most of the killing eat most and the order Boids are visited in never changes who gets what. The
 * shares of killers that don't eat stay in the kill. Returns what is left of it.
 */
function settleKill(
  ledger: MouthfulLedger,
  wound: Float64Array,
  wounds: number,
  worth: number,
  eaters: Eaters,
  tally: MouthfulTally,
  web: FoodWebTally,
  victimSpecies: number,
): number {
  const { eater, bite, asked, share } = ledger;
  let total = 0;
  for (let m = 0; m < ledger.count; m++) total += asked[m] ?? 0;
  const scarce = total > worth;
  let left = worth;
  for (let m = 0; m < ledger.count; m++) {
    const wanted = asked[m] ?? 0;
    const byBite = (worth * (wound[bite[m] ?? 0] ?? 0)) / wounds;
    const taken = scarce ? Math.min(wanted, byBite) : wanted;
    // A kill is eaten as a Carcass, which has no Food Richness.
    const killer = eater[m] ?? 0;
    const kept = swallow(eaters, killer, taken, share[m] ?? 0, 0, tally);
    tallyMeatKept(web, eaters.species[killer] ?? 0, victimSpecies, kept, true);
    left -= taken;
  }
  ledger.count = 0;
  return left;
}
