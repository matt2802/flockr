// The six bars that show a Species' build against a plain Boid's, and the words for the ones that
// stand out.

import { PLAIN_HERBIVORE_SEED, TRAIT_BOUNDS } from "../core";
import type { Traits } from "../core";

/** The bars, in the order they are always shown. */
export const BAR_NAMES = ["speed", "bite", "sight", "stamina", "toughness", "size"] as const;
export type BarName = (typeof BAR_NAMES)[number];
/** Each bar from 0 to 20, where a plain Boid's is 10. */
export type Bars = Readonly<Record<BarName, number>>;

export type StandoutKind = "strength" | "weakness";
export interface Standout {
  readonly bar: BarName;
  readonly kind: StandoutKind;
  readonly word: string;
}

const PLAIN_BAR = 10;
const TOP_BAR = 2 * PLAIN_BAR;

/** The bar values at which a standout, and then its stronger word, begin, and how many words are given. */
const STANDOUT_RULES = {
  strength: 12.5,
  weakness: 7.5,
  strongStrength: 16,
  strongWeakness: 4,
  words: 3,
};

const WORDS: Readonly<Record<BarName, Record<StandoutKind, readonly [string, string]>>> = {
  speed: { strength: ["Fast", "Very fast"], weakness: ["Slow", "Very slow"] },
  bite: { strength: ["Strong bite", "Ferocious bite"], weakness: ["Weak bite", "Feeble bite"] },
  sight: { strength: ["Keen-eyed", "Eagle-eyed"], weakness: ["Short-sighted", "Nearly blind"] },
  stamina: { strength: ["Enduring", "Tireless"], weakness: ["Tires quickly", "Always tired"] },
  toughness: { strength: ["Tough", "Very tough"], weakness: ["Fragile", "Very fragile"] },
  size: { strength: ["Large", "Huge"], weakness: ["Small", "Tiny"] },
};

/**
 * Size is not a Rating, so it is put on the bars' scale for display only: logarithmic on each side
 * of a plain Boid's size, so that twice the size moves the bar as far wherever it starts on that side.
 */
function sizeBarOf(size: number): number {
  const plain = PLAIN_HERBIVORE_SEED.size;
  const { min, max } = TRAIT_BOUNDS.size;
  return size < plain
    ? PLAIN_BAR * (Math.log(size / min) / Math.log(plain / min))
    : PLAIN_BAR + (TOP_BAR - PLAIN_BAR) * (Math.log(size / plain) / Math.log(max / plain));
}

/** The bars of a Boid's Traits, or of the average Traits of a Species' Boids. */
export function barsOf(traits: Traits): Bars {
  return {
    speed: traits.sprintRating,
    bite: traits.biteRating,
    sight: traits.sightRating,
    stamina: traits.staminaRating,
    toughness: traits.toughnessRating,
    size: sizeBarOf(traits.size),
  };
}

export function standoutKindOf(value: number): StandoutKind | null {
  if (value >= STANDOUT_RULES.strength) return "strength";
  return value <= STANDOUT_RULES.weakness ? "weakness" : null;
}

function wordOf(bar: BarName, kind: StandoutKind, value: number): string {
  const strong =
    kind === "strength"
      ? value >= STANDOUT_RULES.strongStrength
      : value <= STANDOUT_RULES.strongWeakness;
  return WORDS[bar][kind][strong ? 1 : 0];
}

/** The standouts furthest from a plain Boid's, strengths first and then the furthest first. */
export function standoutsOf(bars: Bars): readonly Standout[] {
  const distance = (bar: BarName) => Math.abs(bars[bar] - PLAIN_BAR);
  // Sorting is stable, so bars equally far from plain keep the order they are shown in.
  const furthest = BAR_NAMES.flatMap((bar) => {
    const kind = standoutKindOf(bars[bar]);
    return kind ? [{ bar, kind, word: wordOf(bar, kind, bars[bar]) }] : [];
  })
    .sort((a, b) => distance(b.bar) - distance(a.bar))
    .slice(0, STANDOUT_RULES.words);
  return [
    ...furthest.filter(({ kind }) => kind === "strength"),
    ...furthest.filter(({ kind }) => kind === "weakness"),
  ];
}
