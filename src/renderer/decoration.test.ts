import { describe, expect, it } from "vitest";
import { decoratedWorldOf, decorationOf, keptObstacles } from "./decoration";

describe("a decorated World", () => {
  const decoration = decorationOf("classic", 42);

  it("stays the same one while its Decoration and size do, so its Decoration isn't baked again", () => {
    const world = decoratedWorldOf(undefined, decoration, 1600, 900);
    expect(decoratedWorldOf(world, decoration, 1600, 900)).toBe(world);
  });

  it("is a new one for a newly opened World or another size", () => {
    const world = decoratedWorldOf(undefined, decoration, 1600, 900);
    expect(decoratedWorldOf(world, decorationOf("classic", 42), 1600, 900)).not.toBe(world);
    expect(decoratedWorldOf(world, decoration, 800, 900)).not.toBe(world);
  });
});

describe("the Obstacles Decoration is drawn around", () => {
  const obstacles = [
    { x: 100, y: 100, radius: 20 },
    { x: 300, y: 200, radius: 30 },
  ];

  it("stay the same ones while the snapshot's Obstacles stand where they did", () => {
    const kept = keptObstacles(undefined, obstacles);
    expect(
      keptObstacles(
        kept,
        obstacles.map((obstacle) => ({ ...obstacle })),
      ),
    ).toBe(kept);
  });

  it("are new ones once an Obstacle is added, moved or removed", () => {
    const kept = keptObstacles(undefined, obstacles);
    expect(keptObstacles(kept, [...obstacles, { x: 5, y: 5, radius: 5 }])).not.toBe(kept);
    expect(
      keptObstacles(kept, [
        { x: 100, y: 100, radius: 20 },
        { x: 301, y: 200, radius: 30 },
      ]),
    ).not.toBe(kept);
    expect(keptObstacles(kept, obstacles.slice(1))).not.toBe(kept);
  });
});
