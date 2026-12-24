// Food Patches drawn as their Turf (see turf.ts): each Blob filled with one grain spanning the
// World, tinted by its Food Richness. Each Blob is one opaque fill of its smooth outline, so
// overlapping discs show no seam, and one grain runs under every Patch, so it runs on unbroken where
// Patches overlap.

import { Graphics, Matrix, Texture } from "pixi.js";
import type { FoodPatchSnapshot } from "../core";
import { freeTexture, showBaked } from "./bakedTexture";
import { drawBlobs } from "./blobs";
import type { DecoratedWorld, OnScreen } from "./decoration";
import { turfGrain, turfTint } from "./turf";

export interface TurfLayer {
  /** The Food Patches, drawn in World units. */
  readonly image: Graphics;
  /**
   * Fits the Food Patches to the World on screen. Patches are traced only when the core hands over
   * a new array of them, or for a newly decorated World; the grain is baked only for the latter.
   */
  update(onScreen: OnScreen, foodPatches: readonly FoodPatchSnapshot[]): void;
  destroy(): void;
}

export function createTurfLayer(): TurfLayer {
  const image = new Graphics();
  const grain = { texture: Texture.EMPTY };
  // The grain is laid over the World one texel per so many World units.
  const grainMatrix = new Matrix();
  let bakedFor: DecoratedWorld | undefined;
  let drawnFoodPatches: readonly FoodPatchSnapshot[] | undefined;

  return {
    image,

    update({ world, view }, foodPatches) {
      const { decoration } = world;
      if (world !== bakedFor) {
        const baked = turfGrain(
          decoration.randomSeed,
          world.widthWorldUnits,
          world.heightWorldUnits,
        );
        showBaked(grain, baked);
        grainMatrix.identity().scale(baked.worldUnitsPerTexel, baked.worldUnitsPerTexel);
        bakedFor = world;
        drawnFoodPatches = undefined;
      }
      if (foodPatches !== drawnFoodPatches) {
        drawBlobs(image, foodPatches, (patch) => ({
          texture: grain.texture,
          color: turfTint(decoration.palette, patch.richness),
          matrix: grainMatrix,
          textureSpace: "global",
        }));
        drawnFoodPatches = foodPatches;
      }
      image.position.set(view.offsetX, view.offsetY);
      image.scale.set(view.scale);
    },

    destroy() {
      freeTexture(grain.texture);
    },
  };
}
