// Thicket's grass (GLOSSARY: Thicket): the texture Thicket is drawn in, in its Landscape's
// Palette, seeded from the Random Seed. It is overgrown grass: tall blades fanning up from tufts
// so close they crowd each other, over dark, clumpy depths. Stroky and upright where the Food
// Patches' Turf is a soft wash, so the two read apart. Kept free of PixiJS so it can be tested on
// its own; the renderer bakes it into a texture once per World and shows it only inside Thicket's
// outline.

import { rampColour } from "./colours";
import type { Palette } from "./palette";
import { decorationRandom, decorationSeed, fractalNoise } from "./seededNoise";
import { opaqueTexels, type BakedTexture } from "./texels";

/**
 * How opaque Thicket is drawn over the Ground and Food Patches beneath it: thick enough to read as
 * overgrown grass, while a Patch inside Thicket still shows faintly through.
 */
export const THICKET_ALPHA = 0.8;

// Blades are about a texel thick, so the grass is baked as fine as the World, unlike the soft
// Ground, and still shows its blades when stretched to the screen.
const GRASS_WORLD_UNITS_PER_TEXEL = 1;
// The depths between tufts clump in patches a little wider than a big Boid, between the Palette's
// dark Thicket tone and well short of its usual one.
const CLUMP_FEATURE_SIZE_WORLD_UNITS = 36;
const CLUMP_OCTAVES = 2;
const CLUMP_DARKEST_TONE = 0;
const CLUMP_LIGHTEST_TONE = 0.2;
// Tufts sit so close that each one's blades cross its neighbours', which is what makes the grass
// read as overgrown.
const SQUARE_WORLD_UNITS_PER_TUFT = 36;
const BLADES_PER_TUFT = { min: 6, max: 11 };
// A blade is tall beside a Boid, many times as long as it is thick.
const BLADE_LENGTH_WORLD_UNITS = { min: 10, max: 22 };
// A tuft's blades fan out from straight up, the whole tuft leaning a little one way, and each blade
// bends further that way towards its tip, as long grass droops.
const BLADE_FAN_RADIANS = 0.5;
const TUFT_LEAN_RADIANS = 0.35;
const BLADE_BEND_RADIANS = 0.4;
// Blades are drawn as points this far apart along them, close enough to leave no gaps.
const BLADE_STEP_WORLD_UNITS = 0.5;
// About this share of blades catch the light; the rest stand in shade.
const LIT_BLADE_SHARE = 0.4;
// Each blade darkens from its tip down to its root, where it meets the depths. Lit tips land near
// the Palette's light Thicket tone, shaded ones a little above its dark tone.
const BLADE_ROOT_TONE = 0.15;
const SHADED_TIP_TONE = { min: 0.2, max: 0.45 };
const LIT_TIP_TONE = { min: 0.8, max: 1 };

/**
 * The grass over a World `widthWorldUnits` by `heightWorldUnits` in `palette`, the same each time
 * for the same `randomSeed`. Every texel lies between the Palette's dark and light Thicket tones.
 */
export function thicketGrassTexture(
  palette: Palette,
  randomSeed: number,
  widthWorldUnits: number,
  heightWorldUnits: number,
): BakedTexture {
  const width = Math.ceil(widthWorldUnits / GRASS_WORLD_UNITS_PER_TEXEL);
  const height = Math.ceil(heightWorldUnits / GRASS_WORLD_UNITS_PER_TEXEL);
  // The tone of each texel a blade crosses, or NaN where none does: 0 is the Palette's dark Thicket
  // tone, a half its usual one, 1 its light one.
  const bladeTones = new Float32Array(width * height).fill(Number.NaN);

  const random = decorationRandom(randomSeed, "thicket");
  const between = (range: { min: number; max: number }): number =>
    range.min + (range.max - range.min) * random();
  const tufts = Math.round((widthWorldUnits * heightWorldUnits) / SQUARE_WORLD_UNITS_PER_TUFT);
  for (let tuft = 0; tuft < tufts; tuft++) {
    const rootX = random() * widthWorldUnits;
    const rootY = random() * heightWorldUnits;
    const leanRadians = (random() - 0.5) * 2 * TUFT_LEAN_RADIANS;
    const blades = Math.floor(between({ min: BLADES_PER_TUFT.min, max: BLADES_PER_TUFT.max + 1 }));
    for (let blade = 0; blade < blades; blade++) {
      const fanRadians = (random() - 0.5) * BLADE_FAN_RADIANS;
      const lengthWorldUnits = between(BLADE_LENGTH_WORLD_UNITS);
      const tipTone = random() < LIT_BLADE_SHARE ? between(LIT_TIP_TONE) : between(SHADED_TIP_TONE);
      const bendRadians = Math.sign(leanRadians + fanRadians) * BLADE_BEND_RADIANS;
      let x = rootX;
      let y = rootY;
      for (let along = 0; along <= lengthWorldUnits; along += BLADE_STEP_WORLD_UNITS) {
        const t = along / lengthWorldUnits;
        const column = Math.floor(x / GRASS_WORLD_UNITS_PER_TEXEL);
        const row = Math.floor(y / GRASS_WORLD_UNITS_PER_TEXEL);
        if (column < 0 || column >= width || row < 0 || row >= height) break;
        bladeTones[row * width + column] = BLADE_ROOT_TONE + (tipTone - BLADE_ROOT_TONE) * t;
        // Straight up is -y on screen; the blade bends more the nearer its tip.
        const headingRadians = -Math.PI / 2 + leanRadians + fanRadians + bendRadians * t * t;
        x += Math.cos(headingRadians) * BLADE_STEP_WORLD_UNITS;
        y += Math.sin(headingRadians) * BLADE_STEP_WORLD_UNITS;
      }
    }
  }

  const seed = decorationSeed(randomSeed, "thicket");
  const { base, dark, light } = palette.thicket;
  return opaqueTexels(
    widthWorldUnits,
    heightWorldUnits,
    GRASS_WORLD_UNITS_PER_TEXEL,
    (x, y, column, row) => {
      const blade = bladeTones[row * width + column] ?? Number.NaN;
      if (!Number.isNaN(blade)) return rampColour(dark, base, light, blade);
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
