// What Decoration (GLOSSARY) is drawn from besides the snapshot: the World's Landscape and Random
// Seed, which the UI hands the renderer when a World opens. Neither is in the snapshot, and the
// core needn't change to carry them, since they never change while a World runs.

import type { Obstacle } from "../core";
import { paletteOf, type Palette } from "./palette";

/** The Random Seed a World's Decoration is drawn from, and its Landscape's Palette. */
export interface Decoration {
  readonly randomSeed: number;
  readonly palette: Palette;
}

/**
 * The Decoration for a World laid out by the Landscape named `landscapeName` from `randomSeed`. A
 * new one each call, so a layer can tell a newly opened World by identity and redraw for it.
 */
export function decorationOf(landscapeName: string, randomSeed: number): Decoration {
  return { randomSeed, palette: paletteOf(landscapeName) };
}

/**
 * A World as Decoration draws it: its Decoration and size. The renderer keeps one object for as
 * long as neither changes, so a layer tells by identity alone when to bake afresh.
 */
export interface DecoratedWorld {
  readonly decoration: Decoration;
  readonly widthWorldUnits: number;
  readonly heightWorldUnits: number;
}

/** `kept` if it is still `decoration` at this size, or else a new DecoratedWorld that is. */
export function decoratedWorldOf(
  kept: DecoratedWorld | undefined,
  decoration: Decoration,
  widthWorldUnits: number,
  heightWorldUnits: number,
): DecoratedWorld {
  if (
    kept?.decoration === decoration &&
    kept.widthWorldUnits === widthWorldUnits &&
    kept.heightWorldUnits === heightWorldUnits
  ) {
    return kept;
  }
  return { decoration, widthWorldUnits, heightWorldUnits };
}

/**
 * `kept` if `obstacles` stand just where its Obstacles do, or else a copy of `obstacles`. The core
 * hands over new Obstacles in every snapshot, so this lets a layer tell by identity alone when
 * they have changed.
 */
export function keptObstacles(
  kept: readonly Obstacle[] | undefined,
  obstacles: readonly Obstacle[],
): readonly Obstacle[] {
  if (
    kept?.length === obstacles.length &&
    kept.every((was, index) => sameObstacle(was, obstacles[index]))
  ) {
    return kept;
  }
  return obstacles.map(({ x, y, radius }) => ({ x, y, radius }));
}

function sameObstacle(was: Obstacle, is: Obstacle | undefined): boolean {
  return was.x === is?.x && was.y === is.y && was.radius === is.radius;
}

/** How World units scale to screen pixels for the latest display frame. */
export interface View {
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

/** What every Decoration layer is updated with each display frame. */
export interface OnScreen {
  readonly world: DecoratedWorld;
  readonly view: View;
}
