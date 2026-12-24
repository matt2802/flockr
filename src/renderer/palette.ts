// Each Landscape's Palette (GLOSSARY): the colours its World is drawn in. It belongs to the
// renderer alone and changes nothing inside the World (ADR 0002).
//
// Every Palette declares every colour the decoration layers use, so that each layer tunes its own
// fields and never adds one: the Ground's tones (#80), the Food Patches' ground and the Obstacles'
// shading (#81), Thicket's scrub (#82) and the Specks (#83).

/** The colours one Landscape's World is drawn in, each a 0xRRGGBB number. */
export interface Palette {
  /** The screen outside the World, where it is letterboxed: darker than any Ground. */
  readonly letterbox: number;
  /** The Ground, which the Ground texture shades between `dark` and `light` around `base`. */
  readonly ground: { readonly base: number; readonly dark: number; readonly light: number };
  /** A Food Patch's ground, opaque, for the poorest Food Richness and the richest. */
  readonly foodGround: { readonly poor: number; readonly rich: number };
  /** An Obstacle's shading: the shadow it casts, its own colour, and its lit edge. */
  readonly obstacle: { readonly shadow: number; readonly base: number; readonly highlight: number };
  /** Thicket's scrub: its usual colour, and the darker and lighter strokes through it. */
  readonly thicket: { readonly base: number; readonly dark: number; readonly light: number };
  /** The colours Specks are drawn in, one picked for each. */
  readonly specks: readonly number[];
}

/** Food's colour, whatever the Landscape: Food must stand out on every Ground. */
export const FOOD_COLOUR = 0x9be564;

// A Food Patch's ground is the Ground grown over, opaque so that where Patches overlap no seam
// builds up. A poor Patch is sparse, dry olive scrub; a rich one is lush green and grown over
// nearly twice as thickly, so the two read apart by hue as well as by strength. Both stay dark
// enough that Food stands out on them as it does on the Ground.
const POOR_FOOD_GROUND_GREEN = 0x8f9a4a;
const RICH_FOOD_GROUND_GREEN = 0x3fae4f;
const POOR_FOOD_GROUND_ALPHA = 0.18;
const RICH_FOOD_GROUND_ALPHA = POOR_FOOD_GROUND_ALPHA * 1.75;
// The Ground texture is quiet: its light tone is only a touch lighter than the base, and its dark
// tone only somewhat darker, so Boids, Food and Carcasses stay the clearest things on screen.
const GROUND_LIGHTEN = 0.035;
const GROUND_DARKEN = 0.35;
// The letterbox is darker than the Ground, so the World's edge reads even where Walls wrap.
const LETTERBOX_DARKEN = 0.5;
const WHITE = 0xffffff;
const BLACK = 0x000000;

/** The Ground's tones around `base`. */
function groundTones(base: number): Palette["ground"] {
  return {
    base,
    dark: blendColours(BLACK, base, GROUND_DARKEN),
    light: blendColours(WHITE, base, GROUND_LIGHTEN),
  };
}

/** A Food Patch's ground over a Ground of `base`. */
function foodGroundTints(base: number): Palette["foodGround"] {
  return {
    poor: blendColours(POOR_FOOD_GROUND_GREEN, base, POOR_FOOD_GROUND_ALPHA),
    rich: blendColours(RICH_FOOD_GROUND_GREEN, base, RICH_FOOD_GROUND_ALPHA),
  };
}

function letterboxOf(base: number): number {
  return blendColours(BLACK, base, LETTERBOX_DARKEN);
}

// Classic keeps the cool blue-black the World has always had.
const CLASSIC_GROUND = 0x080b13;
const CLASSIC: Palette = {
  letterbox: letterboxOf(CLASSIC_GROUND),
  ground: groundTones(CLASSIC_GROUND),
  foodGround: foodGroundTints(CLASSIC_GROUND),
  obstacle: { shadow: 0x232a38, base: 0x3a4458, highlight: 0x56627a },
  thicket: { base: 0x8c7bb8, dark: 0x5e4f86, light: 0xb0a2d6 },
  specks: [0x252d42, 0x2e374d, 0x22362c],
};

// Archipelago's islands sit in deep, dark water.
const ARCHIPELAGO_GROUND = 0x06121b;
const ARCHIPELAGO: Palette = {
  letterbox: letterboxOf(ARCHIPELAGO_GROUND),
  ground: groundTones(ARCHIPELAGO_GROUND),
  foodGround: foodGroundTints(ARCHIPELAGO_GROUND),
  obstacle: { shadow: 0x1f2b2e, base: 0x3d4c4f, highlight: 0x5c6e70 },
  thicket: { base: 0x7f86b8, dark: 0x535a88, light: 0xa5abd8 },
  specks: [0x173245, 0x1d3c48, 0x18382c],
};

// Canyons' Ridges rise from dusky red earth.
const CANYONS_GROUND = 0x140d0a;
const CANYONS: Palette = {
  letterbox: letterboxOf(CANYONS_GROUND),
  ground: groundTones(CANYONS_GROUND),
  foodGround: foodGroundTints(CANYONS_GROUND),
  obstacle: { shadow: 0x34241d, base: 0x584035, highlight: 0x7a5a49 },
  thicket: { base: 0x947aa6, dark: 0x664f78, light: 0xb7a0c8 },
  specks: [0x3e281f, 0x4a3426, 0x332c1e],
};

// Oasis is dark sand around its green.
const OASIS_GROUND = 0x14110a;
const OASIS: Palette = {
  letterbox: letterboxOf(OASIS_GROUND),
  ground: groundTones(OASIS_GROUND),
  foodGround: foodGroundTints(OASIS_GROUND),
  obstacle: { shadow: 0x342e22, base: 0x5a513e, highlight: 0x7c7258 },
  thicket: { base: 0x8f80aa, dark: 0x61537c, light: 0xb3a6cc },
  specks: [0x3e3521, 0x483d27, 0x33361e],
};

// Riverlands is mossy, dark green ground along its River.
const RIVERLANDS_GROUND = 0x09120c;
const RIVERLANDS: Palette = {
  letterbox: letterboxOf(RIVERLANDS_GROUND),
  ground: groundTones(RIVERLANDS_GROUND),
  foodGround: foodGroundTints(RIVERLANDS_GROUND),
  obstacle: { shadow: 0x222a26, base: 0x3c4842, highlight: 0x59675f },
  thicket: { base: 0x8678b0, dark: 0x594d82, light: 0xab9fd0 },
  specks: [0x1f3626, 0x27402c, 0x333a26],
};

// Keyed by each Landscape's name. A Landscape added without a Palette is caught by the tests, and
// throws when shown, rather than quietly borrowing another Landscape's colours.
const PALETTES: Readonly<Record<string, Palette>> = {
  classic: CLASSIC,
  archipelago: ARCHIPELAGO,
  canyons: CANYONS,
  oasis: OASIS,
  riverlands: RIVERLANDS,
};

/** The Palette of the Landscape named `landscapeName`. Throws if that Landscape has none. */
export function paletteOf(landscapeName: string): Palette {
  const palette = PALETTES[landscapeName];
  if (!palette) throw new Error(`The Landscape "${landscapeName}" has no Palette`);
  return palette;
}

/** `colour` laid over `under` at opacity `alpha`, as one opaque colour. */
export function blendColours(colour: number, under: number, alpha: number): number {
  let blended = 0;
  for (let shift = 0; shift <= 16; shift += 8) {
    const channel = ((colour >> shift) & 0xff) * alpha + ((under >> shift) & 0xff) * (1 - alpha);
    blended |= Math.round(channel) << shift;
  }
  return blended;
}
