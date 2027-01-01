import { describe, expect, it } from "vitest";
import {
  createWorld,
  DEFAULT_WORLD,
  discsOf,
  FOOD_BUDGET_PER_TICK,
  foodBudgetShareOf,
  landscapeConditions,
  landscapeNamed,
  LANDSCAPES,
  ratingOf,
  TRAIT_BOUNDS,
  type Disc,
  type FoodPatch,
  type Landscape,
  type SpeciesDefinition,
} from ".";

/** A Landscape laying out `foodPatches` for a grazer and a hunter, or the Species given. */
function landscapeOf(
  foodPatches: readonly FoodPatch[],
  species: readonly SpeciesDefinition[] = [
    { name: "Grazer", colour: "#88cc88", seed: { diet: "herbivore" } },
    { name: "Hunter", colour: "#cc4444", seed: { diet: "carnivore" } },
  ],
): Landscape {
  return { name: "test", label: "Test", layOut: () => ({ foodPatches }), lineUp: () => species };
}

// The area of Food Patch that regrows the whole Food Budget, measured against a lone disc's share.
const BUDGET_AREA =
  (Math.PI * 100 ** 2) / foodBudgetShareOf({ foodPatches: [{ x: 0, y: 0, radius: 100 }] });

/** One Food Patch covering `share` of the Food Budget's area. */
function patchOfBudgetShare(share: number): FoodPatch {
  return { x: 800, y: 450, radius: Math.sqrt((share * BUDGET_AREA) / Math.PI) };
}

function startingCounts(landscape: Landscape): (number | undefined)[] {
  return (landscapeConditions(landscape, 1).species ?? []).map(({ boidCount }) => boidCount);
}

describe("Landscapes", () => {
  it("include Classic, found by its name", () => {
    const classic = landscapeNamed("classic");

    expect(classic?.label).toBe("Classic");
    expect(LANDSCAPES).toContain(classic);
    expect(landscapeNamed("atlantis")).toBeUndefined();
  });

  it("lay out Thicket in the World they start", () => {
    const thicket = { x: 300, y: 200, radius: 80, moreDiscs: [{ x: 360, y: 200, radius: 60 }] };
    const landscape: Landscape = {
      ...landscapeOf([patchOfBudgetShare(1)]),
      layOut: () => ({ foodPatches: [patchOfBudgetShare(1)], thickets: [thicket] }),
    };

    expect(createWorld(landscapeConditions(landscape, 1)).snapshot().thickets).toEqual([thicket]);
  });
});

describe("every Landscape", () => {
  it.each(LANDSCAPES.map((landscape) => [landscape.label, landscape] as const))(
    "%s gives the same World from the same Random Seed, and another from another",
    (_label, landscape) => {
      const boidsFrom = (randomSeed: number) =>
        createWorld(landscapeConditions(landscape, randomSeed)).snapshot().boids;

      expect(landscapeConditions(landscape, 7)).toEqual(landscapeConditions(landscape, 7));
      expect(boidsFrom(7)).toEqual(boidsFrom(7));
      expect(boidsFrom(8)).not.toEqual(boidsFrom(7));
    },
  );

  it.each(LANDSCAPES.map((landscape) => [landscape.label, landscape] as const))(
    "%s starts every Species' Seed ignoring Thicket",
    (_label, landscape) => {
      for (const randomSeed of [1, 2, 3]) {
        const { species } = createWorld(landscapeConditions(landscape, randomSeed)).snapshot();
        for (const { seed } of species) expect(seed.thicketAttitude).toBe(0);
      }
    },
  );

  it("lays out from the Random Seed it is given", () => {
    const scattered: Landscape = {
      name: "scattered",
      label: "Scattered",
      layOut: (random) => ({
        foodPatches: [{ x: random() * 1600, y: random() * 900, radius: 100 }],
      }),
      lineUp: () => [{ name: "Grazer", colour: "#88cc88" }],
    };
    const patchesFrom = (randomSeed: number) =>
      landscapeConditions(scattered, randomSeed).foodPatches;

    expect(patchesFrom(7)).toEqual(patchesFrom(7));
    expect(patchesFrom(8)).not.toEqual(patchesFrom(7));
  });
});

describe("a Landscape's line-up", () => {
  it("draws from its own generator, so it never moves the layout", () => {
    const withLineUpDrawing = (draws: number): Landscape => ({
      name: "scattered",
      label: "Scattered",
      layOut: (random) => ({
        foodPatches: [{ x: random() * 1600, y: random() * 900, radius: 100 }],
      }),
      lineUp: (random) => {
        for (let d = 0; d < draws; d++) random();
        return [
          {
            name: "Grazer",
            colour: "#88cc88",
            seed: { sprintRating: ratingOf("sprintRating", 1 + random()) },
          },
        ];
      },
    });
    const conditions = (draws: number) => landscapeConditions(withLineUpDrawing(draws), 7);

    expect(conditions(5).foodPatches).toEqual(conditions(0).foodPatches);
    expect(conditions(5).species).not.toEqual(conditions(0).species);
  });
});

describe("every Landscape but Classic", () => {
  const drawn = LANDSCAPES.filter(({ name }) => name !== "classic");
  const lineUpOf = (landscape: Landscape, randomSeed: number) =>
    landscapeConditions(landscape, randomSeed).species ?? [];
  const randomSeeds = Array.from({ length: 40 }, (_, index) => index + 1);

  it.each(drawn.map((landscape) => [landscape.label, landscape] as const))(
    "%s draws its line-up from its Random Seed, another from another",
    (_label, landscape) => {
      expect(lineUpOf(landscape, 7)).toEqual(lineUpOf(landscape, 7));
      expect(lineUpOf(landscape, 8)).not.toEqual(lineUpOf(landscape, 7));
      const names = new Set(randomSeeds.map((seed) => lineUpOf(landscape, seed)[0]?.name));
      expect(names.size).toBeGreaterThan(1);
    },
  );

  it.each(drawn.map((landscape) => [landscape.label, landscape] as const))(
    "%s starts with herbivore and carnivore Species, each named and coloured apart",
    (_label, landscape) => {
      for (const randomSeed of randomSeeds) {
        const lineUp = lineUpOf(landscape, randomSeed);
        const [herbivore, carnivore] = lineUp;

        expect(lineUp).toHaveLength(2);
        expect(herbivore?.seed?.diet).toBe("herbivore");
        expect(herbivore?.seed?.smallFoodAttitude).toBe(1);
        expect(herbivore?.seed?.richFoodAttitude).toBe(1);
        expect(carnivore?.seed?.diet).toBe("carnivore");
        expect(carnivore?.seed?.smallFoodAttitude).toBe(0);
        expect(carnivore?.seed?.richFoodAttitude).toBe(0);
        // The same build but for Bite traded for Sight: the carnivore differs from the herbivore in
        // what it eats, how it fights and how far it sees, not how it moves or what it can take.
        for (const trait of ["size", "sprintRating", "toughnessRating", "sightShape"] as const) {
          expect(carnivore?.seed?.[trait], trait).toBe(herbivore?.seed?.[trait]);
        }
        expect(new Set(lineUp.map(({ name }) => name)).size).toBe(lineUp.length);
        expect(new Set(lineUp.map(({ colour }) => colour)).size).toBe(lineUp.length);
      }
    },
  );
});

describe("the Food Budget", () => {
  it("is about 17 Energy regrown per tick at regrowth rate 1", () => {
    expect(FOOD_BUDGET_PER_TICK).toBeCloseTo(17.24, 2);
  });

  it("measures Food Patches by their area alone, whatever their Food richness", () => {
    // Twice the budget's area, in one poor Patch and in one rich one.
    const twice = patchOfBudgetShare(2);

    expect(foodBudgetShareOf({ foodPatches: [{ ...twice, richness: 1 }] })).toBeCloseTo(2, 9);
    expect(foodBudgetShareOf({ foodPatches: [{ ...twice, richness: 100 }] })).toBeCloseTo(2, 9);
    expect(foodBudgetShareOf({})).toBe(0);
  });
});

describe("a Landscape's starting counts", () => {
  it("follow the Food its Patches regrow against the Food Budget", () => {
    expect(startingCounts(landscapeOf([patchOfBudgetShare(1)]))).toEqual([300, 40]);
    expect(startingCounts(landscapeOf([patchOfBudgetShare(2)]))).toEqual([600, 80]);
    expect(startingCounts(landscapeOf([patchOfBudgetShare(0.5)]))).toEqual([150, 20]);
  });

  it("share the herbivores evenly between its herbivore Species, by their Seeds' Diet", () => {
    const species: SpeciesDefinition[] = [
      { name: "Grazer", colour: "#88cc88" },
      { name: "Browser", colour: "#88cccc", seed: { diet: "herbivore" } },
      { name: "Hunter", colour: "#cc4444", seed: { diet: "carnivore" } },
    ];

    expect(startingCounts(landscapeOf([patchOfBudgetShare(1)], species))).toEqual([150, 150, 40]);
  });
});

describe("Classic", () => {
  const classic = landscapeNamed("classic");
  if (!classic) throw new Error("Classic is missing from the Landscapes");

  it("is the default World, with the Random Seed it is given", () => {
    const { randomSeed, ...rest } = landscapeConditions(classic, 123);

    expect(randomSeed).toBe(123);
    expect(rest).toEqual(DEFAULT_WORLD);
  });

  it("starts with 300 Skimmer herbivores and 40 Quill carnivores", () => {
    const species = landscapeConditions(classic, 1).species ?? [];

    expect(species.map(({ name, boidCount }) => [name, boidCount])).toEqual([
      ["Skimmer", 300],
      ["Quill", 40],
    ]);
  });

  it("measures at the Food Budget", () => {
    expect(foodBudgetShareOf(landscapeConditions(classic, 1))).toBe(1);
  });

  it("lays out the same Food Patches, Thicket and Obstacles whatever the Random Seed", () => {
    const layoutOf = (randomSeed: number) => {
      const { foodPatches, thickets, obstacles } = landscapeConditions(classic, randomSeed);
      return { foodPatches, thickets, obstacles };
    };

    expect(layoutOf(1)).toEqual(layoutOf(2));
  });

  it("lays out Thicket hugging one of its bushes, and none of its other Food Patches", () => {
    const { foodPatches = [], thickets = [] } = landscapeConditions(classic, 1);
    const richest = Math.max(...foodPatches.map(({ richness }) => richness ?? 0));
    const touched = foodPatches.filter((patch) =>
      thickets.some((thicket) => discsOverlapAny(discsOf(thicket), discsOf(patch))),
    );

    expect(thickets.length).toBeGreaterThan(0);
    expect(touched).toHaveLength(1);
    expect(touched[0]?.richness).toBe(richest);
  });

  it("lays out two or three Obstacles, each clear of every Food Patch", () => {
    const { foodPatches = [], obstacles = [] } = landscapeConditions(classic, 1);

    expect(obstacles.length).toBeGreaterThanOrEqual(2);
    expect(obstacles.length).toBeLessThanOrEqual(3);
    for (const patch of foodPatches) {
      // Room for the biggest Boid between an Obstacle and the Food at a Patch's edge.
      const gap = 2 * TRAIT_BOUNDS.size.max;
      expect(discsOverlapAny(obstacles, discsOf(patch), gap)).toBe(false);
    }
  });
});

/** Whether any disc of `some` comes within `gap` of any disc of `others`. */
function discsOverlapAny(some: readonly Disc[], others: readonly Disc[], gap = 0): boolean {
  return some.some((disc) =>
    others.some(
      (other) => Math.hypot(disc.x - other.x, disc.y - other.y) < disc.radius + other.radius + gap,
    ),
  );
}
