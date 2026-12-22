import { describe, expect, it } from "vitest";
import { createWorld, type BoidPlacement, type FoodPatch, type Genome } from ".";

const EAST = 0;
const FLIES = 0;
const GRAZERS = 1;
// Mass 0.56 at three times the speed, against Mass 2.25.
const FLY: Partial<Genome> = { speed: 3, size: 3 };
const GRAZER: Partial<Genome> = { speed: 1, size: 6 };

// The same area of Food Patch in both layouts, so both regrow the same Energy per tick.
const AREA = Math.PI * 120 * 120;

/** One large, rich Patch in the middle of the World: a few "bushes". */
const ONE_RICH_PATCH: readonly FoodPatch[] = [{ x: 500, y: 500, radius: 120, richness: 100 }];

/** Twenty-five small, poor Patches of the same total area, scattered over the World in a grid. */
const SCATTERED_POOR_PATCHES: readonly FoodPatch[] = Array.from({ length: 25 }, (_, n) => ({
  x: 100 + 200 * (n % 5),
  y: 100 + 200 * Math.floor(n / 5),
  radius: Math.sqrt(AREA / 25 / Math.PI),
  richness: 2,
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
  it("on one large, rich Patch, a big Boid gains more Energy than a small, fast one", () => {
    expect(fliesPerGrazer(ONE_RICH_PATCH)).toBeLessThan(0.8);
  });

  it("across scattered, poor Patches, a small, fast Boid gains more Energy than a big one", () => {
    expect(fliesPerGrazer(SCATTERED_POOR_PATCHES)).toBeGreaterThan(1.2);
  });
});
