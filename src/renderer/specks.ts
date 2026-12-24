// Specks (GLOSSARY): pebbles and grass tufts scattered over the Ground from the Random Seed. They
// are decoration alone and change nothing inside the World (ADR 0002). Kept free of PixiJS so the
// scatter can be tested on its own.

import type { Obstacle } from "../core";
import { decorationRandom, decorationSeed, fractalNoise } from "./seededNoise";

export type SpeckKind = "pebble" | "tuft";

/** One Speck, in World units. */
export interface Speck {
  readonly kind: SpeckKind;
  readonly x: number;
  readonly y: number;
  /** How far it reaches from (x, y): a pebble's radius, or a tuft's blade length. */
  readonly radius: number;
  /** Which way it turns: a pebble's long side, or a tuft's lean. */
  readonly angleRadians: number;
  /** In [0, 1): which of the Palette's Speck colours it takes, the same share along the list. */
  readonly tone: number;
}

// Specks are scattered as candidates, one for each so many square World units, and kept where a
// clumping noise allows, so they gather in drifts and leave bare ground between rather than
// sprinkling evenly.
const SQUARE_WORLD_UNITS_PER_CANDIDATE = 1800;
// Noise above this keeps a candidate. It sits a little above the noise's middle, so Specks gather
// on less of the Ground than they leave bare.
const CLUMP_THRESHOLD = 0.55;
// Clumps are about as wide as a Food Patch.
const CLUMP_SIZE_WORLD_UNITS = 160;
const CLUMP_OCTAVES = 2;
// Pebbles are small beside a Boid; a tuft's blades are longer, but thin.
const PEBBLE_RADIUS_WORLD_UNITS = { min: 1.5, max: 3.2 };
const TUFT_RADIUS_WORLD_UNITS = { min: PEBBLE_RADIUS_WORLD_UNITS.max, max: 6 };
const TUFT_SHARE = 0.45;
/** How thick a tuft's blades are stroked, so they reach half this past their length. */
export const TUFT_BLADE_WIDTH_WORLD_UNITS = 1;

/**
 * The Specks on a World of `randomSeed`, `widthWorldUnits` by `heightWorldUnits`: each wholly
 * inside it and clear of every one of `obstacles`. The scatter depends on the Random Seed and the
 * World's size alone, and Obstacles only hide the Specks they touch, so adding or removing one
 * never moves the others.
 */
export function specksOf(
  randomSeed: number,
  widthWorldUnits: number,
  heightWorldUnits: number,
  obstacles: readonly Obstacle[],
): readonly Speck[] {
  const random = decorationRandom(randomSeed, "specks");
  const clumpSeed = decorationSeed(randomSeed, "specks");
  const candidates = Math.round(
    (widthWorldUnits * heightWorldUnits) / SQUARE_WORLD_UNITS_PER_CANDIDATE,
  );
  const specks: Speck[] = [];
  for (let candidate = 0; candidate < candidates; candidate++) {
    // Every candidate draws the same numbers, kept or not, so the next one's never shift.
    const kind: SpeckKind = random() < TUFT_SHARE ? "tuft" : "pebble";
    const bounds = kind === "tuft" ? TUFT_RADIUS_WORLD_UNITS : PEBBLE_RADIUS_WORLD_UNITS;
    const radius = bounds.min + random() * (bounds.max - bounds.min);
    // How far it is drawn from where it lies, which must stay inside the World and off Obstacles.
    const reach = kind === "tuft" ? radius + TUFT_BLADE_WIDTH_WORLD_UNITS / 2 : radius;
    const x = reach + random() * (widthWorldUnits - 2 * reach);
    const y = reach + random() * (heightWorldUnits - 2 * reach);
    const angleRadians = random() * 2 * Math.PI;
    const tone = random();
    if (fractalNoise(clumpSeed, x, y, CLUMP_SIZE_WORLD_UNITS, CLUMP_OCTAVES) < CLUMP_THRESHOLD) {
      continue;
    }
    if (touchesAny(obstacles, x, y, reach)) continue;
    specks.push({ kind, x, y, radius, angleRadians, tone });
  }
  return specks;
}

function touchesAny(obstacles: readonly Obstacle[], x: number, y: number, reach: number): boolean {
  for (const obstacle of obstacles) {
    const touching = obstacle.radius + reach;
    const dx = x - obstacle.x;
    const dy = y - obstacle.y;
    if (dx * dx + dy * dy < touching * touching) return true;
  }
  return false;
}
