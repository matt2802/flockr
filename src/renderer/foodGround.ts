// A Food Patch's ground: the organic, mottled earth a Patch is drawn as, tinted by its Food
// Richness in the Landscape's Palette. Kept free of PixiJS so it can be tested on its own.

import { FOOD_RICHNESS_BOUNDS } from "../core";
import type { BakedTexture } from "./bakedTexture";
import { blendColours, type Palette } from "./palette";
import { decorationSeed, fractalNoise, hashUnit } from "./seededNoise";

// The grain is soft, so it is baked coarser than the World and smoothed up to fit, as the Ground is.
const GRAIN_WORLD_UNITS_PER_TEXEL = 2;
// Clumps of growth a few times a big Boid's size across, so a Patch reads as grown ground rather
// than a wash, with a finer speckle of tufts over them.
const GRAIN_CLUMP_SIZE_WORLD_UNITS = 36;
const GRAIN_OCTAVES = 3;
// Fractal noise rarely strays far from its middle, so it is stretched to reach both ends in places.
const GRAIN_STRETCH = 1.8;
// The tufts, as a share of the way from the lightest shade to the darkest.
const GRAIN_TUFTS = 0.35;
// The darkest the grain shades a Patch's tint, as a share of it: dark enough to mottle it, light
// enough that even a poor Patch still stands out from the Ground.
const GRAIN_DARKEST = 0.72;

/**
 * The tint of a Food Patch's ground at Food Richness `richness`: the Palette's poor tone for the
 * poorest, its rich one for the richest. Food Richness spans a wide range and the user picks it on a
 * slider that steps by ratios, so the tint steps by ratios too.
 */
export function foodGroundTint(palette: Palette, richness: number): number {
  const { min, max } = FOOD_RICHNESS_BOUNDS;
  const t = Math.log(richness / min) / Math.log(max / min);
  return blendColours(palette.foodGround.rich, palette.foodGround.poor, clamp01(t));
}

/**
 * The grain of every Food Patch's ground in a World `widthWorldUnits` by `heightWorldUnits`, the
 * same each time for the same `randomSeed`: grey, from white down to a share of it, for each Patch
 * to be tinted through. One grain spans the World, so where Patches overlap their grain runs on
 * unbroken.
 */
export function foodGroundGrain(
  randomSeed: number,
  widthWorldUnits: number,
  heightWorldUnits: number,
): BakedTexture {
  const seed = decorationSeed(randomSeed, "foodGround");
  const width = Math.ceil(widthWorldUnits / GRAIN_WORLD_UNITS_PER_TEXEL);
  const height = Math.ceil(heightWorldUnits / GRAIN_WORLD_UNITS_PER_TEXEL);
  const pixels = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    const y = (row + 0.5) * GRAIN_WORLD_UNITS_PER_TEXEL;
    for (let column = 0; column < width; column++) {
      const x = (column + 0.5) * GRAIN_WORLD_UNITS_PER_TEXEL;
      const clump = fractalNoise(seed, x, y, GRAIN_CLUMP_SIZE_WORLD_UNITS, GRAIN_OCTAVES);
      const tuft = (hashUnit(seed, column, row) - 0.5) * GRAIN_TUFTS;
      const darkness = clamp01((clump - 0.5) * GRAIN_STRETCH + 0.5 + tuft);
      const shade = Math.round(255 * (1 - darkness * (1 - GRAIN_DARKEST)));
      const texel = (row * width + column) * 4;
      pixels[texel] = shade;
      pixels[texel + 1] = shade;
      pixels[texel + 2] = shade;
      pixels[texel + 3] = 0xff;
    }
  }
  return { width, height, worldUnitsPerTexel: GRAIN_WORLD_UNITS_PER_TEXEL, pixels };
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
