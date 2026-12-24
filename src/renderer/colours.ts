// Colour arithmetic the decoration layers share, on 0xRRGGBB numbers. Kept free of PixiJS so it can
// be tested on its own.

/** The colour `t` of the way from `from` to `to`, channel by channel, as one opaque colour. */
export function mixColours(from: number, to: number, t: number): number {
  let mixed = 0;
  for (let shift = 0; shift <= 16; shift += 8) {
    const start = (from >> shift) & 0xff;
    const end = (to >> shift) & 0xff;
    mixed |= Math.round(start + (end - start) * t) << shift;
  }
  return mixed;
}

/**
 * The colour at `t` along a ramp of three tones: `dark` at 0, `base` at a half and `light` at 1,
 * shading evenly between.
 */
export function rampColour(dark: number, base: number, light: number, t: number): number {
  return t < 0.5 ? mixColours(dark, base, t * 2) : mixColours(base, light, (t - 0.5) * 2);
}

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
