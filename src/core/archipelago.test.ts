import { describe, expect, it } from "vitest";
import {
  foodBudgetShareOf,
  LANDSCAPES,
  landscapeConditions,
  landscapeNamed,
  type Disc,
  type FoodPatch,
  type Landscape,
} from ".";

function landscape(name: string): Landscape {
  const found = landscapeNamed(name);
  if (!found) throw new Error(`${name} is missing from the Landscapes`);
  return found;
}

const archipelago = landscape("archipelago");
const classic = landscape("classic");

const RANDOM_SEEDS = Array.from({ length: 100 }, (_, i) => i + 1);

function blobsOf(randomSeed: number): readonly FoodPatch[] {
  return landscapeConditions(archipelago, randomSeed).foodPatches ?? [];
}

function discsOf(blob: FoodPatch): readonly Disc[] {
  return [blob, ...(blob.moreDiscs ?? [])];
}

describe("Archipelago", () => {
  it("is a Landscape found by its name", () => {
    expect(archipelago.label).toBe("Archipelago");
    expect(LANDSCAPES).toContain(archipelago);
  });

  it("regrows the Food budget, within a tenth either way, whatever the Random Seed", () => {
    for (const randomSeed of RANDOM_SEEDS) {
      const share = foodBudgetShareOf(landscapeConditions(archipelago, randomSeed));

      expect(share, `Random Seed ${randomSeed}`).toBeGreaterThanOrEqual(0.9);
      expect(share, `Random Seed ${randomSeed}`).toBeLessThanOrEqual(1.1);
    }
  });

  it("keeps the whole Food budget when a blob finds no place clear of the others", () => {
    // Drawing the same number every time shapes every blob alike and tries each where the first
    // went, so only the first finds a place.
    const crowded = archipelago.layOut(() => 0.5);

    expect(foodBudgetShareOf(crowded)).toBeCloseTo(1, 9);
  });

  it("scatters many small blobs, each a small part of the Food budget", () => {
    for (const randomSeed of RANDOM_SEEDS) {
      const blobs = blobsOf(randomSeed);

      expect(blobs.length, `Random Seed ${randomSeed}`).toBeGreaterThanOrEqual(12);
      expect(blobs.some((blob) => (blob.moreDiscs ?? []).length > 0)).toBe(true);
      for (const blob of blobs) {
        // Classic's bushes each regrow over a third of the budget.
        expect(foodBudgetShareOf({ foodPatches: [blob] })).toBeLessThan(0.15);
      }
    }
  });

  it("grows Food as poor as Classic's crumbs", () => {
    const classicRichness = (landscapeConditions(classic, 1).foodPatches ?? []).map(
      ({ richness }) => richness ?? 0,
    );
    const crumbRichness = Math.min(...classicRichness);

    for (const blob of blobsOf(1)) expect(blob.richness).toBeLessThanOrEqual(crumbRichness);
  });

  it("keeps every blob inside the World, with no blob touching another", () => {
    for (const randomSeed of RANDOM_SEEDS) {
      const { width, height } = landscapeConditions(archipelago, randomSeed);
      const blobs = blobsOf(randomSeed);

      blobs.forEach((blob, i) => {
        for (const disc of discsOf(blob)) {
          expect(disc.x - disc.radius).toBeGreaterThan(0);
          expect(disc.y - disc.radius).toBeGreaterThan(0);
          expect(disc.x + disc.radius).toBeLessThan(width);
          expect(disc.y + disc.radius).toBeLessThan(height);
          for (const other of blobs.slice(i + 1).flatMap(discsOf)) {
            const distance = Math.hypot(disc.x - other.x, disc.y - other.y);
            expect(distance, `Random Seed ${randomSeed}`).toBeGreaterThan(
              disc.radius + other.radius,
            );
          }
        }
      });
    }
  });

  it("lays out different blobs from different Random Seeds, and the same from the same", () => {
    expect(blobsOf(1)).toEqual(blobsOf(1));
    expect(blobsOf(2)).not.toEqual(blobsOf(1));
    const counts = new Set(RANDOM_SEEDS.map((randomSeed) => blobsOf(randomSeed).length));
    expect(counts.size).toBeGreaterThan(1);
  });
});
