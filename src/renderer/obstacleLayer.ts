// Obstacles drawn shaded (see obstacleShading.ts). The shading is baked once each time the
// Obstacles change and laid over the World as one image, which shows their shadows; each
// Obstacle's crisp edge is then drawn over it, filled with the same shading. One fill serves every
// Obstacle, so overlapping ones, such as a Ridge's, read as one mass.

import { Container, Graphics, Matrix, Sprite } from "pixi.js";
import type { Obstacle } from "../core";
import { freeTexture, showBaked } from "./bakedTexture";
import type { DecoratedWorld, OnScreen } from "./decoration";
import { obstacleShading } from "./obstacleShading";

export interface ObstacleLayer {
  /** The Obstacles and their shadows, to sit above Food and Carcasses. */
  readonly image: Container;
  /**
   * Fits the Obstacles to the World on screen, shading them afresh first for a newly decorated
   * World or once `obstacles`, kept by keptObstacles, change.
   */
  update(onScreen: OnScreen, obstacles: readonly Obstacle[]): void;
  destroy(): void;
}

export function createObstacleLayer(): ObstacleLayer {
  const shadows = new Sprite();
  // Drawn in World units, so they are traced only when the Obstacles change.
  const edges = new Graphics();
  const image = new Container({ children: [shadows, edges] });
  // The shading is laid over the World one texel per so many World units.
  const shadingMatrix = new Matrix();
  let worldUnitsPerTexel = 1;
  let shadedFor: DecoratedWorld | undefined;
  let shadedAround: readonly Obstacle[] | undefined;

  function shade(world: DecoratedWorld, obstacles: readonly Obstacle[]): void {
    const { decoration, widthWorldUnits, heightWorldUnits } = world;
    const baked = obstacleShading(
      decoration.palette,
      decoration.randomSeed,
      obstacles,
      widthWorldUnits,
      heightWorldUnits,
    );
    const texture = showBaked(shadows, baked);
    worldUnitsPerTexel = baked.worldUnitsPerTexel;
    shadingMatrix.identity().scale(worldUnitsPerTexel, worldUnitsPerTexel);
    edges.clear();
    for (const { x, y, radius } of obstacles) edges.circle(x, y, radius);
    if (obstacles.length > 0) {
      edges.fill({ texture, matrix: shadingMatrix, textureSpace: "global" });
    }
    shadedFor = world;
    shadedAround = obstacles;
  }

  return {
    image,

    update({ world, view }, obstacles) {
      if (world !== shadedFor || obstacles !== shadedAround) shade(world, obstacles);
      shadows.position.set(view.offsetX, view.offsetY);
      shadows.scale.set(view.scale * worldUnitsPerTexel);
      edges.position.set(view.offsetX, view.offsetY);
      edges.scale.set(view.scale);
    },

    destroy() {
      freeTexture(shadows.texture);
    },
  };
}
