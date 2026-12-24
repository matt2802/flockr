// Each Landscape's Palette (GLOSSARY): the colours its World is drawn in. It belongs to the
// renderer alone and changes nothing inside the World (ADR 0002).
//
// Every Palette declares every colour the decoration layers use, so that each layer tunes its own
// fields and never adds one: the Ground's tones (#80), the Food Patches' Turf and the Obstacles'
// shading (#81), Thicket's grass (#82) and the Specks (#83).

import { mixColours } from "./colours";

/** The colours one Landscape's World is drawn in, each a 0xRRGGBB number. */
export interface Palette {
  /** The screen outside the World, where it is letterboxed: darker than its Ground. */
  readonly letterbox: number;
  /** The Walls around the World. */
  readonly wall: number;
  /** The Ground, which the Ground texture shades between `dark` and `light` around `base`. */
  readonly ground: { readonly base: number; readonly dark: number; readonly light: number };
  /** A Food Patch's Turf, opaque, for the poorest Food Richness and the richest. */
  readonly turf: { readonly poor: number; readonly rich: number };
  /** An Obstacle's shading: the shadow it casts, its own colour, and its lit edge. */
  readonly obstacle: { readonly shadow: number; readonly base: number; readonly highlight: number };
  /** Thicket's grass: its usual colour, its dark depths and its lit blades' tips. */
  readonly thicket: { readonly base: number; readonly dark: number; readonly light: number };
  /** The colours Specks are drawn in, one picked for each. */
  readonly specks: readonly number[];
}

/** Food's colour, whatever the Landscape: Food must stand out on every Ground. */
export const FOOD_COLOUR = 0x9be564;

// Every Landscape is drawn in natural, earthy colours, muted and dark so Boids, Food and Carcasses
// stay the clearest things on screen. Each Palette grows from three colours of its own: its Ground,
// the ochre of its Obstacles and the grass of its Thicket. The rest are worked out from those.

// A Food Patch's Turf is the Ground grown over with fresh green, a highlight against the Ground,
// opaque so that where Patches overlap no seam builds up. A poor Patch is sparse, dry olive; a rich
// one is lush green and grown over nearly twice as thickly, so the two read apart by hue as well as
// by strength.
const POOR_TURF_GREEN = 0xa0a050;
const RICH_TURF_GREEN = 0x4fd860;
const POOR_TURF_ALPHA = 0.16;
const RICH_TURF_ALPHA = POOR_TURF_ALPHA * 1.75;
// The Ground texture is quiet: its light tone is only a touch lighter than the base, and its dark
// tone only somewhat darker.
const GROUND_LIGHTEN = 0.035;
const GROUND_DARKEN = 0.35;
// The letterbox is darker than the Ground, so the World's edge reads even where Walls wrap.
const LETTERBOX_DARKEN = 0.5;
// Walls are a little lighter than the Ground, so they show against it and the letterbox alike.
const WALL_LIGHTEN = 0.12;
// An Obstacle's ochre falls well into shadow on its far flank and lightens on its lit one.
const OBSTACLE_SHADOW_DARKEN = 0.45;
const OBSTACLE_HIGHLIGHT_LIGHTEN = 0.25;
// Thicket's grass is darker than the Turf it may overgrow, so bright Boids stand out in it. It
// shades from dark stems in its depths to tips only a little paler, catching the sun.
const GRASS_DEPTHS_DARKEN = 0.5;
const GRASS_TIPS_STRAW = 0xe8dc9a;
const GRASS_TIPS_SHARE = 0.2;
// Specks lie on the Ground, so each is the Ground with a little of a pebble's grey, sand, or dry
// grass mixed in: enough to show up close, never enough to draw the eye from Boids.
const SPECK_TONES = [0x8c8a80, 0xb09a6a, 0x8a9a48];
const SPECK_SHARE = 0.22;
const WHITE = 0xffffff;
const BLACK = 0x000000;

/** A Landscape's own colours, from which the rest of its Palette is worked out. */
interface PaletteSource {
  /** Its Ground: a muted, dark, earthy colour. */
  readonly ground: number;
  /** Its Obstacles' ochre. */
  readonly ochre: number;
  /** Its Thicket's grass. */
  readonly grass: number;
}

function paletteFrom({ ground, ochre, grass }: PaletteSource): Palette {
  return {
    letterbox: mixColours(ground, BLACK, LETTERBOX_DARKEN),
    wall: mixColours(ground, WHITE, WALL_LIGHTEN),
    ground: {
      base: ground,
      dark: mixColours(ground, BLACK, GROUND_DARKEN),
      light: mixColours(ground, WHITE, GROUND_LIGHTEN),
    },
    turf: {
      poor: mixColours(ground, POOR_TURF_GREEN, POOR_TURF_ALPHA),
      rich: mixColours(ground, RICH_TURF_GREEN, RICH_TURF_ALPHA),
    },
    obstacle: {
      shadow: mixColours(ochre, BLACK, OBSTACLE_SHADOW_DARKEN),
      base: ochre,
      highlight: mixColours(ochre, WHITE, OBSTACLE_HIGHLIGHT_LIGHTEN),
    },
    thicket: {
      base: grass,
      dark: mixColours(grass, BLACK, GRASS_DEPTHS_DARKEN),
      light: mixColours(grass, GRASS_TIPS_STRAW, GRASS_TIPS_SHARE),
    },
    specks: SPECK_TONES.map((tone) => mixColours(ground, tone, SPECK_SHARE)),
  };
}

// Classic is dark loam, with weathered ochre Obstacles and meadow grass.
const CLASSIC = paletteFrom({ ground: 0x2a251a, ochre: 0x8a6a35, grass: 0x445426 });
// Archipelago's islands are dark, grey shore sand, with sea-worn ochre and coastal grass.
const ARCHIPELAGO = paletteFrom({ ground: 0x2a2822, ochre: 0x7d6a45, grass: 0x3c5430 });
// Canyons' Ridges of red ochre rise from dusky red earth, tufted with dry grass.
const CANYONS = paletteFrom({ ground: 0x33221a, ochre: 0x9a5e32, grass: 0x524e24 });
// Oasis is dark sand around its green, with yellow ochre and reedy grass.
const OASIS = paletteFrom({ ground: 0x342b1d, ochre: 0xa07c3c, grass: 0x4e5626 });
// Riverlands is dark, peaty soil along its River, with mossy ochre and lush grass.
const RIVERLANDS = paletteFrom({ ground: 0x221e17, ochre: 0x7e6834, grass: 0x3a5424 });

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
