// Running counts of what has happened in a World since it began. Nothing in the sim reads them:
// they let the balance harness check that every mechanism is in play, not assume it.

import type { DeathCause } from "./death";

/** Where one kind of eating writes down its Mouthfuls as they are taken. */
export interface MouthfulTally {
  mouthfuls: number;
  /** The Energy they took from what was eaten. */
  taken: number;
  /** What went into their eaters' Guts, by their Diet. */
  kept: number;
}

/** Where Biting writes down its Bites as they are settled. */
export interface BiteTally {
  bites: number;
  /**
   * The Bites' summed strength, set by each biter's Bite Rating: the Health each would take from a
   * Boid with no Toughness at the kill end, before Feeding style splits it into wound and drink.
   */
  strength: number;
  /** The Health they took, once Toughness had cut them. */
  wounds: number;
  /** Eating Times they ended. */
  mealsInterrupted: number;
  /** Bites that drank, each drink once. */
  drinks: number;
  /** The Energy the drinks took from their victims. */
  drinkTaken: number;
  /** What went into their drinkers' Guts, by their Diet. */
  drinkKept: number;
}

/** Where Swallowing writes down its Swallows as they are settled. */
export interface SwallowTally {
  /** The whole worth of the Boids swallowed. */
  taken: number;
  /** What went into their swallowers' Guts, by their Diet. */
  kept: number;
}

/** Where fading writes down the Fertile Ground each Carcass that faded away left. */
export interface FertileGroundTally {
  /** How many Fertile Grounds the Carcasses that faded away have left. */
  count: number;
  /** The Energy the Carcasses faded away, which their Fertile Ground grows as Food. */
  energy: number;
}

/**
 * What one Species' Boids have eaten, as the core keeps it: counts per Species eaten, indexed by
 * that Species' id, so the hot path adds to them without looking anything up.
 */
export interface FoodWebRow {
  /** Energy kept into Guts from Food. */
  foodKept: number;
  /**
   * Energy kept from its kills, by the Species killed: its Boids' Mouthfuls of the Carcasses its
   * kills left.
   */
  killKept: Float64Array;
  /**
   * Energy kept from Carcasses, by the Species whose Carcass it was; a Carcass of its own kill
   * counts in `killKept`.
   */
  carcassKept: Float64Array;
  /** Energy kept from Swallowing, by the Species swallowed. */
  swallowKept: Float64Array;
  /** Energy kept from Drinking, by the Species drunk from. */
  drinkKept: Float64Array;
  /**
   * Kills the Species took part in, by the Species killed, each Swallow a lone kill and each Boid
   * drunk dry a kill by the Species of the drinker that took the most.
   */
  kills: Float64Array;
  /**
   * Of those kills, the ones two or more of its Boids wounded, or drank dry, on the killing Tick.
   */
  packKills: Float64Array;
}

/**
 * Each Species' `FoodWebRow`, by id, and the scratch Death settling counts a victim's biters and
 * wounds in.
 */
export interface FoodWebTally {
  readonly rows: FoodWebRow[];
  /** How many of the victim being settled each Species' Boids Bit; all 0 between victims. */
  biters: Int32Array;
  /** The Health each Species' Bites took from the victim being settled; all 0 between victims. */
  woundsBy: Float64Array;
}

/** The World's running counts, as the core keeps them. */
export interface RunningTallies {
  boidTicks: number;
  turnsCutShort: number;
  boidTicksInThicket: number;
  digestionPaused: number;
  reproductions: number;
  gestationWaits: number;
  /** Deaths by starvation of Boids drunk from on the Tick they starved. */
  drunkDry: number;
  /** Deaths by their cause, as each is settled. */
  readonly deaths: Record<DeathCause, number>;
  readonly food: MouthfulTally;
  readonly carcasses: MouthfulTally;
  readonly bites: BiteTally;
  readonly swallowing: SwallowTally;
  readonly fertileGround: FertileGroundTally;
  readonly foodWeb: FoodWebTally;
}

/** What one Species has eaten since the World began, by where it came from. */
export interface SpeciesFoodWebTally {
  readonly speciesId: number;
  /** Energy its Boids kept, into their Guts, from Food (Fertile Ground's included). */
  readonly foodKept: number;
  /**
   * What it ate of each other Species, one entry per Species it has eaten or killed any of, by id.
   */
  readonly meat: readonly MeatTally[];
}

export interface MeatTally {
  /** The Species eaten or killed. */
  readonly speciesId: number;
  /** Energy kept from its kills of this Species: its Mouthfuls of the Carcasses they left. */
  readonly killKept: number;
  /** Energy kept from Carcasses of this Species that other Species' kills or starvation left. */
  readonly carcassKept: number;
  /** Energy kept from Swallowing Boids of this Species. */
  readonly swallowKept: number;
  /** Energy kept from Drinking from Boids of this Species. */
  readonly drinkKept: number;
  /**
   * Boids of this Species that at least one of its Boids wounded on the killing Tick, that one of
   * its Boids swallowed, or that its Boids drank dry, taking more than any other Species' drinker.
   */
  readonly kills: number;
  /**
   * Of those kills, the ones where two or more of its Boids wounded, or drank dry, on the killing
   * Tick.
   */
  readonly packKills: number;
}

/** What a World has counted since it began, as `WorldSnapshot.tallies` shows it. */
export interface Tallies {
  /** Each Boid alive at the start of each tick, counted once a tick. */
  readonly boidTicks: number;
  /** Boid-ticks in which a Boid wanted to turn further than its Turning Circle let it. */
  readonly turnsCutShort: number;
  /** Boid-ticks that began with the Boid in Thicket. */
  readonly boidTicksInThicket: number;
  /**
   * Boid-ticks in which Energy Capacity held Digestion back, stopping it or cutting it to the room
   * left, with something in the Gut.
   */
  readonly digestionPaused: number;
  /** Children born. */
  readonly reproductions: number;
  /** Boid-ticks in which a Boid with Energy enough to reproduce waited on Gestation. */
  readonly gestationWaits: number;
  /**
   * Deaths by starvation: every Boid that died with its Energy run out but Health left, whether
   * spending used it up or it was placed with none.
   */
  readonly starvations: number;
  /**
   * Deaths by wounds: every Boid that died with no Health left, whether Bites took it or it was
   * placed with none.
   */
  readonly kills: number;
  /** Deaths by Swallowing: every Boid swallowed whole. */
  readonly swallows: number;
  /** The whole worth of the Boids swallowed, and what their swallowers kept by their Diet. */
  readonly swallowTaken: number;
  readonly swallowKept: number;
  /**
   * Bites that drank; the Energy they took from their victims, and what their drinkers kept by
   * their Diet.
   */
  readonly drinks: number;
  readonly drinkTaken: number;
  readonly drinkKept: number;
  /**
   * Deaths by starvation of Boids drunk from on the Tick they starved: counted in `starvations`
   * too, and as a kill in the Food Web.
   */
  readonly drunkDry: number;
  /** Mouthfuls of Food; the Energy they took from it, and what their eaters kept by their Diet. */
  readonly foodMouthfuls: number;
  readonly foodTaken: number;
  readonly foodKept: number;
  /** Mouthfuls of Carcasses, a kill's Carcass included, as for Food. */
  readonly carcassMouthfuls: number;
  readonly carcassTaken: number;
  readonly carcassKept: number;
  /** Bites between Boids, as `BiteTally` counts them. */
  readonly bites: number;
  /** The Bites' summed strength, before Toughness and Feeding style, as `BiteTally.strength`. */
  readonly biteStrength: number;
  readonly wounds: number;
  readonly mealsInterrupted: number;
  /** Fertile Ground left by Carcasses that faded away, and the Energy they faded into it. */
  readonly fertileGrounds: number;
  readonly fertileGroundEnergy: number;
  /** One per Species the World has had, in id order. */
  readonly foodWeb: readonly SpeciesFoodWebTally[];
}

const createMouthfulTally = (): MouthfulTally => ({ mouthfuls: 0, taken: 0, kept: 0 });

export function createTallies(): RunningTallies {
  return {
    boidTicks: 0,
    turnsCutShort: 0,
    boidTicksInThicket: 0,
    digestionPaused: 0,
    reproductions: 0,
    gestationWaits: 0,
    drunkDry: 0,
    deaths: { wounds: 0, starvation: 0, swallowed: 0 },
    food: createMouthfulTally(),
    carcasses: createMouthfulTally(),
    bites: {
      bites: 0,
      strength: 0,
      wounds: 0,
      mealsInterrupted: 0,
      drinks: 0,
      drinkTaken: 0,
      drinkKept: 0,
    },
    swallowing: { taken: 0, kept: 0 },
    fertileGround: { count: 0, energy: 0 },
    foodWeb: { rows: [], biters: new Int32Array(0), woundsBy: new Float64Array(0) },
  };
}

/**
 * Gives every Species up to `speciesCount` a row in the Food Web, and widens every row to count
 * them. Called outside the hot path, whenever Species may have been added, so that the hot path
 * indexes by Species id without checking.
 */
export function growFoodWeb(web: FoodWebTally, speciesCount: number): void {
  const { rows } = web;
  if (web.biters.length >= speciesCount && rows.length >= speciesCount) return;
  // Grown together with `biters`, so one check covers both.
  const widen = (counts: Float64Array): Float64Array => {
    const wider = new Float64Array(speciesCount);
    wider.set(counts);
    return wider;
  };
  for (let id = 0; id < speciesCount; id++) {
    const row = rows[id];
    rows[id] = {
      foodKept: row?.foodKept ?? 0,
      killKept: widen(row?.killKept ?? new Float64Array(0)),
      carcassKept: widen(row?.carcassKept ?? new Float64Array(0)),
      swallowKept: widen(row?.swallowKept ?? new Float64Array(0)),
      drinkKept: widen(row?.drinkKept ?? new Float64Array(0)),
      kills: widen(row?.kills ?? new Float64Array(0)),
      packKills: widen(row?.packKills ?? new Float64Array(0)),
    };
  }
  web.biters = new Int32Array(speciesCount);
  web.woundsBy = new Float64Array(speciesCount);
}

/**
 * Writes down a kill by the Boids of Species `killer`, `biters` of which wounded or drank from its
 * victim.
 */
export function tallyKill(web: FoodWebTally, killer: number, victim: number, biters: number): void {
  const row = web.rows[killer];
  if (!row) return;
  row.kills[victim] = (row.kills[victim] ?? 0) + 1;
  if (biters >= 2) row.packKills[victim] = (row.packKills[victim] ?? 0) + 1;
}

/** Writes down Energy kept from Food by a Boid of Species `eater`. */
export function tallyFoodKept(web: FoodWebTally, eater: number, kept: number): void {
  const row = web.rows[eater];
  if (row) row.foodKept += kept;
}

/**
 * Writes down Energy kept by a Boid of Species `eater` from a Carcass of Species `eaten`: as from
 * its kill if its own Species killed it.
 */
export function tallyMeatKept(
  web: FoodWebTally,
  eater: number,
  eaten: number,
  kept: number,
  fromKill: boolean,
): void {
  const row = web.rows[eater];
  if (!row) return;
  const counts = fromKill ? row.killKept : row.carcassKept;
  counts[eaten] = (counts[eaten] ?? 0) + kept;
}

/**
 * Writes down Energy kept by a Boid of Species `eater` from swallowing a Boid of Species `eaten`.
 */
export function tallySwallowKept(
  web: FoodWebTally,
  eater: number,
  eaten: number,
  kept: number,
): void {
  const row = web.rows[eater];
  if (row) row.swallowKept[eaten] = (row.swallowKept[eaten] ?? 0) + kept;
}

/**
 * Writes down Energy kept by a Boid of Species `eater` from drinking from a Boid of Species
 * `eaten`.
 */
export function tallyDrinkKept(
  web: FoodWebTally,
  eater: number,
  eaten: number,
  kept: number,
): void {
  const row = web.rows[eater];
  if (row) row.drinkKept[eaten] = (row.drinkKept[eaten] ?? 0) + kept;
}

function foodWebSnapshotOf(web: FoodWebTally): readonly SpeciesFoodWebTally[] {
  return web.rows.map((row, speciesId) => {
    const meat: MeatTally[] = [];
    for (let eaten = 0; eaten < row.kills.length; eaten++) {
      const killKept = row.killKept[eaten] ?? 0;
      const carcassKept = row.carcassKept[eaten] ?? 0;
      const swallowKept = row.swallowKept[eaten] ?? 0;
      const drinkKept = row.drinkKept[eaten] ?? 0;
      const kills = row.kills[eaten] ?? 0;
      const packKills = row.packKills[eaten] ?? 0;
      const ateAny = killKept !== 0 || carcassKept !== 0 || swallowKept !== 0 || drinkKept !== 0;
      if (!ateAny && kills === 0) continue;
      meat.push({
        speciesId: eaten,
        killKept,
        carcassKept,
        swallowKept,
        drinkKept,
        kills,
        packKills,
      });
    }
    return { speciesId, foodKept: row.foodKept, meat };
  });
}

export function tallySnapshotOf(tallies: RunningTallies): Tallies {
  const { deaths, food, carcasses, bites, swallowing, fertileGround, foodWeb } = tallies;
  return {
    boidTicks: tallies.boidTicks,
    turnsCutShort: tallies.turnsCutShort,
    boidTicksInThicket: tallies.boidTicksInThicket,
    digestionPaused: tallies.digestionPaused,
    reproductions: tallies.reproductions,
    gestationWaits: tallies.gestationWaits,
    starvations: deaths.starvation,
    kills: deaths.wounds,
    swallows: deaths.swallowed,
    swallowTaken: swallowing.taken,
    swallowKept: swallowing.kept,
    drinks: bites.drinks,
    drinkTaken: bites.drinkTaken,
    drinkKept: bites.drinkKept,
    drunkDry: tallies.drunkDry,
    foodMouthfuls: food.mouthfuls,
    foodTaken: food.taken,
    foodKept: food.kept,
    carcassMouthfuls: carcasses.mouthfuls,
    carcassTaken: carcasses.taken,
    carcassKept: carcasses.kept,
    bites: bites.bites,
    biteStrength: bites.strength,
    wounds: bites.wounds,
    mealsInterrupted: bites.mealsInterrupted,
    fertileGrounds: fertileGround.count,
    fertileGroundEnergy: fertileGround.energy,
    foodWeb: foodWebSnapshotOf(foodWeb),
  };
}
