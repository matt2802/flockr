// Thicket (GLOSSARY), drawn as scrub in its Landscape's Palette: a scrub texture over the whole
// World, baked once per World and shown only inside Thicket's outline, so drawing it costs about
// nothing per display frame, even with thousands of Boids. It sits beneath Food, Carcasses and
// Boids, so Boids inside Thicket stay in plain sight.

import { AlphaFilter, BufferImageSource, Container, Graphics, Sprite, Texture } from "pixi.js";
import type { Decoration, View } from "./decoration";
import { thicketScrubTexture } from "./thicketScrub";

// Laid over the Food Patches translucent, so a Patch inside Thicket still shows. The whole layer is
// drawn opaque and faded at once, so where Thickets overlap no seam builds up.
const THICKET_ALPHA = 0.34;

export interface ThicketLayer {
  /** Thicket, to sit above the Food Patches. */
  readonly container: Container;
  /** Thicket's outline, which the scrub shows through: draw every Thicket into it, in World units. */
  readonly outline: Graphics;
  /**
   * Fits Thicket to the World on screen, baking its scrub first if the World's decoration or size
   * has changed since it was last baked. A World with no Thicket bakes none.
   */
  update(
    decoration: Decoration,
    hasThicket: boolean,
    widthWorldUnits: number,
    heightWorldUnits: number,
    view: View,
  ): void;
  destroy(): void;
}

export function createThicketLayer(): ThicketLayer {
  const outline = new Graphics();
  const scrub = new Sprite();
  scrub.mask = outline;
  const container = new Container({ children: [outline, scrub] });
  container.filters = [new AlphaFilter({ alpha: THICKET_ALPHA })];
  let bakedFor: { decoration: Decoration; width: number; height: number } | undefined;

  function bake(decoration: Decoration, width: number, height: number): void {
    const baked = thicketScrubTexture(decoration.palette, decoration.randomSeed, width, height);
    const old = scrub.texture;
    scrub.texture = new Texture({
      source: new BufferImageSource({
        resource: baked.pixels,
        width: baked.width,
        height: baked.height,
        format: "rgba8unorm",
        // Smoothed as it is stretched, so its twigs don't shimmer.
        scaleMode: "linear",
      }),
    });
    if (old !== Texture.EMPTY) old.destroy(true);
    bakedFor = { decoration, width, height };
  }

  return {
    container,
    outline,

    update(decoration, hasThicket, width, height, view) {
      container.visible = hasThicket;
      if (!hasThicket) return;
      if (
        bakedFor?.decoration !== decoration ||
        bakedFor.width !== width ||
        bakedFor.height !== height
      ) {
        bake(decoration, width, height);
      }
      // The outline and scrub are both in World units, so the layer alone is fitted to the screen.
      container.position.set(view.offsetX, view.offsetY);
      container.scale.set(view.scale);
      // Stretched to the World's exact size: the texture may overhang it by part of a texel.
      scrub.width = width;
      scrub.height = height;
    },

    destroy() {
      if (scrub.texture !== Texture.EMPTY) scrub.texture.destroy(true);
      container.destroy({ children: true });
    },
  };
}
