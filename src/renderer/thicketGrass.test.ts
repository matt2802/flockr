import { describe, expect, it } from "vitest";
import { LANDSCAPES, landscapeConditions } from "../core";
import { mixColours } from "./colours";
import { BOID_EDGE_COLOUR, paletteOf } from "./palette";
import { THICKET_ALPHA, thicketGrassTexture } from "./thicketGrass";

const OASIS = paletteOf("oasis");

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

/** Every Species colour a Landscape's line-up draws, over many Random Seeds. */
function lineUpColours(): number[] {
  const colours = new Set<number>();
  for (const landscape of LANDSCAPES) {
    for (let randomSeed = 1; randomSeed <= 40; randomSeed++) {
      for (const { colour } of landscapeConditions(landscape, randomSeed).species ?? []) {
        colours.add(Number.parseInt(colour.slice(1), 16));
      }
    }
  }
  return [...colours];
}

/** How far a texel's red lies from the dark Thicket tone's towards the light one's, from 0 to 1. */
function toneOf(pixels: Uint8Array, texel: number): number {
  const darkRed = (OASIS.thicket.dark >> 16) & 0xff;
  const lightRed = (OASIS.thicket.light >> 16) & 0xff;
  return ((pixels[texel * 4] ?? 0) - darkRed) / (lightRed - darkRed);
}

describe("Thicket's grass", () => {
  it("is the same for the same Landscape and Random Seed", () => {
    expect(thicketGrassTexture(OASIS, 42, 300, 200)).toEqual(
      thicketGrassTexture(OASIS, 42, 300, 200),
    );
  });

  it("differs for another Random Seed", () => {
    expect(thicketGrassTexture(OASIS, 42, 300, 200).pixels).not.toEqual(
      thicketGrassTexture(OASIS, 43, 300, 200).pixels,
    );
  });

  it("follows the Palette: it differs for another Landscape", () => {
    expect(thicketGrassTexture(OASIS, 42, 300, 200).pixels).not.toEqual(
      thicketGrassTexture(paletteOf("classic"), 42, 300, 200).pixels,
    );
  });

  it("covers the whole World", () => {
    const { width, height, worldUnitsPerTexel } = thicketGrassTexture(OASIS, 42, 1600, 900);
    expect(width * worldUnitsPerTexel).toBeGreaterThanOrEqual(1600);
    expect(height * worldUnitsPerTexel).toBeGreaterThanOrEqual(900);
  });

  it("stays in the Palette: every texel lies between its dark and light Thicket tones", () => {
    const { pixels } = thicketGrassTexture(OASIS, 42, 400, 300);
    const { dark, light } = OASIS.thicket;
    const outOfRange: string[] = [];
    for (let texel = 0; texel < pixels.length; texel += 4) {
      for (const [channel, shift] of [16, 8, 0].entries()) {
        const value = pixels[texel + channel] ?? -1;
        const ends = [(dark >> shift) & 0xff, (light >> shift) & 0xff];
        if (value < Math.min(...ends) || value > Math.max(...ends)) {
          outOfRange.push(`texel ${texel / 4} channel ${channel}: ${value}`);
        }
      }
      if (pixels[texel + 3] !== 255) outOfRange.push(`texel ${texel / 4} is see-through`);
    }
    expect(outOfRange.slice(0, 5)).toEqual([]);
  });

  it("reads as overgrown: dark depths streaked through with lit blades", () => {
    const { pixels } = thicketGrassTexture(OASIS, 42, 400, 300);
    let nearDark = 0;
    let nearLight = 0;
    const texels = pixels.length / 4;
    for (let texel = 0; texel < texels; texel++) {
      const tone = toneOf(pixels, texel);
      if (tone < 0.15) nearDark++;
      if (tone > 0.75) nearLight++;
    }
    expect(nearDark / texels).toBeGreaterThan(0.1);
    expect(nearLight / texels).toBeGreaterThan(0.05);
  });

  it("stands its blades up, as grass, rather than strewing them every way", () => {
    const { pixels, width, height } = thicketGrassTexture(OASIS, 42, 400, 300);
    const lit = (column: number, row: number): boolean =>
      toneOf(pixels, row * width + column) > 0.75;
    // Along an upright blade, a lit texel's neighbour above is lit far more often than the one
    // beside it.
    let litAbove = 0;
    let litBeside = 0;
    for (let row = 1; row < height; row++) {
      for (let column = 0; column < width - 1; column++) {
        if (!lit(column, row)) continue;
        if (lit(column, row - 1)) litAbove++;
        if (lit(column + 1, row)) litBeside++;
      }
    }
    expect(litAbove).toBeGreaterThan(litBeside * 1.5);
  });

  it.each(LANDSCAPES.map(({ name }) => [name]))(
    "keeps Boids of every Species in sight on %s's Ground and Turf, and inside its Thicket",
    (name) => {
      const { ground, turf, thicket } = paletteOf(name);
      const colours = lineUpColours();
      expect(colours.length).toBeGreaterThan(4);
      // Thicket is drawn faded over the Ground or a Food Patch's Turf; Boids are drawn over it.
      const overThicket = (under: number): number[] =>
        [thicket.dark, thicket.light].map((blade) => mixColours(under, blade, THICKET_ALPHA));
      const onGround = [
        ground.dark,
        ground.light,
        ...overThicket(ground.dark),
        ...overThicket(ground.light),
      ];
      const onTurf = [turf.poor, turf.rich, ...overThicket(turf.poor), ...overThicket(turf.rich)];
      for (const colour of colours) {
        // A pale Boid stands out on a dark background by its fill, and on a lighter one by its
        // dark edge.
        const standsOut = (background: number): number =>
          Math.max(contrastRatio(colour, background), contrastRatio(BOID_EDGE_COLOUR, background));
        const label = (background: number): string =>
          `#${colour.toString(16)} on #${background.toString(16)}`;
        // On the Ground, WCAG's bar for shapes that must be made out, as a Boid must.
        for (const background of onGround) {
          expect(standsOut(background), label(background)).toBeGreaterThan(3);
        }
        // Turf is a highlight, so a Boid stands out a little less on it, though still plainly.
        for (const background of onTurf) {
          expect(standsOut(background), label(background)).toBeGreaterThan(2.5);
        }
      }
    },
  );
});
