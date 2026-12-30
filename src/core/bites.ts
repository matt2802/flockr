import { attitudeTowardsBoid, type CueSource } from "./attitudes";
import { growFloat64, growInt32 } from "./buffers";
import { NO_KILLERS } from "./carcasses";
import type { ContactLedger } from "./contacts";
import { endEatingTime, type EatingTimes } from "./eating";
import { carcassShareOf, killShareOf, TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { fillGut, hasRoomFor, type GutStores } from "./gut";
import { woundOf } from "./health";
import { drinkOf } from "./mass";
import { tallyDrinkKept, type BiteTally, type FoodWebTally } from "./tallies";

// Room for a few Bites a tick before the ledger first has to grow.
const MIN_LEDGER_CAPACITY = 16;
// Room for a few Boids Bitten to Death a tick before their record first has to grow.
const MIN_BITTEN_TO_DEATH_CAPACITY = 4;

/**
 * What Biting other Boids reads and changes of them: the core's per-Boid buffers, with each Boid's
 * Eating Time, which any Bite on it ends (ADR 0005), and its Gut, which its drinks fill.
 */
export interface BitingBoids extends CueSource, EatingTimes, GutStores {
  readonly count: number;
  readonly traits: Float64Array;
  /** Each Boid's Bite and Toughness, as its Ratings give them (`PhysiqueCache`). */
  readonly bite: Float64Array;
  readonly toughness: Float64Array;
  /** What a Bite's kill part takes (ADR 0006). */
  readonly health: Float64Array;
  /** What a Bite's drink part takes (ADR 0013). */
  readonly energy: Float64Array;
  /** Who drank most from each Boid this tick, and how many of its Species did (`BoidBuffers`). */
  readonly drunkBy: Int32Array;
  readonly drunkByDrinkers: Int32Array;
  /** Scratch for settling drinks (`BoidBuffers`). */
  readonly drinkAskedBy: Float64Array;
  readonly drinkAskedOf: Float64Array;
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
  /**
   * The Health each Bite takes from its target: its kill part, once the target's Toughness has cut
   * it (ADR 0013).
   */
  wound: Float64Array;
  /**
   * The Energy each Bite drinks from its target: its drink part as asked when it is written down,
   * then, once Bites are settled, what it took.
   */
  drink: Float64Array;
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
    drink: new Float64Array(MIN_LEDGER_CAPACITY),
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
 * Writes down that `biter` Bites `target` this tick, if its Bite has any strength. Toughness cuts
 * the Bite first, then the biter's Feeding style splits what got through into a kill part, its
 * wound, and a drink part (ADR 0013). A Bite whose kill part is 0 is still written down: it still
 * flags its target Bitten.
 */
function recordBite(ledger: BiteLedger, boids: BitingBoids, biter: number, target: number): void {
  const bite = boids.bite[biter] ?? 0;
  if (!(bite > 0)) return;
  if (ledger.count === ledger.biter.length) {
    const capacity = ledger.count * 2;
    ledger.biter = growInt32(ledger.biter, capacity);
    ledger.target = growInt32(ledger.target, capacity);
    ledger.wound = growFloat64(ledger.wound, capacity);
    ledger.drink = growFloat64(ledger.drink, capacity);
  }
  const through = woundOf(bite, boids.toughness[target] ?? 0);
  const style = boids.traits[biter * TRAIT_COUNT + TRAIT_INDEX.feedingStyle] ?? 0;
  ledger.biter[ledger.count] = biter;
  ledger.target[ledger.count] = target;
  ledger.wound[ledger.count] = through * killShareOf(style);
  ledger.drink[ledger.count] = drinkOf(through, style);
  ledger.count++;
}

/**
 * Takes every Bite written down off its target's Health, flags its target Bitten, and settles
 * every drink (`settleDrinks`). Toughness has already cut each Bite by the same fraction, so Bites
 * from several Boids add up and a pack can kill what no lone biter can. A Boid whose Health this
 * brings to 0 dies of its wounds, and leaves its Carcass for its killers (`settleDeaths`).
 */
function settleBites(
  ledger: BiteLedger,
  boids: BitingBoids,
  tally: BiteTally,
  web: FoodWebTally,
): void {
  const { biter, target, wound } = ledger;
  const { bite: bites, health, bitten } = boids;
  for (let b = 0; b < ledger.count; b++) {
    const t = target[b] ?? 0;
    health[t] = (health[t] ?? 0) - (wound[b] ?? 0);
    bitten[t] = 1;
    tally.strength += bites[biter[b] ?? 0] ?? 0;
    tally.wounds += wound[b] ?? 0;
  }
  tally.bites += ledger.count;
  settleDrinks(ledger, boids, tally, web);
}

/**
 * Settles every drink the Bites written down ask, whatever order they were found in (ADR 0013):
 *
 * 1. A biter whose Gut has no room for all it asks this tick drinks nothing.
 * 2. Each victim's Energy, as it stood before any drink, is shared among the drinks on it by what
 *    each asked, so it never goes below 0.
 * 3. Each drink takes its share from its victim's Energy into its biter's Gut, scaled by the
 *    carnivore end of the biter's Diet, and is tallied, with no Eating Time.
 * 4. Each victim drunk from remembers the Species of the drinker that took the most, the lower id
 *    on a tie, and how many of that Species' Boids drank from it, to name its killer if it starves.
 *
 * Leaves each Bite's `drink` as what it took. Zeroes its scratch over the Bites' Boids only.
 */
function settleDrinks(
  ledger: BiteLedger,
  boids: BitingBoids,
  tally: BiteTally,
  web: FoodWebTally,
): void {
  const { biter, target, drink } = ledger;
  const { energy, species, traits, drunkBy, drunkByDrinkers, drinkAskedBy, drinkAskedOf } = boids;
  for (let b = 0; b < ledger.count; b++) {
    drinkAskedBy[biter[b] ?? 0] = 0;
    drinkAskedOf[target[b] ?? 0] = 0;
  }
  for (let b = 0; b < ledger.count; b++) {
    const d = biter[b] ?? 0;
    drinkAskedBy[d] = (drinkAskedBy[d] ?? 0) + (drink[b] ?? 0);
  }
  for (let b = 0; b < ledger.count; b++) {
    if (!hasRoomFor(boids, biter[b] ?? 0, drinkAskedBy[biter[b] ?? 0] ?? 0)) drink[b] = 0;
    const t = target[b] ?? 0;
    drinkAskedOf[t] = (drinkAskedOf[t] ?? 0) + (drink[b] ?? 0);
  }
  // Every share is worked out from the victims' Energy before any drink takes from it.
  for (let b = 0; b < ledger.count; b++) {
    const asked = drink[b] ?? 0;
    if (!(asked > 0)) continue;
    const t = target[b] ?? 0;
    const available = Math.max(0, energy[t] ?? 0);
    drink[b] = asked * Math.min(1, available / (drinkAskedOf[t] ?? asked));
  }
  // `drinkAskedOf` now holds the most any one drinker took from each victim.
  for (let b = 0; b < ledger.count; b++) drinkAskedOf[target[b] ?? 0] = 0;
  for (let b = 0; b < ledger.count; b++) {
    const taken = drink[b] ?? 0;
    if (!(taken > 0)) continue;
    const d = biter[b] ?? 0;
    const t = target[b] ?? 0;
    // The shares add up to no more than the victim had, but rounding can leave it a hair below 0.
    energy[t] = Math.max(0, (energy[t] ?? 0) - taken);
    const kept = fillGut(
      boids,
      d,
      taken * carcassShareOf(traits[d * TRAIT_COUNT + TRAIT_INDEX.diet] ?? 0),
    );
    tally.drinks++;
    tally.drinkTaken += taken;
    tally.drinkKept += kept;
    const drinker = species[d] ?? 0;
    tallyDrinkKept(web, drinker, species[t] ?? 0, kept);
    const most = drinkAskedOf[t] ?? 0;
    const current = drunkBy[t] ?? NO_KILLERS;
    if (current === NO_KILLERS || taken > most || (taken === most && drinker < current)) {
      drunkBy[t] = drinker;
      drinkAskedOf[t] = taken;
    }
  }
  for (let b = 0; b < ledger.count; b++) {
    if (!((drink[b] ?? 0) > 0)) continue;
    const t = target[b] ?? 0;
    if (species[biter[b] ?? 0] === drunkBy[t]) drunkByDrinkers[t] = (drunkByDrinkers[t] ?? 0) + 1;
  }
}

/**
 * Every Bite between Boids this tick, from the pairs touching (`findContacts`). Two Boids of
 * different Species that touch fight when either's Attitude towards the other is to chase: each
 * Bites the other, so a Boid that is Bitten always Bites back with whatever Bite it has. A Bite's
 * kill part takes Health (ADR 0006) and its drink part Energy, into the biter's Gut, counted in
 * `web` (ADR 0013). A Boid never Bites its own Species. Contact needs no Sight: a Boid feels what
 * touches it from behind. A Boid swallowed this tick fights no one, so it never Bites back. Any
 * Bite on an eating Boid ends its Eating Time at once, even one its Toughness absorbs or one that
 * only drinks, so it can flee; a Bite never holds its biter. Leaves this tick's Bites written down
 * in `ledger`, and counts them in `tally`. Flags every Boid Bitten this tick, after clearing last
 * tick's flags, its record of Boids Bitten to Death and who drank from each Boid.
 */
export function biteBoids(
  boids: BitingBoids,
  contacts: ContactLedger,
  ledger: BiteLedger,
  tally: BiteTally,
  web: FoodWebTally,
): void {
  const { bite: bites, swallowed } = boids;
  ledger.count = 0;
  ledger.bittenToDeathCount = 0;
  boids.bitten.fill(0, 0, boids.count);
  boids.drunkBy.fill(NO_KILLERS, 0, boids.count);
  boids.drunkByDrinkers.fill(0, 0, boids.count);
  const { lower, higher } = contacts;
  for (let p = 0; p < contacts.count; p++) {
    const i = lower[p] ?? 0;
    const j = higher[p] ?? 0;
    if (swallowed[i] === 1 || swallowed[j] === 1) continue;
    if (attitudeTowardsBoid(boids, i, j) <= 0 && attitudeTowardsBoid(boids, j, i) <= 0) continue;
    // Each Bite's strength: the Health it takes each tick from a target of no Toughness, at the
    // kill end of Feeding style.
    const biteOfI = bites[i] ?? 0;
    const biteOfJ = bites[j] ?? 0;
    recordBite(ledger, boids, i, j);
    recordBite(ledger, boids, j, i);
    // Ending it twice is the same as once, so the order pairs are visited in can't matter.
    if (biteOfI > 0 && endEatingTime(boids, j)) tally.mealsInterrupted++;
    if (biteOfJ > 0 && endEatingTime(boids, i)) tally.mealsInterrupted++;
  }
  settleBites(ledger, boids, tally, web);
}
