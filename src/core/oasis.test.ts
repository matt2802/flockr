import { describe, expect, it } from "vitest";
import {
  discsOf,
  foodBudgetShareOf,
  LANDSCAPES,
  landscapeConditions,
  landscapeNamed,
  TRAIT_BOUNDS,
  type Disc,
  type FoodPatch,
  type InitialConditions,
  type Landscape,
  type Thicket,
} from ".";

function landscape(name: string): Landscape {
  const found = landscapeNamed(name);
  if (!found) throw new Error(`${name} is missing from the Landscapes`);
  return found;
}

const oasis = landscape("oasis");
const classic = landscape("classic");

const RANDOM_SEEDS = Array.from({ length: 100 }, (_, i) => i + 1);

function layoutOf(randomSeed: number): InitialConditions {
  return landscapeConditions(oasis, randomSeed);
}

/** The richest Food Patch: the bush. */
function bushOf({ foodPatches = [] }: InitialConditions): FoodPatch {
  const [bush] = [...foodPatches].sort((a, b) => (b.richness ?? 0) - (a.richness ?? 0));
  if (!bush) throw new Error("Oasis laid out no Food");
  return bush;
}

/** The middle of the bush: the average of its discs' centres. */
function middleOf(patch: FoodPatch): { x: number; y: number } {
  const discs = discsOf(patch);
  const mean = (of: (disc: Disc) => number) =>
    discs.reduce((total, disc) => total + of(disc), 0) / discs.length;
  return { x: mean(({ x }) => x), y: mean(({ y }) => y) };
}

function thicketDiscsOf({ thickets = [] }: InitialConditions): Disc[] {
  return thickets.flatMap((thicket: Thicket) => [thicket, ...(thicket.moreDiscs ?? [])]);
}

function inAny(discs: readonly Disc[], x: number, y: number): boolean {
  return discs.some((disc) => Math.hypot(x - disc.x, y - disc.y) < disc.radius);
}

/**
 * The share of the directions out from the bush's middle in which a Boid heading straight for the
 * Wall would cross Thicket.
 */
function ringedShare(conditions: InitialConditions): number {
  const { width, height } = conditions;
  const middle = middleOf(bushOf(conditions));
  const discs = thicketDiscsOf(conditions);
  const directions = 360;
  let ringed = 0;
  for (let d = 0; d < directions; d++) {
    const angle = (2 * Math.PI * d) / directions;
    for (let distance = 0; ; distance += 2) {
      const x = middle.x + distance * Math.cos(angle);
      const y = middle.y + distance * Math.sin(angle);
      if (x < 0 || y < 0 || x > width || y > height) break;
      if (inAny(discs, x, y)) {
        ringed++;
        break;
      }
    }
  }
  return ringed / directions;
}

describe("Oasis", () => {
  it("is a Landscape found by its name", () => {
    expect(oasis.label).toBe("Oasis");
    expect(LANDSCAPES).toContain(oasis);
  });

  it("regrows the Food Budget, within a tenth either way, whatever the Random Seed", () => {
    for (const randomSeed of RANDOM_SEEDS) {
      const share = foodBudgetShareOf(landscapeConditions(oasis, randomSeed));

      expect(share, `Random Seed ${randomSeed}`).toBeGreaterThanOrEqual(0.9);
      expect(share, `Random Seed ${randomSeed}`).toBeLessThanOrEqual(1.1);
    }
  });

  it("rings its bush with Thicket, broken by gaps a big Boid passes through at full speed", () => {
    for (const randomSeed of RANDOM_SEEDS.slice(0, 20)) {
      const conditions = layoutOf(randomSeed);
      const { thickets = [] } = conditions;
      const share = ringedShare(conditions);

      expect(share, `Random Seed ${randomSeed}`).toBeGreaterThan(0.75);
      expect(share, `Random Seed ${randomSeed}`).toBeLessThan(1);
      // Each stretch of ring between two gaps is one Thicket, so a gap lies between any two.
      expect(thickets.length).toBeGreaterThanOrEqual(1);
      expect(thickets.length).toBeLessThanOrEqual(3);
      thickets.forEach((thicket, i) => {
        for (const other of thickets.slice(i + 1)) {
          for (const disc of [thicket, ...(thicket.moreDiscs ?? [])]) {
            for (const across of [other, ...(other.moreDiscs ?? [])]) {
              const apart =
                Math.hypot(disc.x - across.x, disc.y - across.y) - disc.radius - across.radius;
              expect(apart, `Random Seed ${randomSeed}`).toBeGreaterThan(2 * TRAIT_BOUNDS.size.max);
            }
          }
        }
      });
    }
  });

  it("keeps its Thicket inside the World and off the middle of its bush", () => {
    for (const randomSeed of RANDOM_SEEDS) {
      const conditions = layoutOf(randomSeed);
      const { width, height } = conditions;
      const discs = thicketDiscsOf(conditions);

      for (const disc of discs) {
        expect(disc.x - disc.radius, `Random Seed ${randomSeed}`).toBeGreaterThan(0);
        expect(disc.y - disc.radius, `Random Seed ${randomSeed}`).toBeGreaterThan(0);
        expect(disc.x + disc.radius, `Random Seed ${randomSeed}`).toBeLessThan(width);
        expect(disc.y + disc.radius, `Random Seed ${randomSeed}`).toBeLessThan(height);
      }
      for (const { x, y } of discsOf(bushOf(conditions))) {
        expect(inAny(discs, x, y), `Random Seed ${randomSeed}`).toBe(false);
      }
    }
  });

  it("grows most of its Food in the bush, and the rest in sparse crumbs beyond the ring", () => {
    const classicRichness = (landscapeConditions(classic, 1).foodPatches ?? []).map(
      ({ richness }) => richness ?? 0,
    );
    for (const randomSeed of RANDOM_SEEDS) {
      const conditions = layoutOf(randomSeed);
      const bush = bushOf(conditions);
      const crumbs = (conditions.foodPatches ?? []).filter((patch) => patch !== bush);
      const ring = thicketDiscsOf(conditions);
      const { width = 0, height = 0 } = conditions;

      expect(bush.richness).toBe(Math.max(...classicRichness));
      expect(foodBudgetShareOf({ foodPatches: [bush] })).toBeGreaterThan(0.75);
      expect(crumbs.length, `Random Seed ${randomSeed}`).toBeGreaterThanOrEqual(3);
      for (const crumb of crumbs) {
        expect(crumb.richness).toBe(Math.min(...classicRichness));
        for (const disc of discsOf(crumb)) {
          // Out at the edges: nearer a Wall than the bush, never in the ring, inside the World.
          const fromWall = Math.min(disc.x, disc.y, width - disc.x, height - disc.y);
          const fromBush = Math.min(
            ...discsOf(bush).map((b) => Math.hypot(disc.x - b.x, disc.y - b.y) - b.radius),
          );
          expect(fromWall, `Random Seed ${randomSeed}`).toBeLessThan(fromBush);
          expect(fromWall, `Random Seed ${randomSeed}`).toBeGreaterThan(disc.radius);
          expect(discsOverlapAny([disc], ring), `Random Seed ${randomSeed}`).toBe(false);
        }
      }
    }
  });

  it("lays out a different bush, ring and crumbs from different Random Seeds", () => {
    expect(layoutOf(1).foodPatches).toEqual(layoutOf(1).foodPatches);
    expect(bushOf(layoutOf(2))).not.toEqual(bushOf(layoutOf(1)));
    expect(layoutOf(2).thickets).not.toEqual(layoutOf(1).thickets);
    const gaps = new Set(RANDOM_SEEDS.map((seed) => layoutOf(seed).thickets?.length));
    const crumbs = new Set(RANDOM_SEEDS.map((seed) => layoutOf(seed).foodPatches?.length));
    const thicknesses = new Set(RANDOM_SEEDS.map((seed) => layoutOf(seed).thickets?.[0]?.radius));
    expect(gaps.size).toBeGreaterThan(1);
    expect(crumbs.size).toBeGreaterThan(1);
    expect(thicknesses.size).toBeGreaterThan(1);
  });

  it("keeps the whole Food Budget when a crumb finds no place clear of the others", () => {
    // Drawing the same number every time tries every crumb where the first went.
    expect(foodBudgetShareOf(oasis.layOut(() => 0.5))).toBeCloseTo(1, 9);
  });
});

/** Whether any of `some` overlaps any of `others`. */
function discsOverlapAny(some: readonly Disc[], others: readonly Disc[]): boolean {
  return some.some((disc) =>
    others.some(
      (other) => Math.hypot(disc.x - other.x, disc.y - other.y) < disc.radius + other.radius,
    ),
  );
}
