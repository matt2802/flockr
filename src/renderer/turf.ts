// Turf (GLOSSARY): the organic, mottled growth a Food Patch is drawn as, tinted by its Food
// Richness in the Landscape's Palette. Kept free of PixiJS so it can be tested on its own.

import { FOOD_RICHNESS_BOUNDS } from "../core";
import { clamp01, mixColours } from "./colours";
import type { Palette } from "./palette";
import { decorationSeed, fractalNoise, hashUnit, stretchNoise } from "./seededNoise";
import { opaqueTexels, type BakedTexture } from "./texels";

// The grain is soft, so it is baked coarser than the World and smoothed up to fit, as the Ground is.
const GRAIN_WORLD_UNITS_PER_TEXEL = 2;
// Clumps of growth a few times a big Boid's size across, so a Patch reads as grown ground rather
// than a wash, with a finer speckle of tufts over them.
const GRAIN_CLUMP_SIZE_WORLD_UNITS = 36;
const GRAIN_OCTAVES = 3;
// The tufts, as a share of the way from the lightest shade to the darkest.
const GRAIN_TUFTS = 0.35;
// The darkest the grain shades a Patch's tint, as a share of it: dark enough to mottle it, light
// enough that even a poor Patch still stands out from the Ground.
const GRAIN_DARKEST = 0.72;
const BLACK = 0x000000;
const WHITE = 0xffffff;

/**
 * The tint of a Food Patch's Turf at Food Richness `richness`: the Palette's poor tone for the
 * poorest, its rich one for the richest. Food Richness spans a wide range and the user picks it on a
 * slider that steps by ratios, so the tint steps by ratios too.
 */
export function turfTint(palette: Palette, richness: number): number {
  const { min, max } = FOOD_RICHNESS_BOUNDS;
  const t = Math.log(richness / min) / Math.log(max / min);
  return mixColours(palette.turf.poor, palette.turf.rich, clamp01(t));
}

/**
 * The grain of every Food Patch's Turf in a World `widthWorldUnits` by `heightWorldUnits`, the
 * same each time for the same `randomSeed`: grey, from white down to a share of it, for each Patch
 * to be tinted through. One grain spans the World, so where Patches overlap their grain runs on
 * unbroken.
 */
export function turfGrain(
  randomSeed: number,
  widthWorldUnits: number,
  heightWorldUnits: number,
): BakedTexture {
  const seed = decorationSeed(randomSeed, "turf");
  const darkest = mixColours(BLACK, WHITE, GRAIN_DARKEST);
  return opaqueTexels(
    widthWorldUnits,
    heightWorldUnits,
    GRAIN_WORLD_UNITS_PER_TEXEL,
    (x, y, column, row) => {
      const clump = fractalNoise(seed, x, y, GRAIN_CLUMP_SIZE_WORLD_UNITS, GRAIN_OCTAVES);
      const tuft = (hashUnit(seed, column, row) - 0.5) * GRAIN_TUFTS;
      return mixColours(WHITE, darkest, clamp01(stretchNoise(clump) + tuft));
    },
  );
}
