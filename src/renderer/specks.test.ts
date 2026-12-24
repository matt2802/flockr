import { describe, expect, it } from "vitest";
import { landscapeConditions, landscapeNamed, type Obstacle } from "../core";
import { specksOf, type Speck } from "./specks";

/** The Obstacles Canyons lays out from `randomSeed`: many, with Ridges of overlapping ones. */
function canyonsObstacles(randomSeed: number): readonly Obstacle[] {
  const canyons = landscapeNamed("canyons");
  if (!canyons) throw new Error("canyons is missing from the Landscapes");
  return landscapeConditions(canyons, randomSeed).obstacles ?? [];
}

function touches(speck: Speck, obstacle: Obstacle): boolean {
  return Math.hypot(speck.x - obstacle.x, speck.y - obstacle.y) < speck.radius + obstacle.radius;
}

describe("Specks", () => {
  it("are the same for the same Random Seed", () => {
    const specks = specksOf(42, 1600, 900, []);
    expect(specks.length).toBeGreaterThan(0);
    expect(specksOf(42, 1600, 900, [])).toEqual(specks);
  });

  it("lie elsewhere for another Random Seed", () => {
    expect(specksOf(43, 1600, 900, [])).not.toEqual(specksOf(42, 1600, 900, []));
  });

  it("lie wholly inside the World", () => {
    const outside: Speck[] = [];
    for (let randomSeed = 1; randomSeed <= 20; randomSeed++) {
      outside.push(
        ...specksOf(randomSeed, 400, 300, []).filter(
          ({ x, y, radius }) =>
            x - radius < 0 || x + radius > 400 || y - radius < 0 || y + radius > 300,
        ),
      );
    }
    expect(outside).toEqual([]);
  });

  it("never overlap an Obstacle", () => {
    const obstacles = canyonsObstacles(42);
    expect(obstacles.length).toBeGreaterThan(10);
    const specks = specksOf(42, 1600, 900, obstacles);
    expect(specks.length).toBeGreaterThan(0);
    const onObstacles = specks.filter((speck) => obstacles.some((it) => touches(speck, it)));
    expect(onObstacles).toEqual([]);
  });

  it("keep their places when Obstacles are removed, and come back where they stood", () => {
    const obstacles = canyonsObstacles(42);
    const withObstacles = specksOf(42, 1600, 900, obstacles);
    const without = specksOf(42, 1600, 900, []);
    const clearOfObstacles = without.filter((speck) => !obstacles.some((it) => touches(speck, it)));
    expect(clearOfObstacles).toEqual(withObstacles);
    expect(without.length).toBeGreaterThan(withObstacles.length);
  });
});
