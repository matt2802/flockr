// Obstacles drawn shaded (see obstacleShading.ts). Their shading and shadows are baked each time
// the Obstacles change. The shadows are laid over the World as one image on the Ground, beneath
// Food, Carcasses and trails, so they never darken them. Each Obstacle's crisp edge is drawn above
// those, filled with the shading; one fill serves every Obstacle, so overlapping ones, such as a
// Ridge's, read as one mass.

import { Graphics, Matrix, Sprite, Texture } from "pixi.js";
import type { Obstacle } from "../core";
import { freeTexture, showBaked } from "./bakedTexture";
import type { DecoratedWorld, OnScreen } from "./decoration";
import { obstacleShading } from "./obstacleShading";

export interface ObstacleLayer {
  /** The Obstacles' shadows, to sit on the Ground beneath Food, Carcasses and trails. */
  readonly shadows: Sprite;
  /** The Obstacles themselves, to sit above Food, Carcasses and trails. */
  readonly image: Graphics;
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
  const image = new Graphics();
  const shading = { texture: Texture.EMPTY };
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
    showBaked(shadows, baked.shadows);
    showBaked(shading, baked.shading);
    worldUnitsPerTexel = baked.shading.worldUnitsPerTexel;
    shadingMatrix.identity().scale(worldUnitsPerTexel, worldUnitsPerTexel);
    image.clear();
    for (const { x, y, radius } of obstacles) image.circle(x, y, radius);
    if (obstacles.length > 0) {
      image.fill({ texture: shading.texture, matrix: shadingMatrix, textureSpace: "global" });
    }
    shadedFor = world;
    shadedAround = obstacles;
  }

  return {
    shadows,
    image,

    update({ world, view }, obstacles) {
      if (world !== shadedFor || obstacles !== shadedAround) shade(world, obstacles);
      shadows.position.set(view.offsetX, view.offsetY);
      shadows.scale.set(view.scale * worldUnitsPerTexel);
      image.position.set(view.offsetX, view.offsetY);
      image.scale.set(view.scale);
    },

    destroy() {
      freeTexture(shadows.texture);
      freeTexture(shading.texture);
    },
  };
}
