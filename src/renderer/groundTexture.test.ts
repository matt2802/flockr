import { describe, expect, it } from "vitest";
import { groundTexture } from "./groundTexture";
import { paletteOf } from "./palette";

const CANYONS = paletteOf("canyons");

describe("the Ground texture", () => {
  it("is the same for the same Landscape and Random Seed", () => {
    expect(groundTexture(CANYONS, 42, 400, 300)).toEqual(groundTexture(CANYONS, 42, 400, 300));
  });

  it("differs for another Random Seed", () => {
    expect(groundTexture(CANYONS, 42, 400, 300).pixels).not.toEqual(
      groundTexture(CANYONS, 43, 400, 300).pixels,
    );
  });

  it("differs for another Landscape", () => {
    expect(groundTexture(CANYONS, 42, 400, 300).pixels).not.toEqual(
      groundTexture(paletteOf("oasis"), 42, 400, 300).pixels,
    );
  });

  it("covers the whole World", () => {
    const { width, height, worldUnitsPerTexel } = groundTexture(CANYONS, 42, 1600, 900);
    expect(width * worldUnitsPerTexel).toBeGreaterThanOrEqual(1600);
    expect(height * worldUnitsPerTexel).toBeGreaterThanOrEqual(900);
  });

  it("stays quiet: every texel lies between the Palette's dark and light Ground tones", () => {
    const { pixels } = groundTexture(CANYONS, 42, 1600, 900);
    const { dark, light } = CANYONS.ground;
    const outOfRange: string[] = [];
    const reds = new Set<number>();
    for (let texel = 0; texel < pixels.length; texel += 4) {
      for (const [channel, shift] of [16, 8, 0].entries()) {
        const value = pixels[texel + channel] ?? -1;
        if (value < ((dark >> shift) & 0xff) || value > ((light >> shift) & 0xff)) {
          outOfRange.push(`texel ${texel / 4} channel ${channel}: ${value}`);
        }
      }
      if (pixels[texel + 3] !== 255) outOfRange.push(`texel ${texel / 4} is see-through`);
      reds.add(pixels[texel] ?? -1);
    }
    expect(outOfRange.slice(0, 5)).toEqual([]);
    // Not flat: it is shaded through several tones between them.
    expect(reds.size).toBeGreaterThanOrEqual(5);
  });
});
