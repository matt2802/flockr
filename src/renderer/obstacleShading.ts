// Obstacles shaded as weathered stone in the Landscape's Palette, lit from the upper left and
// casting a soft shadow down and to the right. The shadows are kept apart from the shading so the
// renderer can lay them on the Ground beneath Food, Carcasses and trails, and the Obstacles above
// them. Kept free of PixiJS so it can be tested on its own; the renderer bakes it into a texture
// whenever the Obstacles change.
//
// Overlapping Obstacles are shaded as one mass, never disc by disc: a Ridge is many overlapping
// discs, and shading each as its own dome, with its own lit and shaded flanks, made a Ridge read as
// a row of segments. So the stone's height comes from how far each point lies inside the whole
// mass, smoothed so its form runs on unbroken past the notches between its discs, and the light
// falls on that one surface. Its edge cuts that surface, marked all round by one thin, dark
// outline, so no disc shows a rim of its own. The blocks it is cracked into, its lumps, cracks and
// mottling, and the wander of its edge all come from noise keyed on where they lie in the World,
// so the same Obstacles and Random Seed are always drawn alike, and adding or removing one Obstacle
// never changes another's looks, unless the two touch.

import type { Obstacle } from "../core";
import { clamp01, rampColour } from "./colours";
import type { Palette } from "./palette";
import { decorationSeed, fractalNoise, hashUnit } from "./seededNoise";
import { clearTexels, setTexel, type BakedTexture } from "./texels";

// Baked as fine as the World, so the edge the renderer shows is the texture's own, crisp enough
// to sit where Boids meet the Obstacle.
const OBSTACLE_WORLD_UNITS_PER_TEXEL = 1;
// Light falls from the upper left, as is usual on screen, from partway up the sky, so a mass's lit
// flank is brighter than its flat top and its far flank falls into shade.
const LIGHT_ELEVATION_RADIANS = 0.55;
const LIGHT_X = -Math.SQRT1_2 * Math.cos(LIGHT_ELEVATION_RADIANS);
const LIGHT_Y = -Math.SQRT1_2 * Math.cos(LIGHT_ELEVATION_RADIANS);
const LIGHT_Z = Math.sin(LIGHT_ELEVATION_RADIANS);

// Where Obstacles meet, their edges are joined over about this width, so the notch between two
// overlapping discs is a little rounded rather than a sharp point. It fills the notch only by a
// share of this, so the edge stays close to the discs that Boids collide with.
const JOIN_SOFTNESS_WORLD_UNITS = 0.8;
// The edge wanders in and out of the discs, so a lone Obstacle reads as a boulder rather than a
// perfect circle, and the notches along a Ridge differ in depth rather than repeating like
// segments: broadly, in swells about as wide as a Ridge's notches are apart, and finely, in bumps
// a few World units across. Kept small, so the edge stays close to the discs.
const EDGE_SWELL_WORLD_UNITS = 1.1;
const EDGE_SWELL_SIZE_WORLD_UNITS = 24;
const EDGE_BUMP_WORLD_UNITS = 0.5;
const EDGE_BUMP_SIZE_WORLD_UNITS = 4;
/**
 * The furthest the drawn edge of an Obstacle can reach beyond its disc: the join where three
 * Obstacles meet, the edge's wander and the half texel over which the edge is smoothed.
 */
export const OBSTACLE_EDGE_REACH_WORLD_UNITS =
  JOIN_SOFTNESS_WORLD_UNITS * Math.log(3) +
  EDGE_SWELL_WORLD_UNITS +
  EDGE_BUMP_WORLD_UNITS +
  OBSTACLE_WORLD_UNITS_PER_TEXEL / 2;

// The stone rises in a rounded shoulder, this far across, and is about flat beyond, so a Ridge is a
// long ridge whose crest runs on unbroken past the notches between its discs, and a lone Obstacle
// as wide as a Ridge is a low boulder. Its height is a share of the shoulder's width.
const SHOULDER_WORLD_UNITS = 26;
const HEIGHT_SHARE = 0.5;
// The stone's shape is smoothed over about this width before it is lit: wider than the notches
// along a Ridge are apart, so that no crease runs in from each notch, where the nearest edge
// switches from one disc's to the next's, and the Ridge's flanks and crest run on unbroken past
// its notches, as a long mass's would.
const SMOOTHING_WORLD_UNITS = 32;
const STONE_HEIGHT_WORLD_UNITS = SHOULDER_WORLD_UNITS * HEIGHT_SHARE;
// Around the smoothed shape's edge the stone rises over this width to a share of its height, so it
// stands up from the Ground even where its broad form has not yet begun to rise. The rise begins a
// little outside the smoothed shape, so it is under way by the tips of the discs that poke past
// it, and the stone's own edge, where it cuts that surface, never lights up as a rim of its own.
const BEVEL_WORLD_UNITS = 8;
const BEVEL_OFFSET_WORLD_UNITS = BEVEL_WORLD_UNITS * 0.75;
const BEVEL_SHARE = 0.3;
// Its rough surface fades in over this width from where the rise begins.
const ROUGH_FADE_WORLD_UNITS = BEVEL_OFFSET_WORLD_UNITS;
// One thin, dark outline marks the stone's edge all round, whichever way the light falls there.
const OUTLINE_WORLD_UNITS = 1.5;
const OUTLINE_DARKEN = 0.3;
// Broad lumps and hollows on the stone, about as wide as the shoulder, rising and falling by a
// share of its height; and a rough surface of small facets over them, a few World units across.
const LUMP_SIZE_WORLD_UNITS = SHOULDER_WORLD_UNITS;
const LUMP_SHARE = 0.45;
const FACET_SIZE_WORLD_UNITS = 5;
const FACET_SHARE = 0.12;
// The stone is broken into blocks, each a little tilted its own way, with a groove where two meet:
// blocks a few times smaller than an Obstacle, and laid out over the World rather than per
// Obstacle, so they run on across the notches between overlapping Obstacles as if one mass had
// cracked, and a lone Obstacle splits into a few. Each tilts by up to a share of the stone's height
// across its width, and its grooves sink by a share of that height.
const BLOCK_SIZE_WORLD_UNITS = 30;
const BLOCK_TILT_SHARE = 0.5;
const BLOCK_GROOVE_SHARE = 0.12;
const BLOCK_GROOVE_WORLD_UNITS = 1.8;
// The blocks' outlines are warped by noise, up to this far, so they are irregular rather than the
// straight-sided cells of a honeycomb; and their grooves run only in places, breaking off between.
const BLOCK_WARP_WORLD_UNITS = 7;
const BLOCK_WARP_SIZE_WORLD_UNITS = 14;
const BLOCK_GROOVE_SPREAD_SHARE = 0.55;

// The stone's colour: weathered patches lighter and darker than its own tone, as wide as a few
// lumps; a fine grain over them; dark cracks, thin, winding and broken; and scattered pale flecks
// of mineral. Each shifts the tone along the Palette's ramp from shaded through lit, so the stone
// is only ever drawn in its Obstacle tones.
const WEATHERING_SIZE_WORLD_UNITS = LUMP_SIZE_WORLD_UNITS * 2;
const WEATHERING_STRENGTH = 0.26;
const GRAIN_SIZE_WORLD_UNITS = 3;
const GRAIN_STRENGTH = 0.07;
const GRIT_STRENGTH = GRAIN_STRENGTH / 2;
const CRACK_SIZE_WORLD_UNITS = LUMP_SIZE_WORLD_UNITS;
// How close to the middle of the crack noise counts as a crack: the smaller, the thinner.
const CRACK_WIDTH_SHARE = 0.06;
// Where cracks run at all: the share of the stone, in wider patches, where they break off.
const CRACK_SPREAD_SIZE_WORLD_UNITS = CRACK_SIZE_WORLD_UNITS * 1.5;
const CRACK_SPREAD_SHARE = 0.5;
const CRACK_DARKEN = 0.45;
const FLECK_CHANCE = 0.006;
const FLECK_LIGHTEN = 0.2;

// The shadow falls away from the light, the mass's own shape pushed out a little more than the
// stone is tall, as a light partway up the sky would cast it. It darkens the Ground beneath
// translucently, so the Ground still shows through, and its edge is soft.
const SHADOW_REACH_WORLD_UNITS = STONE_HEIGHT_WORLD_UNITS * 1.4;
const SHADOW_ALPHA = 0.5;
const SHADOW_SOFTNESS_WORLD_UNITS = 6;

// Mixed into the Obstacles' seed, so each kind of noise draws its own numbers.
const EDGE_SEED_MIX = 0xed6e;
const BLOCK_SEED_MIX = 0xb10c;
const FACET_SEED_MIX = 0xfac7;
const WEATHERING_SEED_MIX = 0x3ea7;
const GRAIN_SEED_MIX = 0x6a1d;
const CRACK_SEED_MIX = 0xc4ac;
const CRACK_SPREAD_SEED_MIX = 0xc5ad;
const FLECK_SEED_MIX = 0xf1ec;

/** The Obstacles' looks, each laid over the World. */
export interface ObstacleShading {
  /** Opaque over the Obstacles, in the Palette's Obstacle tones, and clear everywhere else. */
  readonly shading: BakedTexture;
  /** Translucent black where the Obstacles cast their shadows, and clear everywhere else. */
  readonly shadows: BakedTexture;
}

/**
 * Every Obstacle's shading and shadow in a World `widthWorldUnits` by `heightWorldUnits`, the same
 * each time for the same `obstacles` and `randomSeed`.
 */
export function obstacleShading(
  palette: Palette,
  randomSeed: number,
  obstacles: readonly Obstacle[],
  widthWorldUnits: number,
  heightWorldUnits: number,
): ObstacleShading {
  const seed = decorationSeed(randomSeed, "obstacles");
  const worldUnitsPerTexel = OBSTACLE_WORLD_UNITS_PER_TEXEL;
  const shading = clearTexels(widthWorldUnits, heightWorldUnits, worldUnitsPerTexel);
  const shadowTexels = clearTexels(widthWorldUnits, heightWorldUnits, worldUnitsPerTexel);
  const { width, height } = shading;
  const texels = width * height;

  // How far each texel lies outside the Obstacles' joined edge, negative inside: the smooth
  // minimum, over every Obstacle near enough to matter, of how far it lies outside that one's
  // disc. Gathered as a sum of e^(-distance / JOIN_SOFTNESS_WORLD_UNITS), which, unlike a plain
  // minimum, rounds the notch where two discs meet, and comes out the same in any order.
  const joined = new Float64Array(texels);
  const reach = SHADOW_REACH_WORLD_UNITS + SHADOW_SOFTNESS_WORLD_UNITS + worldUnitsPerTexel;
  for (const { x, y, radius } of obstacles) {
    forTexelsNear(x, y, radius + reach, (texel, distanceSquared) => {
      const outside = Math.sqrt(distanceSquared) - radius;
      joined[texel] = (joined[texel] ?? 0) + Math.exp(-outside / JOIN_SOFTNESS_WORLD_UNITS);
    });
  }
  const outsideBy = (texel: number): number => {
    const sum = joined[texel] ?? 0;
    return sum > 0 ? -JOIN_SOFTNESS_WORLD_UNITS * Math.log(sum) : Infinity;
  };

  // The stone's edge, wandering a little about the joined one: how far each texel lies outside it,
  // negative inside, and how much of each texel it fills.
  const edgeSeed = seed ^ EDGE_SEED_MIX;
  const outsideEdge = new Float64Array(texels).fill(Infinity);
  const filled = new Float64Array(texels);
  const wanderMost = EDGE_SWELL_WORLD_UNITS + EDGE_BUMP_WORLD_UNITS;
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const texel = row * width + column;
      const outside = outsideBy(texel);
      if (outside > wanderMost + worldUnitsPerTexel) continue;
      const x = (column + 0.5) * worldUnitsPerTexel;
      const y = (row + 0.5) * worldUnitsPerTexel;
      const swell = (fractalNoise(edgeSeed, x, y, EDGE_SWELL_SIZE_WORLD_UNITS, 2) - 0.5) * 2;
      const bump = (fractalNoise(edgeSeed, x, y, EDGE_BUMP_SIZE_WORLD_UNITS, 2) - 0.5) * 2;
      const wander = swell * EDGE_SWELL_WORLD_UNITS + bump * EDGE_BUMP_WORLD_UNITS;
      outsideEdge[texel] = outside + wander;
      filled[texel] = clamp01(0.5 - (outside + wander) / worldUnitsPerTexel);
    }
  }

  // How far inside the stone each texel lies, to its nearest edge, in World units, smoothed: or
  // outside it, negative, up to twice the smoothing's width. Smoothing a straight edge's distances
  // leaves them as they were, so only the notches and creases are softened.
  const smoothed = distancesInside(filled, width, height);
  for (let texel = 0; texel < texels; texel++) {
    const depth = (smoothed[texel] ?? 0) * worldUnitsPerTexel;
    smoothed[texel] =
      depth > 0 ? depth : -Math.min(Math.max(0, outsideBy(texel)), 2 * SMOOTHING_WORLD_UNITS);
  }
  smooth(smoothed, width, height, Math.round(SMOOTHING_WORLD_UNITS / (2 * worldUnitsPerTexel)));

  // The stone's height, from the smoothed shape alone, so it runs on unbroken past the notches
  // between Obstacles: its rise and broad form, and the blocks, lumps and facets over them. It
  // runs on a little past the stone's edge, so the edge cuts the surface rather than bending it.
  const facetSeed = seed ^ FACET_SEED_MIX;
  const blockSeed = seed ^ BLOCK_SEED_MIX;
  const heights = new Float64Array(texels);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const texel = row * width + column;
      const within = (smoothed[texel] ?? 0) + BEVEL_OFFSET_WORLD_UNITS;
      if (within <= 0) continue;
      const x = (column + 0.5) * worldUnitsPerTexel;
      const y = (row + 0.5) * worldUnitsPerTexel;
      const form = shoulderOf(clamp01((smoothed[texel] ?? 0) / SHOULDER_WORLD_UNITS));
      const bevel = easeOf(clamp01(within / BEVEL_WORLD_UNITS));
      const block = blockAt(x, y);
      const rough = clamp01(within / ROUGH_FADE_WORLD_UNITS);
      const lumps = (fractalNoise(seed, x, y, LUMP_SIZE_WORLD_UNITS, 3) - 0.5) * 2 * LUMP_SHARE;
      const facets =
        (fractalNoise(facetSeed, x, y, FACET_SIZE_WORLD_UNITS, 2) - 0.5) * 2 * FACET_SHARE;
      heights[texel] =
        STONE_HEIGHT_WORLD_UNITS *
        (bevel * (BEVEL_SHARE + (1 - BEVEL_SHARE) * form) +
          rough * (lumps + facets + block.tilt - BLOCK_GROOVE_SHARE * block.groove));
    }
  }

  /** The stone's height at a texel, or 0 well off the stone or off the World. */
  function heightAt(column: number, row: number): number {
    if (column < 0 || row < 0 || column >= width || row >= height) return 0;
    return heights[row * width + column] ?? 0;
  }

  // A flat top facing straight up is lit this much: the Palette's own Obstacle tone.
  const flatLight = LIGHT_Z;
  const { shadow: shaded, base, highlight } = palette.obstacle;
  const towardsLight = Math.hypot(LIGHT_X, LIGHT_Y);
  const shadowColumns = Math.round((LIGHT_X / towardsLight) * SHADOW_REACH_WORLD_UNITS);
  const shadowRows = Math.round((LIGHT_Y / towardsLight) * SHADOW_REACH_WORLD_UNITS);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const texel = row * width + column;
      // A texel lies in shadow where the stone stands nearer the light by the shadow's reach.
      const castFrom = texelAt(column + shadowColumns, row + shadowRows);
      if (castFrom !== undefined) {
        // Cast by the smoothed shape, so the notches along a Ridge's far side lie in its shade.
        const outside = Math.min(outsideBy(castFrom), -(smoothed[castFrom] ?? 0));
        const shadow = clamp01(0.5 - outside / SHADOW_SOFTNESS_WORLD_UNITS);
        // Black, so the shadow only darkens what lies beneath.
        setTexel(shadowTexels, texel, 0x000000, SHADOW_ALPHA * shadow);
      }
      const fill = filled[texel] ?? 0;
      if (fill <= 0) continue;
      const x = (column + 0.5) * worldUnitsPerTexel;
      const y = (row + 0.5) * worldUnitsPerTexel;
      const slopeX =
        (heightAt(column + 1, row) - heightAt(column - 1, row)) / (2 * worldUnitsPerTexel);
      const slopeY =
        (heightAt(column, row + 1) - heightAt(column, row - 1)) / (2 * worldUnitsPerTexel);
      const light =
        Math.max(0, -slopeX * LIGHT_X - slopeY * LIGHT_Y + LIGHT_Z) / Math.hypot(slopeX, slopeY, 1);
      // From 0 in full shade through 1 at the Palette's own tone to 2 at its lit one.
      const lit = light < flatLight ? light / flatLight : 1 + (light - flatLight) / (1 - flatLight);
      const weathering =
        (fractalNoise(seed ^ WEATHERING_SEED_MIX, x, y, WEATHERING_SIZE_WORLD_UNITS, 3) - 0.5) *
        2 *
        WEATHERING_STRENGTH;
      const grain =
        (fractalNoise(seed ^ GRAIN_SEED_MIX, x, y, GRAIN_SIZE_WORLD_UNITS, 2) - 0.5) *
        2 *
        GRAIN_STRENGTH;
      const grit = (hashUnit(seed, column, row) - 0.5) * 2 * GRIT_STRENGTH;
      const fleck = hashUnit(seed ^ FLECK_SEED_MIX, column, row) < FLECK_CHANCE ? FLECK_LIGHTEN : 0;
      const insideEdge = -(outsideEdge[texel] ?? 0);
      const outline = OUTLINE_DARKEN * (1 - clamp01(insideEdge / OUTLINE_WORLD_UNITS));
      const tone = clamp01(
        lit / 2 + weathering + grain + grit + fleck - CRACK_DARKEN * crackAt(x, y) - outline,
      );
      setTexel(shading, texel, rampColour(shaded, base, highlight, tone), fill);
    }
  }
  return { shading, shadows: shadowTexels };

  /**
   * The block of stone the World point (x, y) lies in: how far its tilt raises or lowers it there,
   * as a share of the stone's height, and how deep in the groove between it and the next block it
   * lies, from 0 clear of the groove to 1 at its bottom. Blocks are the cells around points
   * scattered one to each square of the World BLOCK_SIZE_WORLD_UNITS across.
   */
  function blockAt(worldX: number, worldY: number): { tilt: number; groove: number } {
    const warpX = fractalNoise(blockSeed + 4, worldX, worldY, BLOCK_WARP_SIZE_WORLD_UNITS, 2);
    const warpY = fractalNoise(blockSeed + 5, worldX, worldY, BLOCK_WARP_SIZE_WORLD_UNITS, 2);
    const x = worldX + (warpX - 0.5) * 2 * BLOCK_WARP_WORLD_UNITS;
    const y = worldY + (warpY - 0.5) * 2 * BLOCK_WARP_WORLD_UNITS;
    const squareX = Math.floor(x / BLOCK_SIZE_WORLD_UNITS);
    const squareY = Math.floor(y / BLOCK_SIZE_WORLD_UNITS);
    let nearest = Infinity;
    let next = Infinity;
    let tilt = 0;
    for (let aroundY = squareY - 1; aroundY <= squareY + 1; aroundY++) {
      for (let aroundX = squareX - 1; aroundX <= squareX + 1; aroundX++) {
        const pointX = (aroundX + hashUnit(blockSeed, aroundX, aroundY)) * BLOCK_SIZE_WORLD_UNITS;
        const pointY =
          (aroundY + hashUnit(blockSeed + 1, aroundX, aroundY)) * BLOCK_SIZE_WORLD_UNITS;
        const distance = Math.hypot(x - pointX, y - pointY);
        if (distance < nearest) {
          next = nearest;
          nearest = distance;
          const slopeX = (hashUnit(blockSeed + 2, aroundX, aroundY) - 0.5) * 2;
          const slopeY = (hashUnit(blockSeed + 3, aroundX, aroundY) - 0.5) * 2;
          tilt =
            (BLOCK_TILT_SHARE * (slopeX * (x - pointX) + slopeY * (y - pointY))) /
            BLOCK_SIZE_WORLD_UNITS;
        } else if (distance < next) {
          next = distance;
        }
      }
    }
    // Halfway between the two nearest points lies the groove: (next - nearest) / 2 from it.
    const groove = 1 - clamp01((next - nearest) / (2 * BLOCK_GROOVE_WORLD_UNITS));
    const spread = clamp01(
      (fractalNoise(blockSeed + 6, worldX, worldY, BLOCK_SIZE_WORLD_UNITS, 2) -
        (1 - BLOCK_GROOVE_SPREAD_SHARE)) /
        (BLOCK_GROOVE_SPREAD_SHARE / 3),
    );
    return { tilt, groove: groove * groove * spread };
  }

  /** How much of a crack runs through the World point (x, y), from 0 for none to 1. */
  function crackAt(x: number, y: number): number {
    const spread =
      (fractalNoise(seed ^ CRACK_SPREAD_SEED_MIX, x, y, CRACK_SPREAD_SIZE_WORLD_UNITS, 2) -
        (1 - CRACK_SPREAD_SHARE)) /
      CRACK_SPREAD_SHARE;
    if (spread <= 0) return 0;
    const middle = Math.abs(
      fractalNoise(seed ^ CRACK_SEED_MIX, x, y, CRACK_SIZE_WORLD_UNITS, 2) - 0.5,
    );
    return clamp01(1 - middle / CRACK_WIDTH_SHARE) * clamp01(spread * 3);
  }

  /** Texel number of (column, row), or undefined off the World. */
  function texelAt(column: number, row: number): number | undefined {
    if (column < 0 || row < 0 || column >= width || row >= height) return undefined;
    return row * width + column;
  }

  /** Calls `visit` for each texel whose centre lies within `within` of (x, y), with its distance². */
  function forTexelsNear(
    x: number,
    y: number,
    within: number,
    visit: (texel: number, distanceSquared: number) => void,
  ): void {
    const left = Math.max(0, Math.floor((x - within) / worldUnitsPerTexel));
    const right = Math.min(width - 1, Math.ceil((x + within) / worldUnitsPerTexel));
    const top = Math.max(0, Math.floor((y - within) / worldUnitsPerTexel));
    const bottom = Math.min(height - 1, Math.ceil((y + within) / worldUnitsPerTexel));
    for (let row = top; row <= bottom; row++) {
      const dy = (row + 0.5) * worldUnitsPerTexel - y;
      for (let column = left; column <= right; column++) {
        const dx = (column + 0.5) * worldUnitsPerTexel - x;
        const distanceSquared = dx * dx + dy * dy;
        if (distanceSquared <= within * within) visit(row * width + column, distanceSquared);
      }
    }
  }
}

/** The stone's rounded shoulder, from 0 at its edge to 1 a shoulder's width in, where it levels. */
function shoulderOf(across: number): number {
  return 1 - (1 - across) * (1 - across);
}

/** Eases from 0 to 1 as `across` does, levelling off at both ends. */
function easeOf(across: number): number {
  return across * across * (3 - 2 * across);
}

/**
 * Smooths `values`, laid out `width` by `height`, in place: each becomes about the average of
 * those within `radius` texels of it, by two box averages along the rows and two down the columns,
 * which come close to a bell curve. Past the edges each line is taken to go on as it ends.
 */
function smooth(values: Float64Array, width: number, height: number, radius: number): void {
  if (radius < 1) return;
  const longest = Math.max(width, height);
  const line = new Float64Array(longest);
  const averaged = new Float64Array(longest);
  const across = (start: number, stride: number, length: number): void => {
    for (let at = 0; at < length; at++) line[at] = values[start + at * stride] ?? 0;
    for (let pass = 0; pass < 2; pass++) {
      const valueAt = (at: number): number => line[Math.min(length - 1, Math.max(0, at))] ?? 0;
      let sum = 0;
      for (let at = -radius; at <= radius; at++) sum += valueAt(at);
      for (let at = 0; at < length; at++) {
        averaged[at] = sum / (2 * radius + 1);
        sum += valueAt(at + radius + 1) - valueAt(at - radius);
      }
      line.set(averaged.subarray(0, length));
    }
    for (let at = 0; at < length; at++) values[start + at * stride] = line[at] ?? 0;
  };
  for (let row = 0; row < height; row++) across(row * width, 1, width);
  for (let column = 0; column < width; column++) across(column, width, height);
}

/**
 * For each texel at least half `filled`, how many texels it lies from the nearest one that isn't,
 * and 0 for the rest: the exact distance, found in two sweeps, along the rows and then down the
 * columns (Felzenszwalb and Huttenlocher's distance transform).
 */
function distancesInside(filled: Float64Array, width: number, height: number): Float64Array {
  const far = (width + height) ** 2;
  const squared = new Float64Array(width * height);
  for (let texel = 0; texel < squared.length; texel++) {
    squared[texel] = (filled[texel] ?? 0) >= 0.5 ? far : 0;
  }
  const longest = Math.max(width, height);
  const line = new Float64Array(longest);
  const swept = new Float64Array(longest);
  const parabolas = new Int32Array(longest);
  const bounds = new Float64Array(longest + 1);
  const sweep = (start: number, stride: number, length: number): void => {
    for (let at = 0; at < length; at++) line[at] = squared[start + at * stride] ?? 0;
    sweepLine(line, length, swept, parabolas, bounds);
    for (let at = 0; at < length; at++) squared[start + at * stride] = swept[at] ?? 0;
  };
  for (let row = 0; row < height; row++) sweep(row * width, 1, width);
  for (let column = 0; column < width; column++) sweep(column, width, height);
  for (let texel = 0; texel < squared.length; texel++) {
    squared[texel] = Math.sqrt(squared[texel] ?? 0);
  }
  return squared;
}

/**
 * The squared distance transform of one line of `length` values from `line` into `swept`: for each
 * place, the least of `line` at any other place plus the squared distance to it. `parabolas` and
 * `bounds` are working room, at least `length` and `length + 1` long.
 */
function sweepLine(
  line: Float64Array,
  length: number,
  swept: Float64Array,
  parabolas: Int32Array,
  bounds: Float64Array,
): void {
  let last = 0;
  parabolas[0] = 0;
  bounds[0] = -Infinity;
  bounds[1] = Infinity;
  const meet = (from: number, to: number): number =>
    ((line[to] ?? 0) + to * to - ((line[from] ?? 0) + from * from)) / (2 * (to - from));
  for (let at = 1; at < length; at++) {
    let crossing = meet(parabolas[last] ?? 0, at);
    while (crossing <= (bounds[last] ?? 0)) {
      last--;
      crossing = meet(parabolas[last] ?? 0, at);
    }
    last++;
    parabolas[last] = at;
    bounds[last] = crossing;
    bounds[last + 1] = Infinity;
  }
  let lowest = 0;
  for (let at = 0; at < length; at++) {
    while ((bounds[lowest + 1] ?? 0) < at) lowest++;
    const from = parabolas[lowest] ?? 0;
    swept[at] = (at - from) * (at - from) + (line[from] ?? 0);
  }
}
