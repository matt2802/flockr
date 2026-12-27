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
  "speedRating",
  "sightRating",
  "biteRating",
  "toughnessRating",
] as const;
export type RatingName = (typeof RATING_NAMES)[number];

/** The traits the Rating maths reads: the four Ratings and Sight shape. */
export type RatingGenes = { readonly [Name in RatingName]: number } & {
  readonly sightShape: number;
};

/** A Boid's physical quantities and Power, from its Ratings and Sight shape. */
export interface Physique {
  readonly speed: number; // World units per tick
  readonly sightRange: number; // World units, before Thicket
  readonly sightConeWidthRadians: number;
  readonly bite: number; // Health per Bite before Toughness
  readonly toughness: number; // as ADR 0006's Bite rule and massOf use it
  readonly power: number;
}

/** The Power one Rating costs: its share of a plain Boid's Power, on a rising curve. */
export function priceOf(rating: number): number {
  return (PLAIN_POWER / RATING_NAMES.length) * (rating / 10) ** POWER_PRICE_EXPONENT;
}

/** The Power of a Boid with these Ratings: the sum of their prices. */
export function powerOf(traits: RatingGenes): number {
  let power = 0;
  for (const name of RATING_NAMES) power += priceOf(traits[name]);
  return power;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** The quantity a Rating gives: piecewise-linear through its quantities at 0, 10 and 20. */
function quantityOf(name: RatingName, rating: number): number {
  const { atZero, atTen, atTwenty } = RATING_SCALES[name];
  const r = clamp(rating, RATING_BOUNDS.min, RATING_BOUNDS.max);
  return r <= 10
    ? atZero + (atTen - atZero) * (r / 10)
    : atTen + (atTwenty - atTen) * ((r - 10) / 10);
}

export function physiqueOf(traits: RatingGenes): Physique {
  const shape = clamp(traits.sightShape, SIGHT_SHAPE_BOUNDS.min, SIGHT_SHAPE_BOUNDS.max);
  const cone = SIGHT_CONE_BOUNDS.min + shape * (SIGHT_CONE_BOUNDS.max - SIGHT_CONE_BOUNDS.min);
  const area = quantityOf("sightRating", traits.sightRating);
  return {
    speed: quantityOf("speedRating", traits.speedRating),
    sightRange: clamp(Math.sqrt((2 * area) / cone), SIGHT_RANGE_BOUNDS.min, SIGHT_RANGE_BOUNDS.max),
    sightConeWidthRadians: cone,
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
