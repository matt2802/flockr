import { describe, expect, it } from "vitest";
import { paletteOf } from "./palette";
import { thicketScrubTexture } from "./thicketScrub";

const OASIS = paletteOf("oasis");

describe("Thicket's scrub", () => {
  it("is the same for the same Landscape and Random Seed", () => {
    expect(thicketScrubTexture(OASIS, 42, 300, 200)).toEqual(
      thicketScrubTexture(OASIS, 42, 300, 200),
    );
  });

  it("differs for another Random Seed", () => {
    expect(thicketScrubTexture(OASIS, 42, 300, 200).pixels).not.toEqual(
      thicketScrubTexture(OASIS, 43, 300, 200).pixels,
    );
  });

  it("follows the Palette: it differs for another Landscape", () => {
    expect(thicketScrubTexture(OASIS, 42, 300, 200).pixels).not.toEqual(
      thicketScrubTexture(paletteOf("classic"), 42, 300, 200).pixels,
    );
  });

  it("covers the whole World", () => {
    const { width, height, worldUnitsPerTexel } = thicketScrubTexture(OASIS, 42, 1600, 900);
    expect(width * worldUnitsPerTexel).toBeGreaterThanOrEqual(1600);
    expect(height * worldUnitsPerTexel).toBeGreaterThanOrEqual(900);
  });

  it("stays in the Palette: every texel lies between its dark and light Thicket tones", () => {
    const { pixels } = thicketScrubTexture(OASIS, 42, 400, 300);
    const { dark, light } = OASIS.thicket;
    const outOfRange: string[] = [];
    for (let texel = 0; texel < pixels.length; texel += 4) {
      for (const [channel, shift] of [16, 8, 0].entries()) {
        const value = pixels[texel + channel] ?? -1;
        if (value < ((dark >> shift) & 0xff) || value > ((light >> shift) & 0xff)) {
          outOfRange.push(`texel ${texel / 4} channel ${channel}: ${value}`);
        }
      }
      if (pixels[texel + 3] !== 255) outOfRange.push(`texel ${texel / 4} is see-through`);
    }
    expect(outOfRange.slice(0, 5)).toEqual([]);
  });

  it("reads as dense scrub: it is streaked through with both shadowed and lit twigs", () => {
    const { pixels } = thicketScrubTexture(OASIS, 42, 400, 300);
    const { dark, light } = OASIS.thicket;
    // How far a texel's red lies from the dark tone's towards the light tone's, from 0 to 1.
    const darkRed = (dark >> 16) & 0xff;
    const lightRed = (light >> 16) & 0xff;
    let nearDark = 0;
    let nearLight = 0;
    const texels = pixels.length / 4;
    for (let texel = 0; texel < pixels.length; texel += 4) {
      const tone = ((pixels[texel] ?? 0) - darkRed) / (lightRed - darkRed);
      if (tone < 0.1) nearDark++;
      if (tone > 0.75) nearLight++;
    }
    expect(nearDark / texels).toBeGreaterThan(0.1);
    expect(nearLight / texels).toBeGreaterThan(0.05);
  });
});
