import { describe, expect, it } from "vitest";
import { createWorld, ratingOf, type BoidPlacement, type FoodPatch, type Genome } from ".";

const EAST = 0;
const FLIES = 0;
const GRAZERS = 1;
// Mass 0.56 at three times the speed, against Mass 2.25.
const FLY: Partial<Genome> = {
  sprintRating: ratingOf("sprintRating", 3),
  size: 3,
  toughnessRating: 0,
};
const GRAZER: Partial<Genome> = {
  sprintRating: ratingOf("sprintRating", 1),
  size: 6,
  toughnessRating: 0,
};

// The same area of Food Patch in both layouts, so both regrow the same Energy per tick.
const AREA = Math.PI * 120 * 120;

const RICH = 100;
const POOR = 2;

/** One large Patch in the middle of the World, of Food of `richness`: a few "bushes" when rich. */
const onePatch = (richness: number): readonly FoodPatch[] => [
  { x: 500, y: 500, radius: 120, richness },
];

/** Twenty-five small Patches of the same total area, scattered over the World in a grid. */
const scatteredPatches = (richness: number): readonly FoodPatch[] =>
  Array.from({ length: 25 }, (_, n) => ({
    x: 100 + 200 * (n % 5),
    y: 100 + 200 * Math.floor(n / 5),
    radius: Math.sqrt(AREA / 25 / Math.PI),
    richness,
  }));

/**
 * Energy each Species gained, counting Guts, from `foodPatches` over a 600-tick run in which six
 * flies and six grazers start together in the middle of the World, against the same run unfed.
 */
function gains(randomSeed: number, foodPatches: readonly FoodPatch[]): [number, number] {
  const boids: BoidPlacement[] = [];
  for (let n = 0; n < 6; n++) {
    const y = 440 + n * 20;
    boids.push({ x: 500, y, headingRadians: EAST, speciesId: FLIES, genome: FLY, energy: 20 });
    boids.push({
      x: 500,
      y: y + 10,
      headingRadians: EAST,
      speciesId: GRAZERS,
      genome: GRAZER,
      energy: 20,
    });
  }
  const conditions = {
    randomSeed,
    width: 1000,
    height: 1000,
    species: [
      { name: "Flies", colour: "#ffffff" },
      { name: "Grazers", colour: "#7fd4ff" },
    ],
    boids,
    environment: { mutationRate: 0 },
  };
  const fed = createWorld({ ...conditions, foodPatches });
  const unfed = createWorld(conditions);
  fed.advance(600);
  unfed.advance(600);
  /** What the Boids of `speciesId` hold in `world`, in Energy and in their Guts. */
  const held = (world: typeof fed, speciesId: number) =>
    world
      .snapshot()
      .boids.filter((boid) => boid.speciesId === speciesId)
      .reduce((total, boid) => total + boid.energy + boid.gut, 0);
  return [held(fed, FLIES) - held(unfed, FLIES), held(fed, GRAZERS) - held(unfed, GRAZERS)];
}

/** What the flies gained for every unit of Energy the grazers did, over several seeds. */
function fliesPerGrazer(foodPatches: readonly FoodPatch[]): number {
  let flies = 0;
  let grazers = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const [fromFlies, fromGrazers] = gains(seed, foodPatches);
    flies += fromFlies;
    grazers += fromGrazers;
  }
  return flies / grazers;
}

describe("Food richness and size", () => {
  // Each compares the same layout at two Food richnesses, so it is the richness that tips it.
  it("on one large Patch, rich Food lets a big Boid gain more Energy than a small, fast one, and far more than poor Food does", () => {
    const rich = fliesPerGrazer(onePatch(RICH));
    expect(rich).toBeLessThan(0.8);
    expect(rich).toBeLessThan(0.5 * fliesPerGrazer(onePatch(POOR)));
  });

  it("across scattered Patches, poor Food lets a small, fast Boid gain more Energy than a big one, and far more than rich Food does", () => {
    const poor = fliesPerGrazer(scatteredPatches(POOR));
    expect(poor).toBeGreaterThan(1.2);
    expect(poor).toBeGreaterThan(1.5 * fliesPerGrazer(scatteredPatches(RICH)));
  });
});
