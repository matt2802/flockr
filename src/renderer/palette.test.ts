import { describe, expect, it } from "vitest";
import { LANDSCAPES } from "../core";
import { FOOD_COLOUR, paletteOf } from "./palette";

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

describe("a Landscape's Palette", () => {
  it("is its own: no two Landscapes share a Ground colour", () => {
    const grounds = LANDSCAPES.map(({ name }) => paletteOf(name).ground.base);
    expect(new Set(grounds).size).toBe(LANDSCAPES.length);
  });

  it.each(LANDSCAPES.map(({ name }) => [name]))("is tied to %s", (name) => {
    expect(() => paletteOf(name)).not.toThrow();
  });

  it("is missing for a Landscape that has none, rather than borrowed from another", () => {
    expect(() => paletteOf("nowhere")).toThrow(/nowhere/);
  });

  it.each(LANDSCAPES.map(({ name }) => [name]))(
    "lays %s's Ground in warm earth, as light as Canyons' at least, rather than a night sky",
    (name) => {
      // Canyons' dusky red earth is the benchmark for how a natural Ground feels.
      const { base } = paletteOf(name).ground;
      expect(luminanceOf(base)).toBeGreaterThanOrEqual(
        luminanceOf(paletteOf("canyons").ground.base),
      );
      // Earth is warm: its red runs well ahead of its blue, where a night sky's runs behind.
      expect(((base >> 16) & 0xff) - (base & 0xff)).toBeGreaterThanOrEqual(0x0c);
    },
  );

  it.each(LANDSCAPES.map(({ name }) => [name]))(
    "keeps %s's Ground dark, so Food stands out on its lightest tone",
    (name) => {
      // WCAG's bar for small text, AAA: Food is small, so it needs that much.
      expect(contrastRatio(FOOD_COLOUR, paletteOf(name).ground.light)).toBeGreaterThan(7);
    },
  );

  it.each(LANDSCAPES.map(({ name }) => [name]))(
    "shades %s's Ground from dark to light around its base",
    (name) => {
      const { base, dark, light } = paletteOf(name).ground;
      expect(luminanceOf(dark)).toBeLessThan(luminanceOf(base));
      expect(luminanceOf(light)).toBeGreaterThan(luminanceOf(base));
    },
  );
});
