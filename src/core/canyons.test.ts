import { describe, expect, it } from "vitest";
import {
  createWorld,
  DEFAULT_FOOD_RICHNESS,
  discsOf,
  foodBudgetShareOf,
  LANDSCAPES,
  landscapeConditions,
  landscapeNamed,
  TRAIT_BOUNDS,
  type Disc,
  type FoodPatch,
  type Obstacle,
} from ".";

const RANDOM_SEEDS = Array.from({ length: 50 }, (_, i) => i + 1);

// The grid open ground is measured on, in World units, and how far from an Obstacle a Boid's
// centre must keep to pass: the size of the biggest Boid a Seed can have.
const CELL = 5;
const PASSAGE_MARGIN = TRAIT_BOUNDS.size.max;

/**
 * How many separate pieces the open ground falls into: the ground a Boid of the biggest size can
 * stand on, joined wherever it could walk from one cell to the next.
 */
function openGroundPieces(width: number, height: number, obstacles: readonly Obstacle[]): number {
  const columns = Math.ceil(width / CELL);
  const rows = Math.ceil(height / CELL);
  const blocked = new Uint8Array(columns * rows);
  for (const { x, y, radius } of obstacles) {
    const reach = radius + PASSAGE_MARGIN;
    const fromRow = Math.max(0, Math.floor((y - reach) / CELL));
    const toRow = Math.min(rows - 1, Math.floor((y + reach) / CELL));
    const fromColumn = Math.max(0, Math.floor((x - reach) / CELL));
    const toColumn = Math.min(columns - 1, Math.floor((x + reach) / CELL));
    for (let row = fromRow; row <= toRow; row++) {
      for (let column = fromColumn; column <= toColumn; column++) {
        const dx = (column + 0.5) * CELL - x;
        const dy = (row + 0.5) * CELL - y;
        if (dx * dx + dy * dy < reach * reach) blocked[row * columns + column] = 1;
      }
    }
  }
  let pieces = 0;
  for (let start = 0; start < blocked.length; start++) {
    if (blocked[start]) continue;
    pieces++;
    blocked[start] = 1;
    const toVisit = [start];
    for (let cell = toVisit.pop(); cell !== undefined; cell = toVisit.pop()) {
      const column = cell % columns;
      const neighbours = [
        column > 0 ? cell - 1 : -1,
        column < columns - 1 ? cell + 1 : -1,
        cell - columns,
        cell + columns,
      ];
      for (const neighbour of neighbours) {
        if (neighbour < 0 || neighbour >= blocked.length || blocked[neighbour]) continue;
        blocked[neighbour] = 1;
        toVisit.push(neighbour);
      }
    }
  }
  return pieces;
}

/** Whether a disc keeps clear of every Obstacle, touching at most. */
function isClearOf(obstacles: readonly Obstacle[], disc: Disc): boolean {
  return obstacles.every(
    (obstacle) =>
      Math.hypot(disc.x - obstacle.x, disc.y - obstacle.y) >= disc.radius + obstacle.radius,
  );
}

/** Whether a Food Patch's discs overlap into one piece, rather than lying in separate pieces. */
function isInOnePiece(patch: FoodPatch): boolean {
  const discs = discsOf(patch);
  const reached = new Set([discs[0]]);
  for (let grew = true; grew;) {
    grew = false;
    for (const disc of discs) {
      if (reached.has(disc)) continue;
      const overlaps = [...reached].some(
        (other) =>
          other && Math.hypot(disc.x - other.x, disc.y - other.y) < disc.radius + other.radius,
      );
      if (overlaps) {
        reached.add(disc);
        grew = true;
      }
    }
  }
  return reached.size === discs.length;
}

/** Whether the straight line across the World at height `y` runs into an Obstacle. */
function rowIsBlocked(obstacles: readonly Obstacle[], y: number): boolean {
  return obstacles.some((obstacle) => Math.abs(obstacle.y - y) < obstacle.radius);
}

describe("Canyons", () => {
  const canyons = landscapeNamed("canyons");
  if (!canyons) throw new Error("Canyons is missing from the Landscapes");

  it("is a Landscape the page can open on, found by its name", () => {
    expect(canyons.label).toBe("Canyons");
    expect(LANDSCAPES).toContain(canyons);
  });

  it("lays out its Obstacles from the Random Seed", () => {
    const obstaclesFrom = (randomSeed: number) =>
      landscapeConditions(canyons, randomSeed).obstacles;

    expect(obstaclesFrom(7)).toEqual(obstaclesFrom(7));
    expect(obstaclesFrom(8)).not.toEqual(obstaclesFrom(7));
  });

  it("leaves all its open ground connected, every Valley reachable from every other", () => {
    for (const randomSeed of RANDOM_SEEDS) {
      const { width = 0, height = 0, obstacles = [] } = landscapeConditions(canyons, randomSeed);

      expect(openGroundPieces(width, height, obstacles), `Random Seed ${randomSeed}`).toBe(1);
    }
  });

  it("raises Ridges of Obstacles across the World, which block most straight ways across it", () => {
    for (const randomSeed of RANDOM_SEEDS) {
      const { obstacles = [], height = 0 } = landscapeConditions(canyons, randomSeed);
      const rows = Array.from({ length: height / 10 }, (_, i) => i * 10 + 5);
      const blocked = rows.filter((y) => rowIsBlocked(obstacles, y)).length;

      expect(blocked / rows.length, `Random Seed ${randomSeed}`).toBeGreaterThan(0.6);
    }
  });

  it("regrows the Food Budget, within a tenth either way", () => {
    for (const randomSeed of RANDOM_SEEDS) {
      const share = foodBudgetShareOf(landscapeConditions(canyons, randomSeed));

      expect(share, `Random Seed ${randomSeed}`).toBeGreaterThanOrEqual(0.9);
      expect(share, `Random Seed ${randomSeed}`).toBeLessThanOrEqual(1.1);
    }
  });

  it("grows medium Food in every Valley", () => {
    for (const randomSeed of [1, 2, 3]) {
      const { foodPatches = [] } = landscapeConditions(canyons, randomSeed);

      expect(foodPatches.length).toBeGreaterThan(0);
      for (const patch of foodPatches) {
        expect(patch.richness, `Random Seed ${randomSeed}`).toBe(DEFAULT_FOOD_RICHNESS);
      }
    }
  });

  it("grows each Valley's Food in one Food Patch, in one piece", () => {
    for (const randomSeed of RANDOM_SEEDS) {
      const { foodPatches = [] } = landscapeConditions(canyons, randomSeed);

      expect(foodPatches.every(isInOnePiece), `Random Seed ${randomSeed}`).toBe(true);
    }
  });

  it("keeps its Food Patches clear of every Obstacle and inside the World, so none of their Food is lost", () => {
    for (const randomSeed of RANDOM_SEEDS) {
      const {
        foodPatches = [],
        obstacles = [],
        width = 0,
        height = 0,
      } = landscapeConditions(canyons, randomSeed);
      const discs = foodPatches.flatMap(discsOf);

      expect(
        discs.every((disc) => isClearOf(obstacles, disc)),
        `Random Seed ${randomSeed}`,
      ).toBe(true);
      expect(
        discs.every(
          ({ x, y, radius }) =>
            x - radius >= 0 && y - radius >= 0 && x + radius <= width && y + radius <= height,
        ),
        `Random Seed ${randomSeed}`,
      ).toBe(true);
    }
  });

  it("starts no Food inside an Obstacle, and no Boid overlapping one", () => {
    for (const randomSeed of RANDOM_SEEDS.slice(0, 10)) {
      const { food, boids, obstacles } = createWorld(
        landscapeConditions(canyons, randomSeed),
      ).snapshot();

      expect(food.length, `Random Seed ${randomSeed}`).toBeGreaterThan(0);
      expect(boids.length, `Random Seed ${randomSeed}`).toBeGreaterThan(0);
      for (const { x, y } of food) {
        expect(isClearOf(obstacles, { x, y, radius: 0 }), `Random Seed ${randomSeed}`).toBe(true);
      }
      for (const { x, y, genome } of boids) {
        expect(
          isClearOf(obstacles, { x, y, radius: genome.size }),
          `Random Seed ${randomSeed}`,
        ).toBe(true);
      }
    }
  });
});
