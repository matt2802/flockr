// Thicket's scrub (GLOSSARY: Thicket): the texture Thicket is drawn in, in its Landscape's
// Palette, seeded from the Random Seed. It is tufts of short twig strokes over clumpy undergrowth,
// coarse and streaky where the Food Patches' Turf is a soft wash, so the two read apart. Kept
// free of PixiJS so it can be tested on its own; the renderer bakes it into a texture once per
// World and shows it only inside Thicket's outline.

import { rampColour } from "./colours";
import type { Palette } from "./palette";
import { decorationRandom, decorationSeed, fractalNoise } from "./seededNoise";
import { opaqueTexels, type BakedTexture } from "./texels";

/**
 * How opaque Thicket is drawn over the Food Patches beneath it, so a Patch inside Thicket still
 * shows through.
 */
export const THICKET_ALPHA = 0.34;

// Twigs are about a texel thick, so the scrub is baked as fine as the World, unlike the soft
// Ground, and still shows its strokes when stretched to the screen.
const SCRUB_WORLD_UNITS_PER_TEXEL = 1;
// The undergrowth between tufts clumps in patches a little wider than a big Boid, between the
// Palette's dark Thicket tone and a little past its usual one.
const CLUMP_FEATURE_SIZE_WORLD_UNITS = 36;
const CLUMP_OCTAVES = 2;
const CLUMP_DARKEST_TONE = 0.2;
const CLUMP_LIGHTEST_TONE = 0.6;
// Tufts sit close enough that their twigs cross, which is what makes the scrub read as dense.
const SQUARE_WORLD_UNITS_PER_TUFT = 70;
const TWIGS_PER_TUFT = { min: 4, max: 8 };
// A twig is a few times as long as it is thick, and short beside a Boid.
const TWIG_LENGTH_WORLD_UNITS = { min: 3, max: 8 };
// Twigs are drawn as points this far apart along them, close enough to leave no gaps.
const TWIG_STEP_WORLD_UNITS = 0.5;
// About this share of twigs are lit; the rest are shadowed.
const LIT_TWIG_SHARE = 0.4;
// Lit twigs land near the Palette's light Thicket tone, shadowed ones near its dark tone.
const SHADOWED_TWIG_TONE = { min: 0, max: 0.15 };
const LIT_TWIG_TONE = { min: 0.8, max: 1 };

/**
 * The scrub over a World `widthWorldUnits` by `heightWorldUnits` in `palette`, the same each time
 * for the same `randomSeed`. Every texel lies between the Palette's dark and light Thicket tones.
 */
export function thicketScrubTexture(
  palette: Palette,
  randomSeed: number,
  widthWorldUnits: number,
  heightWorldUnits: number,
): BakedTexture {
  const width = Math.ceil(widthWorldUnits / SCRUB_WORLD_UNITS_PER_TEXEL);
  const height = Math.ceil(heightWorldUnits / SCRUB_WORLD_UNITS_PER_TEXEL);
  // The tone of each texel a twig crosses, or NaN where none does: 0 is the Palette's dark Thicket
  // tone, a half its usual one, 1 its light one.
  const twigTones = new Float32Array(width * height).fill(Number.NaN);

  const random = decorationRandom(randomSeed, "thicket");
  const between = (range: { min: number; max: number }): number =>
    range.min + (range.max - range.min) * random();
  const tufts = Math.round((widthWorldUnits * heightWorldUnits) / SQUARE_WORLD_UNITS_PER_TUFT);
  for (let tuft = 0; tuft < tufts; tuft++) {
    const tuftX = random() * widthWorldUnits;
    const tuftY = random() * heightWorldUnits;
    const twigs = Math.floor(between({ min: TWIGS_PER_TUFT.min, max: TWIGS_PER_TUFT.max + 1 }));
    for (let twig = 0; twig < twigs; twig++) {
      const headingRadians = random() * 2 * Math.PI;
      const lengthWorldUnits = between(TWIG_LENGTH_WORLD_UNITS);
      const tone = random() < LIT_TWIG_SHARE ? between(LIT_TWIG_TONE) : between(SHADOWED_TWIG_TONE);
      const stepX = Math.cos(headingRadians) * TWIG_STEP_WORLD_UNITS;
      const stepY = Math.sin(headingRadians) * TWIG_STEP_WORLD_UNITS;
      for (let along = 0; along <= lengthWorldUnits; along += TWIG_STEP_WORLD_UNITS) {
        const t = along / TWIG_STEP_WORLD_UNITS;
        const column = Math.floor((tuftX + stepX * t) / SCRUB_WORLD_UNITS_PER_TEXEL);
        const row = Math.floor((tuftY + stepY * t) / SCRUB_WORLD_UNITS_PER_TEXEL);
        if (column < 0 || column >= width || row < 0 || row >= height) break;
        twigTones[row * width + column] = tone;
      }
    }
  }

  const seed = decorationSeed(randomSeed, "thicket");
  const { base, dark, light } = palette.thicket;
  return opaqueTexels(
    widthWorldUnits,
    heightWorldUnits,
    SCRUB_WORLD_UNITS_PER_TEXEL,
    (x, y, column, row) => {
      const twig = twigTones[row * width + column] ?? Number.NaN;
      if (!Number.isNaN(twig)) return rampColour(dark, base, light, twig);
      const clump = fractalNoise(seed, x, y, CLUMP_FEATURE_SIZE_WORLD_UNITS, CLUMP_OCTAVES);
      return rampColour(
        dark,
        base,
        light,
        CLUMP_DARKEST_TONE + (CLUMP_LIGHTEST_TONE - CLUMP_DARKEST_TONE) * clump,
      );
    },
  );
}
