import { describe, expect, it } from "vitest";
import { LANDSCAPES, landscapeConditions, landscapeNamed } from "../core";
import { worldFromUrl } from "./worldFromUrl";

const classic = landscapeNamed("classic");
if (!classic) throw new Error("Classic is missing from the Landscapes");

/** Stands in for Math.random, always drawing `value`. */
function always(value: number): () => number {
  return () => value;
}

function startingCounts(search: string): (number | undefined)[] {
  const { conditions } = worldFromUrl(search, always(0));
  return (conditions.species ?? []).map(({ boidCount }) => boidCount);
}

describe("the World a page URL opens", () => {
  it("is the named Landscape laid out from the Random Seed: ?landscape=classic&seed=123", () => {
    const world = worldFromUrl("?landscape=classic&seed=123", always(0.5));

    expect(world.landscape).toBe(classic);
    expect(world.randomSeed).toBe(123);
    expect(world.conditions).toEqual(landscapeConditions(classic, 123));
  });

  it("is a Landscape picked at random when the URL names none, or none there is", () => {
    for (const search of ["?seed=123", "?landscape=atlantis&seed=123", "?landscape=&seed=123"]) {
      expect(LANDSCAPES).toContain(worldFromUrl(search, always(0)).landscape);
      expect(LANDSCAPES).toContain(worldFromUrl(search, always(0.999)).landscape);
    }
  });

  it("has a random Random Seed when the URL gives none", () => {
    expect(worldFromUrl("?landscape=classic", always(0.5)).randomSeed).toBe(2 ** 31);
    expect(worldFromUrl("?landscape=classic&seed=abc", always(0)).randomSeed).toBe(0);
  });

  it("starts about ?boids= Boids, in the line-up's proportions", () => {
    expect(startingCounts("?landscape=classic")).toEqual([300, 40]);
    expect(startingCounts("?landscape=classic&boids=680")).toEqual([600, 80]);
    expect(startingCounts("?landscape=classic&boids=-5")).toEqual([300, 40]);
  });
});
