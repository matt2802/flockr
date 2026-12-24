// Draws the Specks (GLOSSARY) on the Ground. They are traced in World units and only again when the
// World's decoration, size or Obstacles change, so with thousands of Boids they cost about nothing
// per display frame.

import { Graphics } from "pixi.js";
import type { Obstacle } from "../core";
import type { DecoratedWorld, OnScreen } from "./decoration";
import { specksOf, type Speck } from "./specks";

// A pebble is a little longer than it is wide, drawn as a polygon with this many corners.
const PEBBLE_WIDTH_SHARE = 0.7;
const PEBBLE_CORNERS = 7;
// A tuft is a fan of thin blades, leaning a little whichever way it turns.
const TUFT_BLADES = 3;
const TUFT_SPREAD_RADIANS = 0.5;
const TUFT_MAX_LEAN_RADIANS = 0.35;
const TUFT_BLADE_WIDTH_WORLD_UNITS = 1;

export interface SpeckLayer {
  /** The Specks, to sit just above the Ground. */
  readonly image: Graphics;
  /**
   * Fits the Specks to the World on screen, scattering them afresh first for a newly decorated
   * World or once `obstacles`, kept by keptObstacles, change.
   */
  update(onScreen: OnScreen, obstacles: readonly Obstacle[]): void;
  destroy(): void;
}

export function createSpeckLayer(): SpeckLayer {
  const image = new Graphics();
  let drawnFor: DecoratedWorld | undefined;
  let drawnAround: readonly Obstacle[] | undefined;

  return {
    image,

    update({ world, view }, obstacles) {
      if (world !== drawnFor || obstacles !== drawnAround) {
        const { decoration, widthWorldUnits, heightWorldUnits } = world;
        const specks = specksOf(
          decoration.randomSeed,
          widthWorldUnits,
          heightWorldUnits,
          obstacles,
        );
        drawSpecks(image, specks, decoration.palette.specks);
        drawnFor = world;
        drawnAround = obstacles;
      }
      image.position.set(view.offsetX, view.offsetY);
      image.scale.set(view.scale);
    },

    destroy() {
      image.destroy();
    },
  };
}

/** Traces `specks` into `graphics`, with one fill or stroke per colour of `colours`. */
function drawSpecks(
  graphics: Graphics,
  specks: readonly Speck[],
  colours: readonly number[],
): void {
  graphics.clear();
  const byColour = colours.map((): Speck[] => []);
  for (const speck of specks) byColour[Math.floor(speck.tone * colours.length)]?.push(speck);
  for (const [index, colour] of colours.entries()) {
    const ofColour = byColour[index] ?? [];
    const pebbles = ofColour.filter(({ kind }) => kind === "pebble");
    const tufts = ofColour.filter(({ kind }) => kind === "tuft");
    for (const pebble of pebbles) graphics.poly(pebbleCorners(pebble));
    if (pebbles.length > 0) graphics.fill(colour);
    for (const tuft of tufts) drawTuft(graphics, tuft);
    if (tufts.length > 0) {
      graphics.stroke({ color: colour, width: TUFT_BLADE_WIDTH_WORLD_UNITS, cap: "round" });
    }
  }
}

function pebbleCorners({ x, y, radius, angleRadians }: Speck): number[] {
  const cos = Math.cos(angleRadians);
  const sin = Math.sin(angleRadians);
  const corners: number[] = [];
  for (let corner = 0; corner < PEBBLE_CORNERS; corner++) {
    const around = (corner / PEBBLE_CORNERS) * 2 * Math.PI;
    const along = Math.cos(around) * radius;
    const across = Math.sin(around) * radius * PEBBLE_WIDTH_SHARE;
    corners.push(x + along * cos - across * sin, y + along * sin + across * cos);
  }
  return corners;
}

/** A tuft's blades fan upwards from its root at (x, y). */
function drawTuft(graphics: Graphics, { x, y, radius, angleRadians }: Speck): void {
  const lean = Math.sin(angleRadians) * TUFT_MAX_LEAN_RADIANS;
  for (let blade = 0; blade < TUFT_BLADES; blade++) {
    const fan = (blade / (TUFT_BLADES - 1) - 0.5) * TUFT_SPREAD_RADIANS;
    const upward = -Math.PI / 2 + lean + fan;
    graphics.moveTo(x, y).lineTo(x + Math.cos(upward) * radius, y + Math.sin(upward) * radius);
  }
}
