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
/**
 * The thin, dark edge every Boid is drawn with, whatever its Species colour, so a Boid reads as a
 * solid creature on the ground rather than a light in the dark, and a pale one still stands out on
 * the lightest Turf or Thicket.
 */
export const BOID_EDGE_COLOUR = 0x14120e;

// Every Landscape is drawn in natural, earthy colours, muted and dark so Boids, Food and Carcasses
// stay the clearest things on screen, but warm, as soil is, so the World never reads as a night
// sky. Canyons' dusty clay earth sets how deep a Ground is. Each Palette grows from
// three colours of its own: its Ground, the weathered grey of its Obstacles' stone and the grass of
// its Thicket. The rest are worked out from those.

// A Food Patch's Turf is the Ground grown over with green, a soft, muted highlight against the
// Ground, opaque so that where Patches overlap no seam builds up. A poor Patch is sparse, dry
// olive; a rich one is a deeper grass green, grown over more thickly, so the two read apart by hue
// as well as by strength.
const POOR_TURF_GREEN = 0x98a058;
const RICH_TURF_GREEN = 0x70a858;
const POOR_TURF_ALPHA = 0.16;
const RICH_TURF_ALPHA = POOR_TURF_ALPHA * 2;
// The Ground texture is quiet: its light tone is only a touch lighter than the base, and its dark
// tone only somewhat darker.
const GROUND_LIGHTEN = 0.035;
const GROUND_DARKEN = 0.35;
// The letterbox is darker than the Ground, so the World's edge reads even where Walls wrap.
const LETTERBOX_DARKEN = 0.5;
// Walls are a little lighter than the Ground, so they show against it and the letterbox alike.
const WALL_LIGHTEN = 0.12;
// An Obstacle's stone falls well into shadow on its far flank and lightens on its lit one.
const OBSTACLE_SHADOW_DARKEN = 0.45;
const OBSTACLE_HIGHLIGHT_LIGHTEN = 0.25;
// Thicket's grass is darker than the Turf it may overgrow, so bright Boids stand out in it. It
// shades from dark stems in its depths to green-gold tips catching the sun.
const GRASS_DEPTHS_DARKEN = 0.55;
const GRASS_TIPS_STRAW = 0xc8b468;
const GRASS_TIPS_SHARE = 0.35;
// Specks lie on the Ground, so each is the Ground with a little of a pebble's grey, sand, or dry
// grass mixed in: enough to show up close, never enough to draw the eye from Boids.
const SPECK_TONES = [0x8c8a80, 0xb09a6a, 0x8a9a48];
const SPECK_SHARE = 0.22;
const WHITE = 0xffffff;
const BLACK = 0x000000;

/** A Landscape's own colours, from which the rest of its Palette is worked out. */
interface PaletteSource {
  /** Its Ground: a muted, dark, warm, earthy colour. */
  readonly ground: number;
  /** Its Obstacles' stone: a weathered grey, warmed a little where it suits the Landscape. */
  readonly stone: number;
  /** Its Thicket's grass. */
  readonly grass: number;
}

function paletteFrom({ ground, stone, grass }: PaletteSource): Palette {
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
      shadow: mixColours(stone, BLACK, OBSTACLE_SHADOW_DARKEN),
      base: stone,
      highlight: mixColours(stone, WHITE, OBSTACLE_HIGHLIGHT_LIGHTEN),
    },
    thicket: {
      base: grass,
      dark: mixColours(grass, BLACK, GRASS_DEPTHS_DARKEN),
      light: mixColours(grass, GRASS_TIPS_STRAW, GRASS_TIPS_SHARE),
    },
    specks: SPECK_TONES.map((tone) => mixColours(ground, tone, SPECK_SHARE)),
  };
}

// Classic is olive earth, with weathered stone, grey warmed with a little ochre, and meadow grass.
const CLASSIC = paletteFrom({ ground: 0x34301a, stone: 0x7e7a6e, grass: 0x4a5424 });
// Archipelago's islands are grey shore sand, with sea-worn, cool grey stone and coastal grass.
const ARCHIPELAGO = paletteFrom({ ground: 0x38322a, stone: 0x7c7a74, grass: 0x40542c });
// Canyons' Ridges of weathered, greyish sandstone rise from dusty clay earth, tufted with dry
// grass.
const CANYONS = paletteFrom({ ground: 0x382c25, stone: 0x857868, grass: 0x58522a });
// Oasis is dark sand around its green, with pale, sun-bleached stone and reedy grass.
const OASIS = paletteFrom({ ground: 0x3e3220, stone: 0x888172, grass: 0x525a28 });
// Riverlands is dark, loamy soil along its River, with mossy grey stone and lush grass.
const RIVERLANDS = paletteFrom({ ground: 0x352e20, stone: 0x76766a, grass: 0x3e5626 });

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
