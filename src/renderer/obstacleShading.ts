// Obstacles shaded as stony mounds in the Landscape's Palette, lit from the upper left and casting
// a soft shadow down and to the right. Each Obstacle is a dome; where Obstacles overlap their domes
// merge smoothly, so a Ridge of many discs reads as one mass. Kept free of PixiJS so it can be
// tested on its own; the renderer bakes it into a texture whenever the Obstacles change.

import type { Obstacle } from "../core";
import type { BakedTexture } from "./bakedTexture";
import { blendColours, type Palette } from "./palette";
import { decorationSeed, fractalNoise, hashUnit } from "./seededNoise";

// Baked coarser than the World and smoothed up to fit: the renderer draws each Obstacle's crisp
// edge itself and fills it with this, so only the soft shading inside comes from these texels.
const OBSTACLE_WORLD_UNITS_PER_TEXEL = 2;
// Light falls from the upper left, as is usual on screen, from partway up the sky, so a dome's lit
// flank is brighter than its flat top and its far flank falls into shade.
const LIGHT_ELEVATION_RADIANS = 0.55;
const LIGHT_X = -Math.SQRT1_2 * Math.cos(LIGHT_ELEVATION_RADIANS);
const LIGHT_Y = -Math.SQRT1_2 * Math.cos(LIGHT_ELEVATION_RADIANS);
const LIGHT_Z = Math.sin(LIGHT_ELEVATION_RADIANS);
// How tall an Obstacle's dome stands, as a share of its radius: each Obstacle gets its own between
// these, so some are low slabs and others rounded boulders.
const HEIGHT_RATIO = { min: 0.35, max: 0.8 } as const;
// How far the shading of each Obstacle is shifted, up or down, along the way from the Palette's
// shaded tone through its own to its lit one, so no two are shaded alike.
const TONE_SHIFT = 0.3;
// Where domes overlap they merge over about this width, rounding off the crease between them.
const MERGE_WORLD_UNITS = 3;
// A stony grain over the shading, strong enough to read without blotting out the light: pitting a
// few texels across, and a grit of single texels over it, about half as strong.
const GRAIN_SIZE_WORLD_UNITS = 7;
const GRAIN_OCTAVES = 3;
const GRAIN_STRENGTH = 0.5;
const GRIT_STRENGTH = GRAIN_STRENGTH / 2;
// The shadow falls away from the light, its own disc pushed out by a share of the dome's height,
// as a light partway up the sky would cast it. It darkens the Ground beneath translucently, so the
// Ground still shows through, and its edge is soft.
const SHADOW_REACH = 0.9;
const SHADOW_ALPHA = 0.5;
const SHADOW_SOFTNESS_WORLD_UNITS = 6;
// Mixed into the seed for each Obstacle's second hash, so its height and tone vary apart.
const TONE_SEED_MIX = 0x70e5;

/**
 * Every Obstacle's shading in a World `widthWorldUnits` by `heightWorldUnits`, the same each time
 * for the same `obstacles` and `randomSeed`: opaque over the Obstacles, in the Palette's Obstacle
 * tones, translucent black where they cast their shadows, and clear everywhere else. Each
 * Obstacle's looks are keyed on where it stands, so adding or removing one never changes another's.
 */
export function obstacleShading(
  palette: Palette,
  randomSeed: number,
  obstacles: readonly Obstacle[],
  widthWorldUnits: number,
  heightWorldUnits: number,
): BakedTexture {
  const seed = decorationSeed(randomSeed, "obstacles");
  const unit = OBSTACLE_WORLD_UNITS_PER_TEXEL;
  const width = Math.ceil(widthWorldUnits / unit);
  const height = Math.ceil(heightWorldUnits / unit);
  const texels = width * height;
  // Each texel's domes, summed as a smooth maximum: the sum of e^(height / MERGE_WORLD_UNITS).
  const domes = new Float64Array(texels);
  // Each texel's tone shift, shared out as its domes are, so tones blend where Obstacles merge.
  const tones = new Float64Array(texels);
  const shadows = new Float64Array(texels);

  for (const { x, y, radius } of obstacles) {
    const column = Math.round(x);
    const row = Math.round(y);
    const heightRatio =
      HEIGHT_RATIO.min + (HEIGHT_RATIO.max - HEIGHT_RATIO.min) * hashUnit(seed, column, row);
    const tone = (hashUnit(seed ^ TONE_SEED_MIX, column, row) - 0.5) * 2 * TONE_SHIFT;
    forTexelsNear(x, y, radius, (texel, distanceSquared) => {
      if (distanceSquared >= radius * radius) return;
      const dome = heightRatio * Math.sqrt(radius * radius - distanceSquared);
      const share = Math.exp(Math.min(dome / MERGE_WORLD_UNITS, 700));
      domes[texel] = (domes[texel] ?? 0) + share;
      tones[texel] = (tones[texel] ?? 0) + share * tone;
    });
    const reach = SHADOW_REACH * heightRatio * radius;
    const shadowX = x - (LIGHT_X / Math.hypot(LIGHT_X, LIGHT_Y)) * reach;
    const shadowY = y - (LIGHT_Y / Math.hypot(LIGHT_X, LIGHT_Y)) * reach;
    const shadowReach = radius + SHADOW_SOFTNESS_WORLD_UNITS / 2;
    forTexelsNear(shadowX, shadowY, shadowReach, (texel, distanceSquared) => {
      const beyond = Math.sqrt(distanceSquared) - radius;
      const shadow = clamp01(0.5 - beyond / SHADOW_SOFTNESS_WORLD_UNITS);
      shadows[texel] = Math.max(shadows[texel] ?? 0, shadow);
    });
  }

  /** The height of the merged domes at a texel, or 0 off every Obstacle or off the World. */
  function heightAt(column: number, row: number): number {
    if (column < 0 || row < 0 || column >= width || row >= height) return 0;
    const sum = domes[row * width + column] ?? 0;
    return sum > 0 ? MERGE_WORLD_UNITS * Math.log(sum) : 0;
  }

  // A flat top facing straight up is lit this much: the Palette's own Obstacle tone.
  const flatLight = LIGHT_Z;
  const { shadow: shaded, base, highlight } = palette.obstacle;
  const pixels = new Uint8Array(texels * 4);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const texel = row * width + column;
      const sum = domes[texel] ?? 0;
      const at = texel * 4;
      if (sum <= 0) {
        // Black, so the shadow only darkens what lies beneath.
        pixels[at + 3] = Math.round(255 * SHADOW_ALPHA * (shadows[texel] ?? 0));
        continue;
      }
      const slopeX = (heightAt(column + 1, row) - heightAt(column - 1, row)) / (2 * unit);
      const slopeY = (heightAt(column, row + 1) - heightAt(column, row - 1)) / (2 * unit);
      const light =
        Math.max(0, -slopeX * LIGHT_X - slopeY * LIGHT_Y + LIGHT_Z) / Math.hypot(slopeX, slopeY, 1);
      // From 0 in full shade through 1 at the Palette's own tone to 2 at its lit one.
      const lit = light < flatLight ? light / flatLight : 1 + (light - flatLight) / (1 - flatLight);
      const grain =
        (fractalNoise(
          seed,
          (column + 0.5) * unit,
          (row + 0.5) * unit,
          GRAIN_SIZE_WORLD_UNITS,
          GRAIN_OCTAVES,
        ) -
          0.5) *
        2 *
        GRAIN_STRENGTH;
      const grit = (hashUnit(seed, column, row) - 0.5) * 2 * GRIT_STRENGTH;
      const tone = Math.min(2, Math.max(0, lit + (tones[texel] ?? 0) / sum + grain + grit));
      const colour =
        tone < 1 ? blendColours(base, shaded, tone) : blendColours(highlight, base, tone - 1);
      pixels[at] = (colour >> 16) & 0xff;
      pixels[at + 1] = (colour >> 8) & 0xff;
      pixels[at + 2] = colour & 0xff;
      pixels[at + 3] = 0xff;
    }
  }
  return { width, height, worldUnitsPerTexel: unit, pixels };

  /** Calls `visit` for each texel whose centre lies within `reach` of (x, y), with its distance². */
  function forTexelsNear(
    x: number,
    y: number,
    reach: number,
    visit: (texel: number, distanceSquared: number) => void,
  ): void {
    const left = Math.max(0, Math.floor((x - reach) / unit));
    const right = Math.min(width - 1, Math.ceil((x + reach) / unit));
    const top = Math.max(0, Math.floor((y - reach) / unit));
    const bottom = Math.min(height - 1, Math.ceil((y + reach) / unit));
    for (let row = top; row <= bottom; row++) {
      const dy = (row + 0.5) * unit - y;
      for (let column = left; column <= right; column++) {
        const dx = (column + 0.5) * unit - x;
        const distanceSquared = dx * dx + dy * dy;
        if (distanceSquared <= reach * reach) visit(row * width + column, distanceSquared);
      }
    }
  }
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
