// The texels a decoration layer works out once, laid over the World, for the renderer to bake into
// a texture. Kept free of PixiJS so each layer's texels can be tested on their own.

/** Texels laid over the World, row by row, four bytes (red, green, blue, alpha) each. */
export interface BakedTexture {
  readonly width: number;
  readonly height: number;
  /** How many World units each texel spans, along each side. */
  readonly worldUnitsPerTexel: number;
  readonly pixels: Uint8Array;
}

/** Clear texels over a World `widthWorldUnits` by `heightWorldUnits`, each `worldUnitsPerTexel` across. */
export function clearTexels(
  widthWorldUnits: number,
  heightWorldUnits: number,
  worldUnitsPerTexel: number,
): BakedTexture {
  const width = Math.ceil(widthWorldUnits / worldUnitsPerTexel);
  const height = Math.ceil(heightWorldUnits / worldUnitsPerTexel);
  return { width, height, worldUnitsPerTexel, pixels: new Uint8Array(width * height * 4) };
}

/**
 * Opaque texels over a World `widthWorldUnits` by `heightWorldUnits`, each `worldUnitsPerTexel`
 * across, coloured by `colourAt` from the World point at the texel's centre and its place.
 */
export function opaqueTexels(
  widthWorldUnits: number,
  heightWorldUnits: number,
  worldUnitsPerTexel: number,
  colourAt: (x: number, y: number, column: number, row: number) => number,
): BakedTexture {
  const baked = clearTexels(widthWorldUnits, heightWorldUnits, worldUnitsPerTexel);
  for (let row = 0; row < baked.height; row++) {
    const y = (row + 0.5) * worldUnitsPerTexel;
    for (let column = 0; column < baked.width; column++) {
      const x = (column + 0.5) * worldUnitsPerTexel;
      setTexel(baked, row * baked.width + column, colourAt(x, y, column, row));
    }
  }
  return baked;
}

/** Sets texel number `texel` of `baked` to `colour`, at opacity `alpha` from 0 to 1. */
export function setTexel(baked: BakedTexture, texel: number, colour: number, alpha = 1): void {
  const at = texel * 4;
  baked.pixels[at] = (colour >> 16) & 0xff;
  baked.pixels[at + 1] = (colour >> 8) & 0xff;
  baked.pixels[at + 2] = colour & 0xff;
  baked.pixels[at + 3] = Math.round(alpha * 255);
}
