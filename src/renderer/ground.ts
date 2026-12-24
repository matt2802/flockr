// The Ground (GLOSSARY): the World's floor, drawn beneath everything else in its Landscape's
// Palette. Its texture is baked once per World and stretched to fit, so drawing it costs about
// nothing per display frame, even with thousands of Boids.

import { BufferImageSource, Sprite, Texture } from "pixi.js";
import type { Decoration, View } from "./decoration";
import { groundTexture } from "./groundTexture";

export interface GroundLayer {
  /** The Ground, to sit at the bottom of the stage. */
  readonly image: Sprite;
  /**
   * Fits the Ground to the World on screen, baking it afresh first if the World's decoration or
   * size has changed since it was last baked.
   */
  update(
    decoration: Decoration,
    widthWorldUnits: number,
    heightWorldUnits: number,
    view: View,
  ): void;
  destroy(): void;
}

export function createGroundLayer(): GroundLayer {
  const image = new Sprite();
  let bakedFor: { decoration: Decoration; width: number; height: number } | undefined;

  function bake(decoration: Decoration, width: number, height: number): void {
    const baked = groundTexture(decoration.palette, decoration.randomSeed, width, height);
    const old = image.texture;
    image.texture = new Texture({
      source: new BufferImageSource({
        resource: baked.pixels,
        width: baked.width,
        height: baked.height,
        format: "rgba8unorm",
        // Smoothed as it is stretched, since it is baked coarser than the screen shows it.
        scaleMode: "linear",
      }),
    });
    if (old !== Texture.EMPTY) old.destroy(true);
    bakedFor = { decoration, width, height };
  }

  return {
    image,

    update(decoration, width, height, view) {
      if (
        bakedFor?.decoration !== decoration ||
        bakedFor.width !== width ||
        bakedFor.height !== height
      ) {
        bake(decoration, width, height);
      }
      // Stretched to the World's exact size: the texture may overhang it by part of a texel.
      image.position.set(view.offsetX, view.offsetY);
      image.width = width * view.scale;
      image.height = height * view.scale;
    },

    destroy() {
      if (image.texture !== Texture.EMPTY) image.texture.destroy(true);
      image.destroy();
    },
  };
}
