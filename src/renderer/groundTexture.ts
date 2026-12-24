// The Ground texture (GLOSSARY: Ground): the World's floor, shaded with faint seeded noise in its
// Landscape's Palette. Kept free of PixiJS so it can be tested on its own; the renderer bakes it
// into a texture once per World.

import type { Palette } from "./palette";
import { decorationSeed, fractalNoise, hashUnit } from "./seededNoise";

/** A Ground texture's texels, row by row, four bytes (red, green, blue, alpha) each. */
export interface GroundTexture {
  readonly width: number;
  readonly height: number;
  /** How many World units each texel spans, along each side. */
  readonly worldUnitsPerTexel: number;
  readonly pixels: Uint8Array;
}

// The texture is soft, so it is baked coarser than the World and smoothed up to fit the screen,
// which keeps baking it quick when a World opens.
const GROUND_WORLD_UNITS_PER_TEXEL = 2;
// The broad blotches are a few times wider than a Boid can see, so the Ground reads as uneven
// earth rather than a pattern.
const GROUND_FEATURE_SIZE_WORLD_UNITS = 160;
const GROUND_OCTAVES = 4;
// Fractal noise rarely strays far from its middle, so it is stretched to reach the Palette's dark
// and light tones in places.
const GROUND_NOISE_STRETCH = 1.8;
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
): GroundTexture {
  const seed = decorationSeed(randomSeed, "ground");
  const width = Math.ceil(widthWorldUnits / GROUND_WORLD_UNITS_PER_TEXEL);
  const height = Math.ceil(heightWorldUnits / GROUND_WORLD_UNITS_PER_TEXEL);
  const pixels = new Uint8Array(width * height * 4);
  const { base, dark, light } = palette.ground;
  for (let row = 0; row < height; row++) {
    const y = (row + 0.5) * GROUND_WORLD_UNITS_PER_TEXEL;
    for (let column = 0; column < width; column++) {
      const x = (column + 0.5) * GROUND_WORLD_UNITS_PER_TEXEL;
      const blotch = fractalNoise(seed, x, y, GROUND_FEATURE_SIZE_WORLD_UNITS, GROUND_OCTAVES);
      const grain = (hashUnit(seed, column, row) - 0.5) * GROUND_GRAIN;
      const shade = clamp01((blotch - 0.5) * GROUND_NOISE_STRETCH + 0.5 + grain);
      // Below the middle, shade from dark up to the base; above it, from the base up to light.
      const colour =
        shade < 0.5
          ? mixColours(dark, base, shade * 2)
          : mixColours(base, light, (shade - 0.5) * 2);
      const texel = (row * width + column) * 4;
      pixels[texel] = (colour >> 16) & 0xff;
      pixels[texel + 1] = (colour >> 8) & 0xff;
      pixels[texel + 2] = colour & 0xff;
      pixels[texel + 3] = 0xff;
    }
  }
  return { width, height, worldUnitsPerTexel: GROUND_WORLD_UNITS_PER_TEXEL, pixels };
}

/** The colour `t` of the way from `from` to `to`, channel by channel. */
function mixColours(from: number, to: number, t: number): number {
  let mixed = 0;
  for (let shift = 0; shift <= 16; shift += 8) {
    const start = (from >> shift) & 0xff;
    const end = (to >> shift) & 0xff;
    mixed |= Math.round(start + (end - start) * t) << shift;
  }
  return mixed;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
