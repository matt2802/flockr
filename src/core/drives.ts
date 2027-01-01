import { isSated, type GutStores } from "./gut";
import { reproductionEnergyOf } from "./mass";
import { ALARM_HALF_LIFE_TICKS, CONFIDENCE_HALF_COUNT } from "./tunables";

// What is left of a Boid's Alarm after one tick's fade.
const ALARM_KEPT_PER_TICK = 0.5 ** (1 / ALARM_HALF_LIFE_TICKS);

// Drives: values a Boid feels from its own condition or its surroundings, which change how it acts
// on its Attitudes. Each is a scalar law; steering and Biting apply them.

/**
 * Hunger: 1 − (energy + gut) / reproductionEnergyOf(mass), clamped to 0–1. The Gut counts, so a
 * Boid that has just filled it is fed.
 */
export function hungerOf(energy: number, gut: number, mass: number): number {
  const hunger = 1 - (energy + gut) / reproductionEnergyOf(mass);
  return hunger < 0 ? 0 : hunger > 1 ? 1 : hunger;
}

/** What having had enough reads of the Boids: the core's per-Boid buffers. */
export interface HungerBoids extends GutStores {
  readonly energy: Float64Array;
}

/**
 * Whether Boid `i` has had enough: it is Sated, or its Hunger is 0. Either alone is enough, and
 * stopping only when Sated made carnivores overhunt more. Only a carnivore's hunting asks it: one
 * that has had enough chases no Boid and no Carcass, and starts no fight, but still eats and
 * Swallows what it touches. A herbivore has no such limit.
 */
export function hasHadEnough(boids: HungerBoids, i: number): boolean {
  if (isSated(boids, i)) return true;
  return hungerOf(boids.energy[i] ?? 0, boids.gut[i] ?? 0, boids.mass[i] ?? 0) === 0;
}

/** Alarm after one tick's fade, by ALARM_HALF_LIFE_TICKS. */
export function fadedAlarmOf(alarm: number): number {
  return alarm * ALARM_KEPT_PER_TICK;
}

/**
 * Confidence: flockmatesInSight / (flockmatesInSight + CONFIDENCE_HALF_COUNT). 0 alone, a half at
 * CONFIDENCE_HALF_COUNT flockmates, nearing 1 in a crowd.
 */
export function confidenceOf(flockmatesInSight: number): number {
  return flockmatesInSight / (flockmatesInSight + CONFIDENCE_HALF_COUNT);
}
