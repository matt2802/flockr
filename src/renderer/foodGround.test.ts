import { describe, expect, it } from "vitest";
import { DEFAULT_FOOD_RICHNESS, FOOD_RICHNESS_BOUNDS, LANDSCAPES } from "../core";
import { foodGroundGrain, foodGroundTint } from "./foodGround";
import { FOOD_COLOUR, paletteOf } from "./palette";

const OASIS = paletteOf("oasis");
const LANDSCAPE_NAMES = LANDSCAPES.map(({ name }) => [name]);

/** WCAG's contrast ratio between two 0xRRGGBB colours, from 1 (none) to 21 (black on white). */
function contrastRatio(a: number, b: number): number {
  const [lighter, darker] = [luminanceOf(a), luminanceOf(b)].sort((x, y) => y - x);
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05);
}

/** WCAG's relative luminance of a 0xRRGGBB colour. */
function luminanceOf(colour: number): number {
  const [red, green, blue] = [16, 8, 0].map((shift) => {
    const channel = ((colour >> shift) & 0xff) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (red ?? 0) + 0.7152 * (green ?? 0) + 0.0722 * (blue ?? 0);
}

describe("a Food Patch's ground", () => {
  it("is tinted from the Palette's poor tone for the poorest Food Richness to its rich one for the richest", () => {
    expect(foodGroundTint(OASIS, FOOD_RICHNESS_BOUNDS.min)).toBe(OASIS.foodGround.poor);
    expect(foodGroundTint(OASIS, FOOD_RICHNESS_BOUNDS.max)).toBe(OASIS.foodGround.rich);
  });

  it("is tinted between the two for a Food Richness between", () => {
    const tint = foodGroundTint(OASIS, DEFAULT_FOOD_RICHNESS);
    expect(tint).not.toBe(OASIS.foodGround.poor);
    expect(tint).not.toBe(OASIS.foodGround.rich);
    for (const shift of [16, 8, 0]) {
      const [poor, rich, between] = [OASIS.foodGround.poor, OASIS.foodGround.rich, tint].map(
        (colour) => (colour >> shift) & 0xff,
      );
      expect(between).toBeGreaterThanOrEqual(Math.min(poor ?? 0, rich ?? 0));
      expect(between).toBeLessThanOrEqual(Math.max(poor ?? 0, rich ?? 0));
    }
  });

  it.each(LANDSCAPE_NAMES)("lets Food stand out on %s's rich and poor Patches alike", (name) => {
    const { poor, rich } = paletteOf(name).foodGround;
    // WCAG's bar for small text, AAA, as on the Ground: Food is small.
    expect(contrastRatio(FOOD_COLOUR, poor)).toBeGreaterThan(7);
    expect(contrastRatio(FOOD_COLOUR, rich)).toBeGreaterThan(7);
  });

  it.each(LANDSCAPE_NAMES)("reads apart for %s's rich and poor Patches", (name) => {
    const { poor, rich } = paletteOf(name).foodGround;
    expect(contrastRatio(poor, rich)).toBeGreaterThan(1.25);
  });

  it.each(LANDSCAPE_NAMES)("stands out from %s's Ground, even a poor Patch's", (name) => {
    const { foodGround, ground } = paletteOf(name);
    expect(contrastRatio(foodGround.poor, ground.light)).toBeGreaterThan(1.15);
  });
});

describe("the grain of a Food Patch's ground", () => {
  it("is the same for the same Random Seed", () => {
    expect(foodGroundGrain(42, 400, 300)).toEqual(foodGroundGrain(42, 400, 300));
  });

  it("differs for another Random Seed", () => {
    expect(foodGroundGrain(42, 400, 300).pixels).not.toEqual(foodGroundGrain(43, 400, 300).pixels);
  });

  it("covers the whole World", () => {
    const { width, height, worldUnitsPerTexel } = foodGroundGrain(42, 1600, 900);
    expect(width * worldUnitsPerTexel).toBeGreaterThanOrEqual(1600);
    expect(height * worldUnitsPerTexel).toBeGreaterThanOrEqual(900);
  });

  it("only shades the Patch's tint, mottling it without washing it out", () => {
    const { pixels } = foodGroundGrain(42, 1600, 900);
    const problems: string[] = [];
    const shades = new Set<number>();
    let darkest = 255;
    for (let texel = 0; texel < pixels.length; texel += 4) {
      const [red, green, blue, alpha] = pixels.subarray(texel, texel + 4);
      if (red !== green || green !== blue) problems.push(`texel ${texel / 4} isn't grey`);
      if (alpha !== 255) problems.push(`texel ${texel / 4} is see-through`);
      shades.add(red ?? -1);
      darkest = Math.min(darkest, red ?? 0);
    }
    expect(problems.slice(0, 5)).toEqual([]);
    // Mottled through many shades, but never darker than about two thirds of the tint, so a poor
    // Patch's ground still stands out from the Ground.
    expect(shades.size).toBeGreaterThanOrEqual(20);
    expect(darkest).toBeGreaterThanOrEqual(170);
  });
});
