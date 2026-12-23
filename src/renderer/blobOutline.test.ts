import { describe, expect, it } from "vitest";
import type { Disc } from "../core";
import { foodPatchOutline, type FoodPatchShape } from "./foodPatchOutline";

/** The area inside a closed outline of flat [x0, y0, x1, y1, …] points, by the shoelace formula. */
function areaInside(outline: readonly number[]): number {
  let twiceArea = 0;
  for (let i = 0; i < outline.length; i += 2) {
    const j = (i + 2) % outline.length;
    twiceArea +=
      (outline[i] ?? 0) * (outline[j + 1] ?? 0) - (outline[j] ?? 0) * (outline[i + 1] ?? 0);
  }
  return Math.abs(twiceArea) / 2;
}

/** Whether (x, y) lies inside a closed outline, by counting the edges a ray from it crosses. */
function isInside(outline: readonly number[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0; i < outline.length; i += 2) {
    const j = (i + 2) % outline.length;
    const [xi, yi, xj, yj] = [
      outline[i] ?? 0,
      outline[i + 1] ?? 0,
      outline[j] ?? 0,
      outline[j + 1] ?? 0,
    ];
    if (yi > y !== yj > y && x < xi + ((y - yi) * (xj - xi)) / (yj - yi)) inside = !inside;
  }
  return inside;
}

function areaOf(shape: FoodPatchShape): number {
  return shape.holes.reduce((area, hole) => area - areaInside(hole), areaInside(shape.outline));
}

describe("the outline of a Food Patch of several discs", () => {
  const first = { x: 0, y: 0, radius: 100 };
  const second = { x: 150, y: 0, radius: 100 };
  const twoDiscs: Disc[] = [first, second];

  it("is one shape with no holes, about as big as the discs together", () => {
    const shapes = foodPatchOutline(twoDiscs);

    expect(shapes).toHaveLength(1);
    const [shape] = shapes;
    expect(shape?.holes).toEqual([]);
    // Two discs of radius r, d apart, share a lens of 2r²·acos(d / 2r) − (d / 2)·√(4r² − d²).
    const lens = 20_000 * Math.acos(0.75) - 75 * Math.sqrt(40_000 - 150 ** 2);
    const area = 20_000 * Math.PI - lens;
    expect(areaOf(shape ?? { outline: [], holes: [] }) / area).toBeGreaterThan(0.99);
    expect(areaOf(shape ?? { outline: [], holes: [] }) / area).toBeLessThan(1.05);
  });

  it("follows each disc's edge away from where they join", () => {
    const [shape] = foodPatchOutline(twoDiscs);
    const outline = shape?.outline ?? [];

    expect(isInside(outline, -95, 0)).toBe(true);
    expect(isInside(outline, -105, 0)).toBe(false);
    expect(isInside(outline, 0, 95)).toBe(true);
    expect(isInside(outline, 0, -105)).toBe(false);
    expect(isInside(outline, 245, 0)).toBe(true);
    expect(isInside(outline, 255, 0)).toBe(false);
  });

  it("rounds the joins between discs rather than pinching them", () => {
    // Where the two circles cross, their union has a sharp notch; the outline fills it out.
    const crossingY = Math.sqrt(100 ** 2 - 75 ** 2);
    const [shape] = foodPatchOutline(twoDiscs);
    const outline = shape?.outline ?? [];

    expect(isInside(outline, 75, crossingY + 2)).toBe(true);
    expect(isInside(outline, 75, -crossingY - 2)).toBe(true);
  });

  it("keeps discs that are far apart as separate shapes", () => {
    const shapes = foodPatchOutline([
      { x: 0, y: 0, radius: 50 },
      { x: 400, y: 0, radius: 50 },
    ]);

    expect(shapes).toHaveLength(2);
  });

  it("leaves a hole where a ring of discs closes around empty ground", () => {
    const ring: Disc[] = Array.from({ length: 12 }, (_, i) => ({
      x: 300 * Math.cos((i * Math.PI) / 6),
      y: 300 * Math.sin((i * Math.PI) / 6),
      radius: 100,
    }));
    const shapes = foodPatchOutline(ring);

    expect(shapes).toHaveLength(1);
    expect(shapes[0]?.holes).toHaveLength(1);
    expect(isInside(shapes[0]?.outline ?? [], 0, 0)).toBe(true);
    expect(isInside(shapes[0]?.holes[0] ?? [], 0, 0)).toBe(true);
  });
});
