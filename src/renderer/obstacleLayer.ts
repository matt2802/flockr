// Obstacles drawn shaded (see obstacleShading.ts). The shading is baked once each time the
// Obstacles change and laid over the World as one image, which shows their shadows; each
// Obstacle's crisp edge is then drawn over it, filled with the same shading. One fill serves every
// Obstacle, so overlapping ones, such as a Ridge's, read as one mass.

import { Container, Graphics, Matrix, Sprite, Texture } from "pixi.js";
import type { Obstacle } from "../core";
import { textureOf } from "./bakedTexture";
import type { Decoration, View } from "./decoration";
import { obstacleShading } from "./obstacleShading";

export interface ObstacleLayer {
  /** The Obstacles and their shadows, to sit above Food and Carcasses. */
  readonly view: Container;
  /**
   * Fits the Obstacles to the World on screen, shading them afresh first if they, the World's
   * decoration or its size have changed since they were last shaded.
   */
  update(
    decoration: Decoration,
    obstacles: readonly Obstacle[],
    widthWorldUnits: number,
    heightWorldUnits: number,
    view: View,
  ): void;
  destroy(): void;
}

export function createObstacleLayer(): ObstacleLayer {
  const shadows = new Sprite();
  // Drawn in World units, so they are traced only when the Obstacles change.
  const edges = new Graphics();
  const container = new Container({ children: [shadows, edges] });
  // The shading is laid over the World one texel per so many World units.
  const shadingMatrix = new Matrix();
  let worldUnitsPerTexel = 1;
  let shadedFor:
    { decoration: Decoration; width: number; height: number; obstacles: Obstacle[] } | undefined;

  function shade(
    decoration: Decoration,
    obstacles: readonly Obstacle[],
    width: number,
    height: number,
  ): void {
    const baked = obstacleShading(
      decoration.palette,
      decoration.randomSeed,
      obstacles,
      width,
      height,
    );
    const old = shadows.texture;
    const texture = textureOf(baked);
    shadows.texture = texture;
    worldUnitsPerTexel = baked.worldUnitsPerTexel;
    shadingMatrix.identity().scale(worldUnitsPerTexel, worldUnitsPerTexel);
    edges.clear();
    for (const { x, y, radius } of obstacles) edges.circle(x, y, radius);
    if (obstacles.length > 0) {
      edges.fill({ texture, matrix: shadingMatrix, textureSpace: "global" });
    }
    if (old !== Texture.EMPTY) old.destroy(true);
    // A copy: the core hands over new Obstacles in every snapshot, so they are compared by value.
    shadedFor = {
      decoration,
      width,
      height,
      obstacles: obstacles.map(({ x, y, radius }) => ({ x, y, radius })),
    };
  }

  return {
    view: container,

    update(decoration, obstacles, width, height, view) {
      if (
        shadedFor?.decoration !== decoration ||
        shadedFor.width !== width ||
        shadedFor.height !== height ||
        !sameObstacles(shadedFor.obstacles, obstacles)
      ) {
        shade(decoration, obstacles, width, height);
      }
      shadows.position.set(view.offsetX, view.offsetY);
      shadows.scale.set(view.scale * worldUnitsPerTexel);
      edges.position.set(view.offsetX, view.offsetY);
      edges.scale.set(view.scale);
    },

    destroy() {
      if (shadows.texture !== Texture.EMPTY) shadows.texture.destroy(true);
    },
  };
}

function sameObstacles(were: readonly Obstacle[], are: readonly Obstacle[]): boolean {
  if (were.length !== are.length) return false;
  for (let index = 0; index < are.length; index++) {
    const was = were[index];
    const is = are[index];
    if (was?.x !== is?.x || was?.y !== is?.y || was?.radius !== is?.radius) return false;
  }
  return true;
}
