import { TRAIT_INDEX } from "./genome";
import {
  PLAIN_POWER,
  POWER_PRICE_EXPONENT,
  RATING_BOUNDS,
  RATING_SCALES,
  SIGHT_CONE_BOUNDS,
  SIGHT_RANGE_BOUNDS,
  SIGHT_SHAPE_BOUNDS,
} from "./tunables";

// The Rating maths: how Ratings and Sight shape give a Boid's physical quantities, and its Power.

export const RATING_NAMES = [
  "sprintRating",
  "sightRating",
  "biteRating",
  "toughnessRating",
  "staminaRating",
] as const;
export type RatingName = (typeof RATING_NAMES)[number];

/** The Traits the Rating maths reads: the five Ratings and Sight shape. */
export type RatingTraits = { readonly [Name in RatingName]: number } & {
  readonly sightShape: number;
};

/** A Boid's physical quantities and Power, from its Ratings and Sight shape. */
export interface Physique {
  readonly sprintSpeed: number; // World units per tick
  readonly staminaTicks: number; // ticks of sprinting a full Stamina pool lasts
  readonly sightRange: number; // World units, before Thicket
  readonly sightConeWidthRadians: number;
  readonly bite: number; // Health per Bite before Toughness
  readonly toughness: number; // as ADR 0006's Bite rule and massOf use it
  readonly power: number;
}

/** Where each Rating is kept in a Genome's stretch of the per-Boid Trait buffer, in RATING_NAMES order. */
const RATING_INDEXES = Int32Array.from(RATING_NAMES, (name) => TRAIT_INDEX[name]);

/**
 * The Power one Rating costs: its share of a plain Boid's Power, on a rising curve. A Rating outside
 * its bounds is priced as the nearest bound.
 */
export function priceOf(rating: number): number {
  const r = clamp(rating, RATING_BOUNDS.min, RATING_BOUNDS.max);
  return (PLAIN_POWER / RATING_NAMES.length) * (r / 10) ** POWER_PRICE_EXPONENT;
}

/** The Power of a Boid with these Ratings: the sum of their prices. */
export function powerOf(traits: RatingTraits): number {
  let power = 0;
  for (const name of RATING_NAMES) power += priceOf(traits[name]);
  return power;
}

/**
 * The Power of the Genome at `base` in the per-Boid Trait buffer: the same sum as `powerOf`, read
 * straight from the buffer so the hot path allocates nothing.
 */
export function powerOfTraits(traits: Float64Array, base: number): number {
  let power = 0;
  for (let r = 0; r < RATING_INDEXES.length; r++) {
    power += priceOf(traits[base + (RATING_INDEXES[r] ?? 0)] ?? 0);
  }
  return power;
}

/**
 * Moves the Ratings of the Genome at `base` so its Power goes `share` of the way to a plain Boid's
 * (PLAIN_POWER): every Rating scaled by the same factor, so their shape is kept, then clamped to
 * the Rating bounds. Part of Mutation, applied after jitter; exact because a price is a power of
 * its Rating (if the price curve changes shape, so must this). A Boid of no Power is left as it
 * is. Works on the buffer in place, so the hot path allocates nothing.
 */
export function pullTowardsPower(traits: Float64Array, base: number, share: number): void {
  const power = powerOfTraits(traits, base);
  if (power <= 0) return;
  const target = power + share * (PLAIN_POWER - power);
  const factor = (target / power) ** (1 / POWER_PRICE_EXPONENT);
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

/** The width of the Sight cone a Sight shape gives, in radians: wider as the shape rises. */
export function sightConeWidthOf(sightShape: number): number {
  const shape = clamp(sightShape, SIGHT_SHAPE_BOUNDS.min, SIGHT_SHAPE_BOUNDS.max);
  return SIGHT_CONE_BOUNDS.min + shape * (SIGHT_CONE_BOUNDS.max - SIGHT_CONE_BOUNDS.min);
}

/** The Sight range that spreads the area a Sight Rating gives over a cone of this width. */
export function sightRangeOf(sightRating: number, sightConeWidthRadians: number): number {
  const area = quantityOf("sightRating", sightRating);
  return clamp(
    Math.sqrt((2 * area) / sightConeWidthRadians),
    SIGHT_RANGE_BOUNDS.min,
    SIGHT_RANGE_BOUNDS.max,
  );
}

export function physiqueOf(traits: RatingTraits): Physique {
  const cone = sightConeWidthOf(traits.sightShape);
  return {
    sprintSpeed: quantityOf("sprintRating", traits.sprintRating),
    sightRange: sightRangeOf(traits.sightRating, cone),
    sightConeWidthRadians: cone,
    bite: quantityOf("biteRating", traits.biteRating),
    toughness: quantityOf("toughnessRating", traits.toughnessRating),
    staminaTicks: quantityOf("staminaRating", traits.staminaRating),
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
