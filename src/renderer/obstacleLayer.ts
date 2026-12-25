// Obstacles drawn shaded (see obstacleShading.ts). Their shading and shadows are baked each time
// the Obstacles change. The shadows are laid over the World as one image on the Ground, beneath
// Food, Carcasses and trails, so they never darken them. The Obstacles are drawn above those, each
// a disc a little wider than its own, filled with the shading, whose own edge, a little uneven,
// shows the stone's; one fill serves every Obstacle, so overlapping ones, such as a Ridge's, read
// as one mass.
//
// While the user paints or erases Obstacles they change every few display frames, and baking their
// shading afresh each time would stutter the brush. So an Obstacle put down since the last bake is
// drawn at once as a flat disc in the Palette's Obstacle tone, beneath the shading, and one taken
// away goes with its disc, taking its shading with it; the shading is baked again only once the
// Obstacles have stood still a moment.

import { Graphics, Matrix, Sprite, Texture } from "pixi.js";
import type { Obstacle } from "../core";
import { freeTexture, showBaked } from "./bakedTexture";
import type { DecoratedWorld, OnScreen } from "./decoration";
import { OBSTACLE_EDGE_REACH_WORLD_UNITS, obstacleShading } from "./obstacleShading";

// About a sixth of a second at a usual display rate: longer than the gap between brush dabs.
const SETTLE_DISPLAY_FRAMES = 10;

export interface ObstacleLayer {
  /** The Obstacles' shadows, to sit on the Ground beneath Food, Carcasses and trails. */
  readonly shadows: Sprite;
  /** The Obstacles themselves, to sit above Food, Carcasses and trails. */
  readonly image: Graphics;
  /**
   * Fits the Obstacles to the World on screen, shading them afresh first for a newly decorated
   * World, or once `obstacles`, kept by keptObstacles, have changed and then stood still.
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
  let tracedAround: readonly Obstacle[] | undefined;
  // How many display frames the Obstacles have stood still since they were last traced.
  let stillFor = 0;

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
    shadedFor = world;
    shadedAround = obstacles;
    trace(world, obstacles);
  }

  /**
   * Draws every Obstacle put down since the shading was baked flat in the Palette's Obstacle tone,
   * then every Obstacle with the shading, out as far as the shading's edge can reach.
   */
  function trace(world: DecoratedWorld, obstacles: readonly Obstacle[]): void {
    image.clear();
    const shaded = new Set((shadedAround ?? []).map(keyOf));
    const unshaded = obstacles.filter((obstacle) => !shaded.has(keyOf(obstacle)));
    if (unshaded.length > 0) {
      for (const { x, y, radius } of unshaded) image.circle(x, y, radius);
      image.fill(world.decoration.palette.obstacle.base);
    }
    if (obstacles.length > 0) {
      for (const { x, y, radius } of obstacles) {
        image.circle(x, y, radius + OBSTACLE_EDGE_REACH_WORLD_UNITS);
      }
      image.fill({ texture: shading.texture, matrix: shadingMatrix, textureSpace: "global" });
    }
    tracedAround = obstacles;
    stillFor = 0;
  }

  return {
    shadows,
    image,

    update({ world, view }, obstacles) {
      if (world !== shadedFor) {
        shade(world, obstacles);
      } else if (obstacles !== tracedAround) {
        trace(world, obstacles);
      } else if (obstacles !== shadedAround && ++stillFor >= SETTLE_DISPLAY_FRAMES) {
        shade(world, obstacles);
      }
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

/** Where an Obstacle stands and how wide it is, as one key, to tell it among others. */
function keyOf({ x, y, radius }: Obstacle): string {
  return `${x},${y},${radius}`;
}
