// A texture a decoration layer works out once, texel by texel, and hands PixiJS to draw.

import { BufferImageSource, Texture } from "pixi.js";

/** Texels laid over the World, row by row, four bytes (red, green, blue, alpha) each. */
export interface BakedTexture {
  readonly width: number;
  readonly height: number;
  /** How many World units each texel spans, along each side. */
  readonly worldUnitsPerTexel: number;
  readonly pixels: Uint8Array;
}

/** A PixiJS texture of `baked`, smoothed as it is stretched over the World. */
export function textureOf(baked: BakedTexture): Texture {
  return new Texture({
    source: new BufferImageSource({
      resource: baked.pixels,
      width: baked.width,
      height: baked.height,
      format: "rgba8unorm",
      scaleMode: "linear",
    }),
  });
}
