// Seeded randomness and noise for decoration, which is drawn from the Random Seed so the same World
// always looks the same (spec #64). It never calls Math.random.
//
// The core has its own seeded generator, but it is the World's alone and isn't part of the core's
// public entry, so the renderer keeps this small copy rather than reaching into the core. Kept free
// of PixiJS so it can be tested on its own.

/**
 * The decoration layers, each drawing its own random numbers from the Random Seed, so that adding
 * or retuning one layer never shifts what another draws.
 */
export const DECORATION_LAYERS = ["ground", "turf", "obstacles", "thicket", "specks"] as const;
export type DecorationLayer = (typeof DECORATION_LAYERS)[number];

// Mixed into every layer's seed, so decoration never repeats the numbers the World's own generator
// draws from the same Random Seed when it lays the Landscape out.
const DECORATION_SEED_MIX = 0x5eed_dec0;
// Each layer's seed is the mix hashed with its place in DECORATION_LAYERS.
const LAYER_SEED_SPACING = 0x9e37_79b9;

// Fractal noise adds octaves of value noise, each half the size and half as strong as the last.
const OCTAVE_FALLOFF = 0.5;
// Fractal noise rarely strays far from its middle, so a texture stretches it to reach both ends in
// places.
const NOISE_STRETCH = 1.8;

/** The seed a decoration `layer` draws from, for a World of `randomSeed`. */
export function decorationSeed(randomSeed: number, layer: DecorationLayer): number {
  const place = DECORATION_LAYERS.indexOf(layer) + 1;
  return mix32(randomSeed ^ DECORATION_SEED_MIX ^ Math.imul(place, LAYER_SEED_SPACING));
}

/**
 * A random number source for decoration `layer` in a World of `randomSeed`, drawing numbers in
 * [0, 1). Mulberry32, as the core's is: fast, and plenty for scattering decoration.
 */
export function decorationRandom(randomSeed: number, layer: DecorationLayer): () => number {
  let counter = decorationSeed(randomSeed, layer);
  return () => {
    counter = (counter + 0x6d2b79f5) | 0;
    let t = counter;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A number in [0, 1) for the whole-number point (x, y), the same each time for the same `seed`.
 * Needs no shared generator, so points can be looked up in any order, such as per Obstacle by
 * where it stands, which keeps the others' looks when one is added or removed.
 */
export function hashUnit(seed: number, x: number, y: number): number {
  return (
    (mix32(seed ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1)) >>> 0) / 4294967296
  );
}

/**
 * Smooth noise in [0, 1) at (x, y), with features about a whole unit across: random values at
 * whole-number points, eased between.
 */
function valueNoise(seed: number, x: number, y: number): number {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const across = ease(x - left);
  const down = ease(y - top);
  const upper = lerp(hashUnit(seed, left, top), hashUnit(seed, left + 1, top), across);
  const lower = lerp(hashUnit(seed, left, top + 1), hashUnit(seed, left + 1, top + 1), across);
  return lerp(upper, lower, down);
}

/**
 * Natural-looking noise in [0, 1) at the World point (x, y): `octaves` of value noise, the first
 * with features about `featureSizeWorldUnits` across and each next one finer and fainter.
 */
export function fractalNoise(
  seed: number,
  x: number,
  y: number,
  featureSizeWorldUnits: number,
  octaves: number,
): number {
  let sum = 0;
  let strengths = 0;
  let strength = 1;
  let frequency = 1 / featureSizeWorldUnits;
  for (let octave = 0; octave < octaves; octave++) {
    const octaveSeed = (seed + Math.imul(octave + 1, LAYER_SEED_SPACING)) | 0;
    sum += strength * valueNoise(octaveSeed, x * frequency, y * frequency);
    strengths += strength;
    strength *= OCTAVE_FALLOFF;
    frequency /= OCTAVE_FALLOFF;
  }
  return sum / strengths;
}

/**
 * `noise` from fractalNoise, stretched about its middle so a texture reaches both ends of its range
 * in places. It may fall outside [0, 1], so clamp it once anything else is added.
 */
export function stretchNoise(noise: number): number {
  return (noise - 0.5) * NOISE_STRETCH + 0.5;
}

/** Scrambles a 32-bit number so that close inputs give unrelated outputs. */
function mix32(value: number): number {
  let h = value | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) | 0;
}

/** Eases `t` in [0, 1] so that noise has no creases at whole-number points. */
function ease(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}
