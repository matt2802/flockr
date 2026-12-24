// Draws the Specks (GLOSSARY) on the Ground. They are traced in World units and only again when the
// World's decoration, size or Obstacles change, so with thousands of Boids they cost about nothing
// per display frame.

import { Graphics } from "pixi.js";
import type { Obstacle } from "../core";
import type { Decoration, View } from "./decoration";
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
   * Fits the Specks to the World on screen, scattering them afresh first if the World's
   * decoration, size or Obstacles have changed since they were last drawn.
   */
  update(
    decoration: Decoration,
    widthWorldUnits: number,
    heightWorldUnits: number,
    obstacles: readonly Obstacle[],
    view: View,
  ): void;
  destroy(): void;
}

export function createSpeckLayer(): SpeckLayer {
  const image = new Graphics();
  let drawnFor: { decoration: Decoration; width: number; height: number } | undefined;
  // The Obstacles the Specks were last drawn around, as x, y and radius in turn. The snapshot's
  // Obstacles are a new array each time, so they are compared by where they stand.
  let drawnAround: number[] = [];

  function redraw(
    decoration: Decoration,
    width: number,
    height: number,
    obstacles: readonly Obstacle[],
  ): void {
    drawnFor = { decoration, width, height };
    drawnAround = obstacles.flatMap(({ x, y, radius }) => [x, y, radius]);
    drawSpecks(
      image,
      specksOf(decoration.randomSeed, width, height, obstacles),
      decoration.palette.specks,
    );
  }

  return {
    image,

    update(decoration, width, height, obstacles, view) {
      if (
        drawnFor?.decoration !== decoration ||
        drawnFor.width !== width ||
        drawnFor.height !== height ||
        !standWhereDrawn(obstacles, drawnAround)
      ) {
        redraw(decoration, width, height, obstacles);
      }
      image.position.set(view.offsetX, view.offsetY);
      image.scale.set(view.scale);
    },

    destroy() {
      image.destroy();
    },
  };
}

function standWhereDrawn(obstacles: readonly Obstacle[], drawnAround: readonly number[]): boolean {
  if (obstacles.length * 3 !== drawnAround.length) return false;
  for (let index = 0; index < obstacles.length; index++) {
    const obstacle = obstacles[index];
    if (
      !obstacle ||
      obstacle.x !== drawnAround[index * 3] ||
      obstacle.y !== drawnAround[index * 3 + 1] ||
      obstacle.radius !== drawnAround[index * 3 + 2]
    ) {
      return false;
    }
  }
  return true;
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
