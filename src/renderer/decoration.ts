// What decoration (spec #64) is drawn from besides the snapshot: the World's Landscape and Random
// Seed, which the UI hands the renderer when a World opens. Neither is in the snapshot, and the
// core needn't change to carry them, since they never change while a World runs.

import { paletteOf, type Palette } from "./palette";

/** The Landscape and Random Seed a World's decoration is drawn from, and the Landscape's Palette. */
export interface Decoration {
  readonly landscapeName: string;
  readonly randomSeed: number;
  readonly palette: Palette;
}

/**
 * The decoration for a World laid out by the Landscape named `landscapeName` from `randomSeed`. A
 * new one each call, so a layer can tell a newly opened World by identity and redraw for it.
 */
export function decorationOf(landscapeName: string, randomSeed: number): Decoration {
  return { landscapeName, randomSeed, palette: paletteOf(landscapeName) };
}

/** How World units scale to screen pixels for the latest display frame. */
export interface View {
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
}
