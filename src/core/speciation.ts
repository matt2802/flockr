import type { BoidBuffers } from "./boids";
import { growFloat64, growInt32 } from "./buffers";
import { TRAIT_COUNT, TRAIT_NAMES } from "./genome";
import { clamp } from "./geometry";
import type { Random } from "./random";
import { DEFAULT_SPECIES, SPECIATION_HUE_SHIFT_DEGREES, TRAIT_BOUNDS } from "./tunables";

/**
 * Each Species' average Traits over its living Boids, worked out once per tick for Divergence
 * (ADR 0004). Kept in buffers reused across ticks, so the hot path allocates nothing; they grow
 * only when a Species is added.
 */
export interface SpeciesAverages {
  /** TRAIT_COUNT averages per Species, in TRAIT_NAMES order, by Species id. */
  traits: Float64Array;
  /** How many living Boids each Species has, by Species id. */
  populations: Int32Array;
  /** How many Species have at least one living Boid. */
  livingSpecies: number;
}

// One over each Trait's width, in TRAIT_NAMES order, so every Trait counts equally in Divergence.
const INVERSE_TRAIT_WIDTH = Float64Array.from(
  TRAIT_NAMES,
  (name) => 1 / (TRAIT_BOUNDS[name].max - TRAIT_BOUNDS[name].min),
);

export function createSpeciesAverages(speciesCapacity: number): SpeciesAverages {
  return {
    traits: new Float64Array(speciesCapacity * TRAIT_COUNT),
    populations: new Int32Array(speciesCapacity),
    livingSpecies: 0,
  };
}

/** Works out the average Traits of each of the first `speciesCount` Species from its living Boids. */
export function averageSpeciesTraits(
  averages: SpeciesAverages,
  boids: BoidBuffers,
  speciesCount: number,
): void {
  if (averages.populations.length < speciesCount) {
    const capacity = Math.max(speciesCount, averages.populations.length * 2);
    averages.populations = growInt32(averages.populations, capacity);
    averages.traits = growFloat64(averages.traits, capacity * TRAIT_COUNT);
  }
  const { traits, populations } = averages;
  traits.fill(0, 0, speciesCount * TRAIT_COUNT);
  populations.fill(0, 0, speciesCount);
  for (let i = 0; i < boids.count; i++) {
    const speciesId = boids.species[i] ?? 0;
    populations[speciesId] = (populations[speciesId] ?? 0) + 1;
    const base = speciesId * TRAIT_COUNT;
    const boidBase = i * TRAIT_COUNT;
    for (let t = 0; t < TRAIT_COUNT; t++) {
      traits[base + t] = (traits[base + t] ?? 0) + (boids.traits[boidBase + t] ?? 0);
    }
  }
  let livingSpecies = 0;
  for (let s = 0; s < speciesCount; s++) {
    const population = populations[s] ?? 0;
    if (population === 0) continue;
    livingSpecies++;
    for (let t = 0; t < TRAIT_COUNT; t++) {
      traits[s * TRAIT_COUNT + t] = (traits[s * TRAIT_COUNT + t] ?? 0) / population;
    }
  }
  averages.livingSpecies = livingSpecies;
}

/**
 * The Divergence of the Traits at `base` from Species `speciesId`'s average: the root mean square,
 * over every Trait, of the difference as a share of the Trait's bounds. It runs from 0 to 1, and
 * the mean keeps it on that scale however many Traits a Genome has (ADR 0004).
 */
export function divergenceOf(
  traits: Float64Array,
  base: number,
  averages: SpeciesAverages,
  speciesId: number,
): number {
  const averageBase = speciesId * TRAIT_COUNT;
  let total = 0;
  for (let t = 0; t < TRAIT_COUNT; t++) {
    const difference =
      ((traits[base + t] ?? 0) - (averages.traits[averageBase + t] ?? 0)) *
      (INVERSE_TRAIT_WIDTH[t] ?? 0);
    total += difference * difference;
  }
  return Math.sqrt(total / TRAIT_COUNT);
}

/**
 * A new Species' colour: its parent Species' `colour` turned round the colour wheel by a random
 * amount within SPECIATION_HUE_SHIFT_DEGREES, either way. Greys and near-black or near-white
 * colours are given enough saturation and lightness for the turn to show.
 */
export function foundingColour(colour: string, random: Random): string {
  const { min, max } = SPECIATION_HUE_SHIFT_DEGREES;
  const direction = random() < 0.5 ? -1 : 1;
  const shift = direction * (min + random() * (max - min));
  const [hue, saturation, lightness] = hexToHsl(colour) ??
    hexToHsl(DEFAULT_SPECIES.colour) ?? [0, 0, 0];
  return hslToHex(
    (((hue + shift) % 360) + 360) % 360,
    Math.max(saturation, MIN_FOUNDING_SATURATION),
    clamp(lightness, MIN_FOUNDING_LIGHTNESS, MAX_FOUNDING_LIGHTNESS),
  );
}

// Below these a turn of hue is hard to see.
const MIN_FOUNDING_SATURATION = 0.4;
const MIN_FOUNDING_LIGHTNESS = 0.3;
const MAX_FOUNDING_LIGHTNESS = 0.8;

/**
 * A new Species' name: the name of its Species Family's root Species, `rootName`, followed by the
 * lowest numeral from II up that no Species in the World is already called, such as "Coral II"
 * and then "Coral III".
 */
export function foundingName(rootName: string, isTaken: (name: string) => boolean): string {
  for (let numeral = 2; ; numeral++) {
    const name = `${rootName} ${romanNumeral(numeral)}`;
    if (!isTaken(name)) return name;
  }
}

const ROMAN_NUMERALS: readonly (readonly [number, string])[] = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

function romanNumeral(value: number): string {
  let left = value;
  let numeral = "";
  for (const [amount, letters] of ROMAN_NUMERALS) {
    while (left >= amount) {
      numeral += letters;
      left -= amount;
    }
  }
  return numeral;
}

/** Hue in degrees, saturation and lightness from 0 to 1, of a "#rgb" or "#rrggbb" colour. */
function hexToHsl(colour: string): [number, number, number] | undefined {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(colour);
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(colour);
  const parts = short ? short.slice(1).map((digit) => digit + digit) : long?.slice(1);
  if (!parts) return undefined;
  const [r = 0, g = 0, b = 0] = parts.map((part) => parseInt(part, 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const chroma = max - min;
  if (chroma === 0) return [0, 0, lightness];
  const saturation = chroma / (1 - Math.abs(2 * lightness - 1));
  let hue: number;
  if (max === r) hue = ((g - b) / chroma) % 6;
  else if (max === g) hue = (b - r) / chroma + 2;
  else hue = (r - g) / chroma + 4;
  return [(hue * 60 + 360) % 360, saturation, lightness];
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const channel = (offset: number): string => {
    const k = (offset + hue / 30) % 12;
    const value = lightness - (chroma / 2) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(clamp(value, 0, 1) * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}
