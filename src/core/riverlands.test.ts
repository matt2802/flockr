import { describe, expect, it } from "vitest";
import {
  discsOf,
  foodBudgetShareOf,
  LANDSCAPES,
  landscapeConditions,
  landscapeNamed,
  type FoodPatch,
  type Landscape,
  type Thicket,
} from ".";

function landscape(name: string): Landscape {
  const found = landscapeNamed(name);
  if (!found) throw new Error(`${name} is missing from the Landscapes`);
  return found;
}

const riverlands = landscape("riverlands");
const classic = landscape("classic");

const RANDOM_SEEDS = Array.from({ length: 100 }, (_, i) => i + 1);

function foodPatchesOf(randomSeed: number): readonly FoodPatch[] {
  return landscapeConditions(riverlands, randomSeed).foodPatches ?? [];
}

function thicketsOf(randomSeed: number): readonly Thicket[] {
  return landscapeConditions(riverlands, randomSeed).thickets ?? [];
}

/** The share of the Food Energy `patches` regrow that their poorer Patches, their crumbs, regrow. */
function crumbShareOf(patches: readonly FoodPatch[]): number {
  const richest = Math.max(...patches.map(({ richness }) => richness ?? 0));
  const crumbs = patches.filter(({ richness }) => (richness ?? 0) < richest);
  return foodBudgetShareOf({ foodPatches: crumbs }) / foodBudgetShareOf({ foodPatches: patches });
}

describe("Riverlands", () => {
  it("is a Landscape found by its name", () => {
    expect(riverlands.label).toBe("Riverlands");
    expect(LANDSCAPES).toContain(riverlands);
  });

  it("regrows the Food Budget, within a tenth either way, whatever the Random Seed", () => {
    for (const randomSeed of RANDOM_SEEDS) {
      const share = foodBudgetShareOf(landscapeConditions(riverlands, randomSeed));

      expect(share, `Random Seed ${randomSeed}`).toBeGreaterThanOrEqual(0.9);
      expect(share, `Random Seed ${randomSeed}`).toBeLessThanOrEqual(1.1);
    }
  });

  it("runs across the World as a chain of Food Patches, none touching another", () => {
    for (const randomSeed of RANDOM_SEEDS) {
      const { width, height } = landscapeConditions(riverlands, randomSeed);
      const patches = foodPatchesOf(randomSeed);
      const discs = patches.flatMap(discsOf);

      expect(patches.length, `Random Seed ${randomSeed}`).toBeGreaterThanOrEqual(2);
      expect(Math.min(...discs.map(({ x, radius }) => x - radius))).toBeLessThan(width * 0.15);
      expect(Math.max(...discs.map(({ x, radius }) => x + radius))).toBeGreaterThan(width * 0.85);
      patches.forEach((patch, i) => {
        for (const disc of discsOf(patch)) {
          expect(disc.x - disc.radius).toBeGreaterThan(0);
          expect(disc.y - disc.radius).toBeGreaterThan(0);
          expect(disc.x + disc.radius).toBeLessThan(width);
          expect(disc.y + disc.radius).toBeLessThan(height);
          for (const other of patches.slice(i + 1).flatMap(discsOf)) {
            const distance = Math.hypot(disc.x - other.x, disc.y - other.y);
            expect(distance, `Random Seed ${randomSeed}`).toBeGreaterThan(
              disc.radius + other.radius,
            );
          }
        }
      });
    }
  });

  it("grows stretches as rich as Classic's bushes and as poor as its crumbs", () => {
    const classicRichness = (landscapeConditions(classic, 1).foodPatches ?? []).map(
      ({ richness }) => richness ?? 0,
    );

    for (const randomSeed of RANDOM_SEEDS) {
      const richness = foodPatchesOf(randomSeed).map(({ richness }) => richness ?? 0);

      expect(Math.max(...richness), `Random Seed ${randomSeed}`).toBe(Math.max(...classicRichness));
      expect(Math.min(...richness), `Random Seed ${randomSeed}`).toBe(Math.min(...classicRichness));
    }
  });

  it("grows about as much of its Food's Energy as crumbs as Classic does, over Random Seeds", () => {
    const classicShare = crumbShareOf(landscapeConditions(classic, 1).foodPatches ?? []);
    const shares = RANDOM_SEEDS.map((randomSeed) => crumbShareOf(foodPatchesOf(randomSeed)));
    const meanShare = shares.reduce((total, share) => total + share, 0) / shares.length;

    expect(meanShare).toBeGreaterThan(classicShare * 0.8);
    expect(meanShare).toBeLessThan(classicShare * 1.2);
  });

  it("winds a course drawn from its Random Seed, the same from the same", () => {
    expect(foodPatchesOf(1)).toEqual(foodPatchesOf(1));
    expect(foodPatchesOf(2)).not.toEqual(foodPatchesOf(1));
    const { width } = landscapeConditions(riverlands, 1);
    // Where the river crosses the middle of the World, to the nearest ten World units.
    const crossingHeightOf = (randomSeed: number) => {
      const discs = foodPatchesOf(randomSeed).flatMap(discsOf);
      const distances = discs.map(({ x }) => Math.abs(x - width / 2));
      return Math.round((discs[distances.indexOf(Math.min(...distances))]?.y ?? 0) / 10);
    };
    expect(new Set(RANDOM_SEEDS.map(crossingHeightOf)).size).toBeGreaterThan(10);
    for (const randomSeed of RANDOM_SEEDS) {
      const heights = foodPatchesOf(randomSeed)
        .flatMap(discsOf)
        .map(({ y }) => y);

      // A straight river would keep one height all the way across.
      expect(
        Math.max(...heights) - Math.min(...heights),
        `Random Seed ${randomSeed}`,
      ).toBeGreaterThan(50);
    }
  });

  it("lines the river with Thicket banks on both sides, leaving its middle open", () => {
    for (const randomSeed of RANDOM_SEEDS) {
      const { width, height } = landscapeConditions(riverlands, randomSeed);
      const riverDiscs = foodPatchesOf(randomSeed).flatMap(discsOf);
      const bankDiscs = thicketsOf(randomSeed).flatMap(discsOf);
      const sides = new Set<number>();

      expect(bankDiscs.length, `Random Seed ${randomSeed}`).toBeGreaterThan(0);
      for (const bank of bankDiscs) {
        expect(bank.x - bank.radius).toBeGreaterThan(0);
        expect(bank.y - bank.radius).toBeGreaterThan(0);
        expect(bank.x + bank.radius).toBeLessThan(width);
        expect(bank.y + bank.radius).toBeLessThan(height);
        const distances = riverDiscs.map((disc) => Math.hypot(bank.x - disc.x, bank.y - disc.y));
        const nearest = riverDiscs[distances.indexOf(Math.min(...distances))];
        if (!nearest) throw new Error("Riverlands grows no Food");
        // Each bank disc reaches over the river's edge, so Food grows in its Thicket.
        const overlaps = riverDiscs.some(
          (disc) => Math.hypot(bank.x - disc.x, bank.y - disc.y) < disc.radius + bank.radius,
        );
        expect(overlaps, `Random Seed ${randomSeed}`).toBe(true);
        // The river runs from left to right, so its banks lie above and below it.
        sides.add(Math.sign(bank.y - nearest.y));
        for (const disc of riverDiscs) {
          expect(
            Math.hypot(bank.x - disc.x, bank.y - disc.y),
            `Random Seed ${randomSeed}`,
          ).toBeGreaterThan(bank.radius);
        }
      }
      expect(sides, `Random Seed ${randomSeed}`).toEqual(new Set([-1, 1]));
    }
  });
});
