// Thicket (GLOSSARY), drawn as overgrown grass in its Landscape's Palette: a grass texture over the whole
// World, baked once per World and shown only inside Thicket's outline, so drawing it costs about
// nothing per display frame, even with thousands of Boids. It sits beneath Food, Carcasses and
// Boids, so Boids inside Thicket stay in plain sight.

import { AlphaFilter, Container, Graphics, Sprite } from "pixi.js";
import type { ThicketSnapshot } from "../core";
import { freeTexture, showBaked } from "./bakedTexture";
import { drawBlobs } from "./blobs";
import type { DecoratedWorld, OnScreen } from "./decoration";
import { THICKET_ALPHA, thicketGrassTexture } from "./thicketGrass";

export interface ThicketLayer {
  /** Thicket, to sit above the Food Patches. */
  readonly image: Container;
  /**
   * Fits Thicket to the World on screen. Its outline is traced only when the core hands over a new
   * array of Thickets, or for a newly decorated World; its grass is baked only for the latter, and
   * not at all while the World has no Thicket.
   */
  update(onScreen: OnScreen, thickets: readonly ThicketSnapshot[]): void;
  destroy(): void;
}

export function createThicketLayer(): ThicketLayer {
  // Thicket's outline, which the grass shows through, in World units.
  const outline = new Graphics();
  const grass = new Sprite();
  grass.mask = outline;
  const image = new Container({ children: [outline, grass] });
  // The whole layer is drawn opaque and faded at once, so where Thickets overlap no seam builds up.
  image.filters = [new AlphaFilter({ alpha: THICKET_ALPHA })];
  let bakedFor: DecoratedWorld | undefined;
  let tracedFor: DecoratedWorld | undefined;
  let tracedThickets: readonly ThicketSnapshot[] | undefined;

  return {
    image,

    update({ world, view }, thickets) {
      const { decoration, widthWorldUnits, heightWorldUnits } = world;
      image.visible = thickets.length > 0;
      if (!image.visible) return;
      if (world !== bakedFor) {
        const { palette, randomSeed } = decoration;
        showBaked(
          grass,
          thicketGrassTexture(palette, randomSeed, widthWorldUnits, heightWorldUnits),
        );
        bakedFor = world;
      }
      if (world !== tracedFor || thickets !== tracedThickets) {
        drawBlobs(outline, thickets, () => decoration.palette.thicket.base);
        tracedFor = world;
        tracedThickets = thickets;
      }
      // The outline and grass are both in World units, so the layer alone is fitted to the screen.
      image.position.set(view.offsetX, view.offsetY);
      image.scale.set(view.scale);
      // Stretched to the World's exact size: the texture may overhang it by part of a texel.
      grass.width = widthWorldUnits;
      grass.height = heightWorldUnits;
    },

    destroy() {
      freeTexture(grass.texture);
      image.destroy({ children: true });
    },
  };
}
