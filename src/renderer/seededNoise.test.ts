import { describe, expect, it } from "vitest";
import { DECORATION_LAYERS, decorationRandom, decorationSeed } from "./seededNoise";

// Each layer's own tests show it is the same for the same Random Seed and differs for another.
// What no one layer's test can show is that layers draw apart from each other.
describe("Decoration", () => {
  it("draws each layer's random numbers apart, so retuning one layer never shifts another", () => {
    const seeds = DECORATION_LAYERS.map((layer) => decorationSeed(42, layer));
    expect(new Set(seeds).size).toBe(DECORATION_LAYERS.length);
    const firstDraws = DECORATION_LAYERS.map((layer) => decorationRandom(42, layer)());
    expect(new Set(firstDraws).size).toBe(DECORATION_LAYERS.length);
  });
});
