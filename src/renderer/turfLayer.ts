// Food Patches drawn as their Turf (see turf.ts): each Blob filled with one grain spanning the
// World, tinted by its Food Richness. Each Blob is one opaque fill of its smooth outline, so
// overlapping discs show no seam, and one grain runs under every Patch, so it runs on unbroken where
// Patches overlap.
//
// Fertile Ground is a Food Patch too, so it is drawn as Turf of the same grain, fading into the
// Ground as it is used up, with a faint, darker rim the only sign it is a Carcass's and not painted.

import { Container, Graphics, Matrix, Texture } from "pixi.js";
import { DEFAULT_FOOD_RICHNESS, type FertileGroundSnapshot, type FoodPatchSnapshot } from "../core";
import { freeTexture, showBaked } from "./bakedTexture";
import { drawBlobs } from "./blobs";
import { mixColours } from "./colours";
import type { DecoratedWorld, OnScreen } from "./decoration";
import { freshnessOf } from "./freshness";
import { turfGrain, turfTint } from "./turf";

// Even nearly used up, Fertile Ground stays faintly visible until it goes.
const FERTILE_GROUND_MIN_FRESHNESS = 0.2;
// Its rim is its Turf a little darker, as freshly turned earth at its edge; thin and faint.
const FERTILE_GROUND_RIM_DARKEN = 0.35;
const FERTILE_GROUND_RIM_ALPHA = 0.6;
const FERTILE_GROUND_RIM_WIDTH_WORLD_UNITS = 1;
const BLACK = 0x000000;

export interface TurfLayer {
  /** The Food Patches and Fertile Ground, drawn in World units. */
  readonly image: Container;
  /**
   * Fits the Food Patches and Fertile Ground to the World on screen. Patches are traced only when
   * the core hands over a new array of them, or for a newly decorated World; the grain is baked
   * only for the latter. Fertile Ground comes, fades and goes, so it is traced every display frame:
   * a few discs filled from the grain already baked.
   */
  update(
    onScreen: OnScreen,
    foodPatches: readonly FoodPatchSnapshot[],
    fertileGround: readonly FertileGroundSnapshot[],
  ): void;
  destroy(): void;
}

export function createTurfLayer(): TurfLayer {
  const patches = new Graphics();
  const fertile = new Graphics();
  const image = new Container({ children: [patches, fertile] });
  const grain = { texture: Texture.EMPTY };
  // The grain is laid over the World one texel per so many World units.
  const grainMatrix = new Matrix();
  let bakedFor: DecoratedWorld | undefined;
  let drawnFoodPatches: readonly FoodPatchSnapshot[] | undefined;

  return {
    image,

    update({ world, view }, foodPatches, fertileGround) {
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
        drawBlobs(patches, foodPatches, (patch) => ({
          texture: grain.texture,
          color: turfTint(decoration.palette, patch.richness),
          matrix: grainMatrix,
          textureSpace: "global",
        }));
        drawnFoodPatches = foodPatches;
      }
      fertile.clear();
      // Fertile Ground is tinted as a Patch of the usual Food Richness.
      const tint = turfTint(decoration.palette, DEFAULT_FOOD_RICHNESS);
      const rim = mixColours(tint, BLACK, FERTILE_GROUND_RIM_DARKEN);
      for (const { x, y, radius, energy, energyFaded } of fertileGround) {
        // How much of it is left to grow and eat, so it fades into the Ground as it is used up.
        const freshness = freshnessOf(energy, energyFaded, FERTILE_GROUND_MIN_FRESHNESS);
        fertile
          .circle(x, y, radius)
          .fill({
            texture: grain.texture,
            color: tint,
            matrix: grainMatrix,
            textureSpace: "global",
            alpha: freshness,
          })
          .stroke({
            color: rim,
            width: FERTILE_GROUND_RIM_WIDTH_WORLD_UNITS,
            alpha: FERTILE_GROUND_RIM_ALPHA * freshness,
          });
      }
      image.position.set(view.offsetX, view.offsetY);
      image.scale.set(view.scale);
    },

    destroy() {
      freeTexture(grain.texture);
      image.destroy({ children: true });
    },
  };
}
