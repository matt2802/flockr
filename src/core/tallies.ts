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
  /** The Health the Bites would have taken from Boids with no Toughness. */
  strength: number;
  /** The Health they took, once Toughness had cut them. */
  wounds: number;
  /** Eating Times they ended. */
  mealsInterrupted: number;
}

/** Where fading writes down the Fertile Ground each Carcass that faded away left. */
export interface FertileGroundTally {
  /** How many Fertile Grounds the Carcasses that faded away have left. */
  count: number;
  /** The Energy the Carcasses faded away, which their Fertile Ground grows as Food. */
  energy: number;
}

/** The World's running counts, as the core keeps them. */
export interface RunningTallies {
  boidTicks: number;
  turnsCutShort: number;
  boidTicksInThicket: number;
  digestionPaused: number;
  reproductions: number;
  /** Deaths by their cause, as each is settled. */
  readonly deaths: Record<DeathCause, number>;
  readonly food: MouthfulTally;
  readonly carcasses: MouthfulTally;
  /** Mouthfuls killers take of their kills. */
  readonly killed: MouthfulTally;
  readonly bites: BiteTally;
  readonly fertileGround: FertileGroundTally;
}

/** What a World has counted since it began, as `WorldSnapshot.tallies` shows it. */
export interface Tallies {
  /** Each Boid alive at the start of each tick, counted once a tick. */
  readonly boidTicks: number;
  /** Boid-ticks in which a Boid wanted to turn further than its Turning Circle let it. */
  readonly turnsCutShort: number;
  /** Boid-ticks that began with the Boid in Thicket. */
  readonly boidTicksInThicket: number;
  /** Boid-ticks in which Digestion paused with something in the Gut, Energy at its capacity. */
  readonly digestionPaused: number;
  /** Children born. */
  readonly reproductions: number;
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
  /** Mouthfuls of Food; the Energy they took from it, and what their eaters kept by their Diet. */
  readonly foodMouthfuls: number;
  readonly foodTaken: number;
  readonly foodKept: number;
  /** Mouthfuls of Carcasses, as for Food. */
  readonly carcassMouthfuls: number;
  readonly carcassTaken: number;
  readonly carcassKept: number;
  /** Mouthfuls killers took of their kills, as for Food. */
  readonly killMouthfuls: number;
  readonly killTaken: number;
  readonly killKept: number;
  /** Bites between Boids, as `BiteTally` counts them. */
  readonly bites: number;
  readonly biteStrength: number;
  readonly wounds: number;
  readonly mealsInterrupted: number;
  /** Fertile Ground left by Carcasses that faded away, and the Energy they faded into it. */
  readonly fertileGrounds: number;
  readonly fertileGroundEnergy: number;
}

const createMouthfulTally = (): MouthfulTally => ({ mouthfuls: 0, taken: 0, kept: 0 });

export function createTallies(): RunningTallies {
  return {
    boidTicks: 0,
    turnsCutShort: 0,
    boidTicksInThicket: 0,
    digestionPaused: 0,
    reproductions: 0,
    deaths: { wounds: 0, starvation: 0 },
    food: createMouthfulTally(),
    carcasses: createMouthfulTally(),
    killed: createMouthfulTally(),
    bites: { bites: 0, strength: 0, wounds: 0, mealsInterrupted: 0 },
    fertileGround: { count: 0, energy: 0 },
  };
}

export function tallySnapshotOf(tallies: RunningTallies): Tallies {
  const { deaths, food, carcasses, killed, bites, fertileGround } = tallies;
  return {
    boidTicks: tallies.boidTicks,
    turnsCutShort: tallies.turnsCutShort,
    boidTicksInThicket: tallies.boidTicksInThicket,
    digestionPaused: tallies.digestionPaused,
    reproductions: tallies.reproductions,
    starvations: deaths.starvation,
    kills: deaths.wounds,
    foodMouthfuls: food.mouthfuls,
    foodTaken: food.taken,
    foodKept: food.kept,
    carcassMouthfuls: carcasses.mouthfuls,
    carcassTaken: carcasses.taken,
    carcassKept: carcasses.kept,
    killMouthfuls: killed.mouthfuls,
    killTaken: killed.taken,
    killKept: killed.kept,
    bites: bites.bites,
    biteStrength: bites.strength,
    wounds: bites.wounds,
    mealsInterrupted: bites.mealsInterrupted,
    fertileGrounds: fertileGround.count,
    fertileGroundEnergy: fertileGround.energy,
  };
}
