import { reproductionEnergyOf } from "./mass";
import { ALARM_HALF_LIFE_TICKS, CONFIDENCE_HALF_COUNT, HUNGER_FADE_WIDTH } from "./tunables";

// What is left of a Boid's Alarm after one tick's fade.
const ALARM_KEPT_PER_TICK = 0.5 ** (1 / ALARM_HALF_LIFE_TICKS);

// Drives: values a Boid feels from its own condition or its surroundings, which scale how hard
// other pulls steer it. Each is a scalar law; steering applies them.

/**
 * Hunger: 1 − (energy + gut) / reproductionEnergyOf(mass), clamped to 0–1. The Gut counts, so a
 * Boid that has just filled it is fed.
 */
export function hungerOf(energy: number, gut: number, mass: number): number {
  const hunger = 1 - (energy + gut) / reproductionEnergyOf(mass);
  return hunger < 0 ? 0 : hunger > 1 ? 1 : hunger;
}

/**
 * The share of its chase Attitudes' pull a Boid of this Hunger feels:
 * smoothstep(threshold − HUNGER_FADE_WIDTH, threshold, hunger). A threshold of 0 gives 1 at every
 * Hunger, so the chase never fades.
 */
export function chaseShareOf(hunger: number, hungerThreshold: number): number {
  const t = (hunger - (hungerThreshold - HUNGER_FADE_WIDTH)) / HUNGER_FADE_WIDTH;
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * (3 - 2 * t);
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
