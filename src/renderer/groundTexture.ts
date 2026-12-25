// The Ground texture (GLOSSARY: Ground): the World's floor, shaded with faint seeded noise in its
// Landscape's Palette. Kept free of PixiJS so it can be tested on its own; the renderer bakes it
// into a texture once per World.

import { clamp01, rampColour } from "./colours";
import type { Palette } from "./palette";
import { decorationSeed, fractalNoise, hashUnit, stretchNoise } from "./seededNoise";
import { opaqueTexels, type BakedTexture } from "./texels";

// The texture is soft, so it is baked coarser than the World and smoothed up to fit the screen,
// which keeps baking it quick when a World opens.
const GROUND_WORLD_UNITS_PER_TEXEL = 2;
// The broad blotches are a few times wider than a Boid can see, so the Ground reads as uneven
// earth rather than a pattern.
const GROUND_FEATURE_SIZE_WORLD_UNITS = 160;
const GROUND_OCTAVES = 4;
// A fine, per-texel grain over the blotches, as a share of the way from dark to light.
const GROUND_GRAIN = 0.12;

/**
 * The Ground of a World `widthWorldUnits` by `heightWorldUnits` in `palette`, the same each time
 * for the same `randomSeed`. Every texel lies between the Palette's dark and light Ground tones.
 */
export function groundTexture(
  palette: Palette,
  randomSeed: number,
  widthWorldUnits: number,
  heightWorldUnits: number,
): BakedTexture {
  const seed = decorationSeed(randomSeed, "ground");
  const { base, dark, light } = palette.ground;
  return opaqueTexels(
    widthWorldUnits,
    heightWorldUnits,
    GROUND_WORLD_UNITS_PER_TEXEL,
    (x, y, column, row) => {
      const blotch = fractalNoise(seed, x, y, GROUND_FEATURE_SIZE_WORLD_UNITS, GROUND_OCTAVES);
      const grain = (hashUnit(seed, column, row) - 0.5) * GROUND_GRAIN;
      return rampColour(dark, base, light, clamp01(stretchNoise(blotch) + grain));
    },
  );
}
