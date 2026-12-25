// The Ground (GLOSSARY): the World's floor, drawn beneath everything else in its Landscape's
// Palette. Its texture is baked once per World and stretched to fit, so drawing it costs about
// nothing per display frame, even with thousands of Boids.

import { Sprite } from "pixi.js";
import { freeTexture, showBaked } from "./bakedTexture";
import type { DecoratedWorld, OnScreen } from "./decoration";
import { groundTexture } from "./groundTexture";

export interface GroundLayer {
  /** The Ground, to sit at the bottom of the stage. */
  readonly image: Sprite;
  /** Fits the Ground to the World on screen, baking it afresh first for a newly decorated World. */
  update(onScreen: OnScreen): void;
  destroy(): void;
}

export function createGroundLayer(): GroundLayer {
  const image = new Sprite();
  let bakedFor: DecoratedWorld | undefined;

  return {
    image,

    update({ world, view }) {
      const { decoration, widthWorldUnits, heightWorldUnits } = world;
      if (world !== bakedFor) {
        const { palette, randomSeed } = decoration;
        showBaked(image, groundTexture(palette, randomSeed, widthWorldUnits, heightWorldUnits));
        bakedFor = world;
      }
      // Stretched to the World's exact size: the texture may overhang it by part of a texel.
      image.position.set(view.offsetX, view.offsetY);
      image.width = widthWorldUnits * view.scale;
      image.height = heightWorldUnits * view.scale;
    },

    destroy() {
      freeTexture(image.texture);
      image.destroy();
    },
  };
}
