import { describe, expect, it } from "vitest";
import { LANDSCAPES, landscapeConditions, landscapeNamed } from "../core";
import {
  LANDSCAPE_CHOICES,
  landscapeChoiceIndex,
  landscapeChoiceOf,
  newWorld,
  replaySearchOf,
  worldFromUrl,
} from "./worldFromUrl";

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

describe("the URL of the running World", () => {
  it("names its Landscape and Random Seed, so that reloading it replays the World", () => {
    const world = worldFromUrl("", always(0.25));
    const search = replaySearchOf(world, "");
    // Picked at random, a quarter of the way along the Landscapes.
    const picked = LANDSCAPES[Math.floor(0.25 * LANDSCAPES.length)]?.name ?? "";

    expect(search).toBe(`?landscape=${picked}&seed=${String(2 ** 30)}`);
    expect(worldFromUrl(search, always(0.75)).conditions).toEqual(world.conditions);
  });

  it("keeps ?boids= and the rest of the query string", () => {
    const search = replaySearchOf(
      worldFromUrl("?boids=680", always(0)),
      "?seed=9&boids=680&debug=1",
    );

    expect(new URLSearchParams(search).get("seed")).toBe("0");
    expect(new URLSearchParams(search).get("debug")).toBe("1");
    expect(startingCounts(search)).toEqual([600, 80]);
  });
});

describe("a New World", () => {
  it("is the chosen Landscape laid out from a newly drawn Random Seed", () => {
    const world = newWorld(classic, "?landscape=classic&seed=123", always(0.5));

    expect(world.landscape).toBe(classic);
    expect(world.randomSeed).toBe(2 ** 31);
    expect(world.conditions).toEqual(landscapeConditions(classic, 2 ** 31));
  });

  it("starts about as many Boids as the running World's ?boids= asks for", () => {
    const world = newWorld(classic, "?landscape=classic&seed=123&boids=680", always(0));

    expect((world.conditions.species ?? []).map(({ boidCount }) => boidCount)).toEqual([600, 80]);
  });
});

describe("the Landscape picker", () => {
  it("offers Random first, then every Landscape by its label", () => {
    expect(LANDSCAPE_CHOICES[0]).toEqual({ landscape: undefined, label: "Random" });
    expect(LANDSCAPE_CHOICES.slice(1)).toEqual(
      LANDSCAPES.map((landscape) => ({ landscape, label: landscape.label })),
    );
    expect(LANDSCAPE_CHOICES.slice(1)).toContainEqual({ landscape: classic, label: "Classic" });
  });

  it("starts on the Landscape the URL names, so a shared URL's New World stays on it", () => {
    expect(landscapeChoiceOf("?landscape=classic&seed=123")).toBe(classic);
    expect(landscapeChoiceIndex(landscapeChoiceOf("?landscape=classic"))).toBeGreaterThan(0);
  });

  it("starts on Random when the URL names no Landscape there is", () => {
    for (const search of ["", "?seed=123", "?landscape=atlantis", "?landscape="]) {
      expect(landscapeChoiceOf(search)).toBeUndefined();
      expect(landscapeChoiceIndex(landscapeChoiceOf(search))).toBe(0);
    }
  });

  it("makes Random a New World on any Landscape, whichever is running", () => {
    LANDSCAPES.forEach((landscape, index) => {
      const draw = (index + 0.5) / LANDSCAPES.length;
      const world = newWorld(undefined, "?landscape=classic&seed=123", always(draw));

      expect(world.landscape).toBe(landscape);
    });
  });
});
