import type { BoidBuffers } from "./boids";
import { growUint8 } from "./buffers";
import { TRAIT_COUNT, TRAIT_NAMES } from "./genome";
import { clamp } from "./geometry";
import type { Random } from "./random";
import {
  DEFAULT_SPECIES,
  DIVERGENCE_WEIGHTS,
  SPECIATION_GAP_MULTIPLE,
  SPECIATION_GROUPING_PASSES,
  SPECIATION_HUE_SHIFT_DEGREES,
  TRAIT_BOUNDS,
} from "./tunables";

/**
 * The split check's buffers, kept between checks so a check allocates nothing; the per-Boid ones
 * grow only when Boids outgrow them. A check divides one Species into its two most distinct
 * groups, A and B, by two-means grouping (ADR 0012), and leaves its results here for the registry.
 */
export interface SplitCheck {
  /** 0 for a Boid of the checked Species in group A, 1 in group B, by Boid index. */
  group: Uint8Array;
  /** Group A's and group B's averages in weighted Trait coordinates (`scales`). */
  readonly averageA: Float64Array;
  readonly averageB: Float64Array;
  /**
   * What each Trait is multiplied by to give its coordinate: its share of the Divergence weights'
   * total, square-rooted, over its width. Two Boids' distance in these coordinates is then their
   * weighted root mean square difference, from 0 to 1.
   */
  readonly scales: Float64Array;
  /** Results of the last findSplit, read by the registry. */
  divergence: number;
  /** Whether the gap between the groups is SPECIATION_GAP_MULTIPLE times the spread within them. */
  distinct: boolean;
  smallerCount: number;
  /** The smaller group's Boid nearest its average, which gives a new Species its Seed. */
  seedBoid: number;
  /** 1 for a Boid of the checked Species in the smaller group, by Boid index. */
  inSmaller: Uint8Array;
}

export function createSplitCheck(): SplitCheck {
  let total = 0;
  for (const name of TRAIT_NAMES) total += DIVERGENCE_WEIGHTS[name] ?? 1;
  return {
    group: new Uint8Array(0),
    averageA: new Float64Array(TRAIT_COUNT),
    averageB: new Float64Array(TRAIT_COUNT),
    scales: Float64Array.from(TRAIT_NAMES, (name) => {
      const { min, max } = TRAIT_BOUNDS[name];
      return Math.sqrt((DIVERGENCE_WEIGHTS[name] ?? 1) / total) / (max - min);
    }),
    divergence: 0,
    distinct: false,
    smallerCount: 0,
    seedBoid: -1,
    inSmaller: new Uint8Array(0),
  };
}

// The group a Boid of the checked Species is in before the first pass places it.
const UNGROUPED = 2;

/**
 * Groups Species `speciesId`'s Boids into its two most distinct groups and fills in the results.
 * False when it has fewer than two Boids or a group ends empty. Draws nothing from the World's
 * random generator: the starting points are the Boid furthest from the Species' average, then the
 * Boid furthest from that one, ties to the lowest index (ADR 0012).
 */
export function findSplit(check: SplitCheck, boids: BoidBuffers, speciesId: number): boolean {
  const { count, species, traits } = boids;
  if (check.group.length < count) {
    const capacity = Math.max(count, check.group.length * 2);
    check.group = growUint8(check.group, capacity);
    check.inSmaller = growUint8(check.inSmaller, capacity);
  }
  const { group, averageA, averageB, scales, inSmaller } = check;
  inSmaller.fill(0, 0, count);
  check.divergence = 0;
  check.distinct = false;
  check.smallerCount = 0;
  check.seedBoid = -1;

  // The Species' average, worked out in averageA for now.
  averageA.fill(0);
  let members = 0;
  for (let i = 0; i < count; i++) {
    if (species[i] !== speciesId) continue;
    members++;
    group[i] = UNGROUPED;
    const base = i * TRAIT_COUNT;
    for (let t = 0; t < TRAIT_COUNT; t++) {
      averageA[t] = (averageA[t] ?? 0) + (traits[base + t] ?? 0) * (scales[t] ?? 0);
    }
  }
  if (members < 2) return false;
  for (let t = 0; t < TRAIT_COUNT; t++) averageA[t] = (averageA[t] ?? 0) / members;

  const startA = furthestFrom(check, boids, speciesId, averageA);
  copyCoordinates(averageA, traits, startA, scales);
  const startB = furthestFrom(check, boids, speciesId, averageA);
  copyCoordinates(averageB, traits, startB, scales);

  let countA = 0;
  let countB = 0;
  for (let pass = 0; pass < SPECIATION_GROUPING_PASSES; pass++) {
    let moved = false;
    for (let i = 0; i < count; i++) {
      if (species[i] !== speciesId) continue;
      const nearer =
        squaredDistanceTo(averageB, traits, i, scales) <
        squaredDistanceTo(averageA, traits, i, scales)
          ? 1
          : 0;
      if (group[i] !== nearer) moved = true;
      group[i] = nearer;
    }
    if (!moved) break;
    // Each group's average, from the Boids now in it.
    averageA.fill(0);
    averageB.fill(0);
    countA = 0;
    countB = 0;
    for (let i = 0; i < count; i++) {
      if (species[i] !== speciesId) continue;
      const average = group[i] === 1 ? averageB : averageA;
      if (group[i] === 1) countB++;
      else countA++;
      const base = i * TRAIT_COUNT;
      for (let t = 0; t < TRAIT_COUNT; t++) {
        average[t] = (average[t] ?? 0) + (traits[base + t] ?? 0) * (scales[t] ?? 0);
      }
    }
    if (countA === 0 || countB === 0) return false;
    for (let t = 0; t < TRAIT_COUNT; t++) {
      averageA[t] = (averageA[t] ?? 0) / countA;
      averageB[t] = (averageB[t] ?? 0) / countB;
    }
  }

  // Divergence: the distance between the averages. The gap test measures the spread within the
  // groups along the line joining them, each Boid against its own group's average there.
  let squaredDivergence = 0;
  for (let t = 0; t < TRAIT_COUNT; t++) {
    const apart = (averageB[t] ?? 0) - (averageA[t] ?? 0);
    squaredDivergence += apart * apart;
  }
  const divergence = Math.sqrt(squaredDivergence);
  check.divergence = divergence;
  if (divergence === 0) return true;
  let squaredSpread = 0;
  for (let i = 0; i < count; i++) {
    if (species[i] !== speciesId) continue;
    const base = i * TRAIT_COUNT;
    let along = 0;
    for (let t = 0; t < TRAIT_COUNT; t++) {
      const fromA = (traits[base + t] ?? 0) * (scales[t] ?? 0) - (averageA[t] ?? 0);
      along += fromA * ((averageB[t] ?? 0) - (averageA[t] ?? 0));
    }
    along /= divergence;
    const fromOwn = group[i] === 1 ? along - divergence : along;
    squaredSpread += fromOwn * fromOwn;
  }
  check.distinct = divergence >= SPECIATION_GAP_MULTIPLE * Math.sqrt(squaredSpread / members);

  // The smaller group, ties to B, and its Boid nearest its average.
  const smaller = countA < countB ? 0 : 1;
  const smallerAverage = smaller === 1 ? averageB : averageA;
  check.smallerCount = smaller === 1 ? countB : countA;
  let nearest = Infinity;
  for (let i = 0; i < count; i++) {
    if (species[i] !== speciesId || group[i] !== smaller) continue;
    inSmaller[i] = 1;
    const distance = squaredDistanceTo(smallerAverage, traits, i, scales);
    if (distance < nearest) {
      nearest = distance;
      check.seedBoid = i;
    }
  }
  return true;
}

/** The Boid of Species `speciesId` furthest from `point`, ties to the lowest index. */
function furthestFrom(
  check: SplitCheck,
  boids: BoidBuffers,
  speciesId: number,
  point: Float64Array,
): number {
  let furthest = -1;
  let furthestIndex = -1;
  for (let i = 0; i < boids.count; i++) {
    if (boids.species[i] !== speciesId) continue;
    const distance = squaredDistanceTo(point, boids.traits, i, check.scales);
    if (distance > furthest) {
      furthest = distance;
      furthestIndex = i;
    }
  }
  return furthestIndex;
}

/**
 * The squared distance from `point` to Boid i, in weighted Trait coordinates. A Trait's lowest
 * bound would cancel out of every difference, so coordinates leave it out.
 */
function squaredDistanceTo(
  point: Float64Array,
  traits: Float64Array,
  i: number,
  scales: Float64Array,
): number {
  const base = i * TRAIT_COUNT;
  let total = 0;
  for (let t = 0; t < TRAIT_COUNT; t++) {
    const apart = (traits[base + t] ?? 0) * (scales[t] ?? 0) - (point[t] ?? 0);
    total += apart * apart;
  }
  return total;
}

/** Writes Boid i's weighted Trait coordinates into `point`. */
function copyCoordinates(
  point: Float64Array,
  traits: Float64Array,
  i: number,
  scales: Float64Array,
): void {
  const base = i * TRAIT_COUNT;
  for (let t = 0; t < TRAIT_COUNT; t++) point[t] = (traits[base + t] ?? 0) * (scales[t] ?? 0);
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
