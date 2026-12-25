// Hands PixiJS the texels a decoration layer works out (see texels.ts) as a texture, and frees the
// texture it replaces, so a World opened afresh never leaks the last one's.

import { BufferImageSource, Texture } from "pixi.js";
import type { BakedTexture } from "./texels";

/** Something that shows a texture, such as one of PixiJS's images. */
interface ShowsTexture {
  texture: Texture;
}

/**
 * Shows `baked` on `on` in place of what it showed, smoothed as it is stretched over the World,
 * and frees the texture it showed before. Returns the new texture.
 */
export function showBaked(on: ShowsTexture, baked: BakedTexture): Texture {
  const old = on.texture;
  on.texture = new Texture({
    source: new BufferImageSource({
      resource: baked.pixels,
      width: baked.width,
      height: baked.height,
      format: "rgba8unorm",
      scaleMode: "linear",
    }),
  });
  freeTexture(old);
  return on.texture;
}

/** Frees `texture`, unless it is PixiJS's shared empty one. */
export function freeTexture(texture: Texture): void {
  if (texture !== Texture.EMPTY) texture.destroy(true);
}
