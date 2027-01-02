import { TRAIT_INDEX } from "./genome";
import {
  PLAIN_POWER,
  POWER_PRICE_EXPONENT,
  RATING_BOUNDS,
  RATING_SCALES,
  SIGHT_CONE_RADIANS,
  STAMINA_POWER,
} from "./tunables";

// The Rating maths: how Ratings give a Boid's physical quantities, and its Power.

export const RATING_NAMES = [
  "sprintRating",
  "sightRating",
  "biteRating",
  "toughnessRating",
] as const;
export type RatingName = (typeof RATING_NAMES)[number];

/** The Traits the Rating maths reads: the four Ratings. */
export type RatingTraits = { readonly [Name in RatingName]: number };

/** A Boid's physical quantities and Power, from its Ratings. */
export interface Physique {
  readonly sprintSpeed: number; // World units per tick
  readonly sightRange: number; // World units, before Thicket
  readonly bite: number; // Health per Bite before Toughness
  readonly toughness: number; // as ADR 0006's Bite rule and massOf use it
  readonly power: number;
}

/** Where each Rating is kept in a Genome's stretch of the per-Boid Trait buffer, in RATING_NAMES order. */
const RATING_INDEXES = Int32Array.from(RATING_NAMES, (name) => TRAIT_INDEX[name]);

/**
 * The Power one Rating costs: its share of what a plain Boid's Power leaves after STAMINA_POWER, on
 * a rising curve. A Rating outside its bounds is priced as the nearest bound.
 */
export function priceOf(rating: number): number {
  const r = clamp(rating, RATING_BOUNDS.min, RATING_BOUNDS.max);
  const plainPrice = (PLAIN_POWER - STAMINA_POWER) / RATING_NAMES.length;
  return plainPrice * (r / 10) ** POWER_PRICE_EXPONENT;
}

/**
 * The Power of a Boid with these Ratings: the sum of their prices, and every Boid's STAMINA_POWER.
 */
export function powerOf(traits: RatingTraits): number {
  let power = STAMINA_POWER;
  for (const name of RATING_NAMES) power += priceOf(traits[name]);
  return power;
}

/**
 * The Power of the Genome at `base` in the per-Boid Trait buffer: the same sum as `powerOf`, read
 * straight from the buffer so the hot path allocates nothing.
 */
export function powerOfTraits(traits: Float64Array, base: number): number {
  let power = STAMINA_POWER;
  for (let r = 0; r < RATING_INDEXES.length; r++) {
    power += priceOf(traits[base + (RATING_INDEXES[r] ?? 0)] ?? 0);
  }
  return power;
}

/**
 * Moves the Ratings of the Genome at `base` so its Power goes `share` of the way to a plain Boid's
 * (PLAIN_POWER): every Rating scaled by the same factor, so their shape is kept, then clamped to
 * the Rating bounds. Part of Mutation, applied after jitter. Only the Ratings' own prices scale,
 * not STAMINA_POWER, and it is exact because a price is a power of its Rating (if the price curve
 * changes shape, so must this). A Boid with every Rating at 0 is left as it is. Works on the buffer
 * in place, so the hot path allocates nothing.
 */
export function pullTowardsPower(traits: Float64Array, base: number, share: number): void {
  const power = powerOfTraits(traits, base);
  if (power <= STAMINA_POWER) return;
  const target = power + share * (PLAIN_POWER - power);
  const factor = ((target - STAMINA_POWER) / (power - STAMINA_POWER)) ** (1 / POWER_PRICE_EXPONENT);
  for (let r = 0; r < RATING_INDEXES.length; r++) {
    const at = base + (RATING_INDEXES[r] ?? 0);
    traits[at] = clamp((traits[at] ?? 0) * factor, RATING_BOUNDS.min, RATING_BOUNDS.max);
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** The quantity a Rating gives: piecewise-linear through its quantities at 0, 10 and 20. */
export function quantityOf(name: RatingName, rating: number): number {
  const { atZero, atTen, atTwenty } = RATING_SCALES[name];
  const r = clamp(rating, RATING_BOUNDS.min, RATING_BOUNDS.max);
  return r <= 10
    ? atZero + (atTen - atZero) * (r / 10)
    : atTen + (atTwenty - atTen) * ((r - 10) / 10);
}

/** The Sight range that spreads the area a Sight Rating gives over every Boid's cone. */
export function sightRangeOf(sightRating: number): number {
  return Math.sqrt((2 * quantityOf("sightRating", sightRating)) / SIGHT_CONE_RADIANS);
}

export function physiqueOf(traits: RatingTraits): Physique {
  return {
    sprintSpeed: quantityOf("sprintRating", traits.sprintRating),
    sightRange: sightRangeOf(traits.sightRating),
    bite: quantityOf("biteRating", traits.biteRating),
    toughness: quantityOf("toughnessRating", traits.toughnessRating),
    power: powerOf(traits),
  };
}

/** The Rating that gives `quantity` (clamped to what 0–20 can give): the inverse of the mapping, for Seeds and tests. Sight's quantity is its area. */
export function ratingOf(rating: RatingName, quantity: number): number {
  const { atZero, atTen, atTwenty } = RATING_SCALES[rating];
  const q = clamp(quantity, atZero, atTwenty);
  return q <= atTen
    ? (10 * (q - atZero)) / (atTen - atZero)
    : 10 + (10 * (q - atTen)) / (atTwenty - atTen);
}
