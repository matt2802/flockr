import { describe, expect, it } from "vitest";
import { DECORATION_LAYERS, decorationRandom, decorationSeed, fractalNoise } from "./seededNoise";

/** The first `count` numbers `random` draws. */
function draws(random: () => number, count = 8): number[] {
  return Array.from({ length: count }, () => random());
}

/** Fractal noise sampled over a grid of World units, a sample every `spacing`. */
function noiseGrid(seed: number, spacing = 37): number[] {
  const samples: number[] = [];
  for (let y = 0; y < 900; y += spacing) {
    for (let x = 0; x < 1600; x += spacing) samples.push(fractalNoise(seed, x, y));
  }
  return samples;
}

describe("a decoration layer's random numbers", () => {
  it("are the same for the same Random Seed", () => {
    expect(draws(decorationRandom(42, "specks"))).toEqual(draws(decorationRandom(42, "specks")));
  });

  it("differ for another Random Seed", () => {
    expect(draws(decorationRandom(42, "specks"))).not.toEqual(
      draws(decorationRandom(43, "specks")),
    );
  });

  it("differ from every other layer's, so adding one layer never shifts another", () => {
    const seeds = DECORATION_LAYERS.map((layer) => decorationSeed(42, layer));
    expect(new Set(seeds).size).toBe(DECORATION_LAYERS.length);
    const firstDraws = DECORATION_LAYERS.map((layer) => decorationRandom(42, layer)());
    expect(new Set(firstDraws).size).toBe(DECORATION_LAYERS.length);
  });

  it("lie in [0, 1)", () => {
    for (const draw of draws(decorationRandom(7, "ground"), 1000)) {
      expect(draw).toBeGreaterThanOrEqual(0);
      expect(draw).toBeLessThan(1);
    }
  });
});

describe("fractal noise", () => {
  it("is the same at a point for the same seed", () => {
    expect(noiseGrid(42)).toEqual(noiseGrid(42));
  });

  it("differs for another seed", () => {
    expect(noiseGrid(42)).not.toEqual(noiseGrid(43));
  });

  it("lies in [0, 1) and spreads across it", () => {
    const samples = noiseGrid(42, 11);
    expect(Math.min(...samples)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...samples)).toBeLessThan(1);
    // Not flat: it reaches well below and well above the middle.
    expect(Math.min(...samples)).toBeLessThan(0.35);
    expect(Math.max(...samples)).toBeGreaterThan(0.65);
  });

  it("changes smoothly: points a World unit apart are close", () => {
    for (let x = 0; x < 1600; x += 13) {
      expect(Math.abs(fractalNoise(42, x + 1, 300) - fractalNoise(42, x, 300))).toBeLessThan(0.1);
    }
  });
});
