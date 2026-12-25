import { describe, expect, it } from "vitest";
import { landscapeConditions, landscapeNamed, type Obstacle } from "../core";
import { specksOf, TUFT_BLADE_WIDTH_WORLD_UNITS, type Speck } from "./specks";

/** The Obstacles Canyons lays out from `randomSeed`: many, with Ridges of overlapping ones. */
function canyonsObstacles(randomSeed: number): readonly Obstacle[] {
  const canyons = landscapeNamed("canyons");
  if (!canyons) throw new Error("canyons is missing from the Landscapes");
  return landscapeConditions(canyons, randomSeed).obstacles ?? [];
}

/** How far a Speck is drawn from where it lies: a tuft's blades are stroked, so they reach further. */
function drawnReach({ kind, radius }: Speck): number {
  return kind === "tuft" ? radius + TUFT_BLADE_WIDTH_WORLD_UNITS / 2 : radius;
}

function touches(speck: Speck, obstacle: Obstacle): boolean {
  return (
    Math.hypot(speck.x - obstacle.x, speck.y - obstacle.y) < drawnReach(speck) + obstacle.radius
  );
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
        ...specksOf(randomSeed, 400, 300, []).filter((speck) => {
          const reach = drawnReach(speck);
          return (
            speck.x - reach < 0 ||
            speck.x + reach > 400 ||
            speck.y - reach < 0 ||
            speck.y + reach > 300
          );
        }),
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

  it("never overlap an Obstacle, even by the width of a tuft's stroke", () => {
    const obstacles: Obstacle[] = [];
    for (let y = 15; y < 300; y += 30) {
      for (let x = 15; x < 400; x += 30) obstacles.push({ x, y, radius: 9 });
    }
    const onObstacles: Speck[] = [];
    for (let randomSeed = 1; randomSeed <= 20; randomSeed++) {
      const specks = specksOf(randomSeed, 400, 300, obstacles);
      onObstacles.push(...specks.filter((speck) => obstacles.some((it) => touches(speck, it))));
    }
    expect(onObstacles).toEqual([]);
  });

  it("gather in clumps, leaving much of the Ground bare", () => {
    const specks = specksOf(42, 1600, 900, []);
    const cellWorldUnits = 40;
    const cellsWithSpecks = new Set(
      specks.map(
        ({ x, y }) => `${Math.floor(x / cellWorldUnits)},${Math.floor(y / cellWorldUnits)}`,
      ),
    );
    const cells = Math.ceil(1600 / cellWorldUnits) * Math.ceil(900 / cellWorldUnits);
    const share = cellsWithSpecks.size / cells;
    expect(share).toBeGreaterThan(0.15);
    expect(share).toBeLessThan(0.5);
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
