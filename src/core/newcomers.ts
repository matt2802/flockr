import {
  jitterGenome,
  readGenome,
  TRAIT_COUNT,
  TRAIT_NAMES,
  writeGenome,
  type Genome,
  type TraitName,
  type TraitShares,
} from "./genome";
import { pullTowardsPower } from "./ratings";
import type { Random } from "./random";
import { NEWCOMER_JITTER, PLAIN_CARNIVORE_SEED, PLAIN_HERBIVORE_SEED } from "./tunables";

/** What the user picks a new Species' Seed by: near the Plain Seed of a herbivore or a carnivore. */
export type NewcomerKind = "herbivore" | "carnivore";

/**
 * A Newcomer's Seed: the Plain Seed of its kind with every Trait jittered by NEWCOMER_JITTER, but
 * the Thicket Attitude, which every Seed starts at ignore. Its Ratings then take the full pull to
 * Power 100, so a Newcomer is a random shape of a plain Boid's Power, not a stronger or weaker one.
 */
export function newcomerSeed(kind: NewcomerKind, random: Random): Genome {
  const plain = kind === "carnivore" ? PLAIN_CARNIVORE_SEED : PLAIN_HERBIVORE_SEED;
  const jittered = jitterGenome(plain, newcomerShares(), random);
  const scratch = new Float64Array(TRAIT_COUNT);
  writeGenome(scratch, 0, jittered);
  pullTowardsPower(scratch, 0, 1);
  return readGenome(scratch, 0);
}

/** NEWCOMER_JITTER for every Trait a draw varies, and none for the one it leaves as the Plain Seed has it. */
function newcomerShares(): TraitShares {
  const shares: Partial<Record<TraitName, number>> = {};
  for (const name of TRAIT_NAMES) shares[name] = NEWCOMER_JITTER;
  // Every Seed starts its Thicket Attitude at 0, so that evolution rather than the draw finds
  // whether to seek Thicket out or keep out of it. Its Boids still start with a Spread around it,
  // and it mutates like any Attitude.
  shares.thicketAttitude = 0;
  return shares;
}
