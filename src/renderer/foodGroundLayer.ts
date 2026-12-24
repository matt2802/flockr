// Food Patches drawn as their ground (see foodGround.ts): each Blob filled with one grain spanning
// the World, tinted by its Food Richness. Each Blob is one opaque fill of its smooth outline, so
// overlapping discs show no seam, and one grain runs under every Patch, so it runs on unbroken where
// Patches overlap.

import { Graphics, Matrix, Texture, type FillStyle } from "pixi.js";
import { discsOf, type Disc, type FoodPatchSnapshot } from "../core";
import { textureOf } from "./bakedTexture";
import { blobOutline, type BlobPiece } from "./blobOutline";
import type { Decoration, View } from "./decoration";
import { foodGroundGrain, foodGroundTint } from "./foodGround";

export interface FoodGroundLayer {
  /**
   * Draws `foodPatches` into the layer's Graphics, fitted to the World on screen. Patches are
   * traced only when the core hands over a new array of them, or the World's decoration or size
   * changes; the grain is baked only for the latter.
   */
  update(
    decoration: Decoration,
    foodPatches: readonly FoodPatchSnapshot[],
    widthWorldUnits: number,
    heightWorldUnits: number,
    view: View,
  ): void;
  destroy(): void;
}

/** Draws Food Patches' ground into `patches`, which is drawn in World units. */
export function createFoodGroundLayer(patches: Graphics): FoodGroundLayer {
  let grain = Texture.EMPTY;
  // The grain is laid over the World one texel per so many World units.
  const grainMatrix = new Matrix();
  let bakedFor: { decoration: Decoration; width: number; height: number } | undefined;
  let drawnFoodPatches: readonly FoodPatchSnapshot[] | undefined;
  // Each Patch's outline, kept for as long as the core keeps its discs.
  const outlines = new WeakMap<readonly Disc[], BlobPiece[]>();

  function bake(decoration: Decoration, width: number, height: number): void {
    const baked = foodGroundGrain(decoration.randomSeed, width, height);
    const old = grain;
    grain = textureOf(baked);
    grainMatrix.identity().scale(baked.worldUnitsPerTexel, baked.worldUnitsPerTexel);
    if (old !== Texture.EMPTY) old.destroy(true);
    bakedFor = { decoration, width, height };
    drawnFoodPatches = undefined;
  }

  function draw(decoration: Decoration, foodPatches: readonly FoodPatchSnapshot[]): void {
    patches.clear();
    for (const patch of foodPatches) {
      const fill: FillStyle = {
        texture: grain,
        color: foodGroundTint(decoration.palette, patch.richness),
        matrix: grainMatrix,
        textureSpace: "global",
      };
      if (patch.moreDiscs.length === 0) {
        patches.circle(patch.x, patch.y, patch.radius).fill(fill);
        continue;
      }
      let shapes = outlines.get(patch.moreDiscs);
      if (!shapes) {
        shapes = blobOutline(discsOf(patch));
        outlines.set(patch.moreDiscs, shapes);
      }
      for (const { outline, holes } of shapes) {
        patches.poly([...outline]).fill(fill);
        for (const hole of holes) patches.poly([...hole]).cut();
      }
    }
    drawnFoodPatches = foodPatches;
  }

  return {
    update(decoration, foodPatches, width, height, view) {
      if (
        bakedFor?.decoration !== decoration ||
        bakedFor.width !== width ||
        bakedFor.height !== height
      ) {
        bake(decoration, width, height);
      }
      if (foodPatches !== drawnFoodPatches) draw(decoration, foodPatches);
      patches.position.set(view.offsetX, view.offsetY);
      patches.scale.set(view.scale);
    },

    destroy() {
      if (grain !== Texture.EMPTY) grain.destroy(true);
    },
  };
}
