import { describe, expect, it } from "vitest";
import { closenessOf } from "./closeness";

type Placement = readonly [speciesId: number, x: number, y: number];
type PlacedWorld = Parameters<typeof closenessOf>[0];

function world(
  boids: readonly Placement[],
  wraparound: boolean,
  width = 1000,
  height = 1000,
): PlacedWorld {
  return {
    boids: boids.map(([speciesId, x, y]) => ({
      speciesId,
      x,
      y,
    })) as unknown as PlacedWorld["boids"],
    width,
    height,
    wraparound,
  };
}

/** Boids of 3 Species placed at random, the same every run. */
function scattered(count: number, width: number, height: number): Placement[] {
  let seed = 1;
  const random = (): number => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
  return Array.from({ length: count }, () => [
    Math.floor(random() * 3),
    random() * width,
    random() * height,
  ]);
}

/** Closeness by its definition, comparing every pair of Boids. */
function closenessByEveryPair(snapshot: PlacedWorld, range: number): Map<number, number> {
  const { boids, width, height, wraparound } = snapshot;
  const apart = (a: number, b: number, size: number): number => {
    const direct = Math.abs(a - b);
    return wraparound ? Math.min(direct, size - direct) : direct;
  };
  const closeness = new Map<number, number>();
  for (const speciesId of new Set(boids.map((boid) => boid.speciesId))) {
    const own = boids.filter((boid) => boid.speciesId === speciesId);
    const others = own.flatMap((boid) =>
      own.filter(
        (other) =>
          other !== boid &&
          Math.hypot(apart(boid.x, other.x, width), apart(boid.y, other.y, height)) <= range,
      ),
    );
    closeness.set(speciesId, others.length / own.length);
  }
  return closeness;
}

describe("closeness", () => {
  it("counts the others of a Boid's own Species within the herding range", () => {
    const snapshot = world(
      [
        [0, 0, 0],
        [0, 10, 0],
        [0, 100, 0],
        [1, 5, 0],
      ],
      false,
    );

    const closeness = closenessOf(snapshot, 25);

    expect(closeness.get(0)).toBeCloseTo((1 + 1 + 0) / 3);
    expect(closeness.get(1)).toBe(0);
  });

  it("wraps across edges in a wrapping World", () => {
    const boids: Placement[] = [
      [0, 2, 500],
      [0, 998, 500],
    ];

    expect(closenessOf(world(boids, true), 25).get(0)).toBe(1);
    expect(closenessOf(world(boids, false), 25).get(0)).toBe(0);
  });

  it.each([
    { width: 1000, height: 700, wraparound: true },
    { width: 1000, height: 700, wraparound: false },
    // Under three cells of the range across, where a wrapping lookup could count a Boid twice.
    { width: 60, height: 40, wraparound: true },
    { width: 60, height: 40, wraparound: false },
  ])(
    "matches comparing every pair in a $width × $height World, wraparound $wraparound",
    ({ width, height, wraparound }) => {
      const snapshot = world(scattered(400, width, height), wraparound, width, height);

      const closeness = closenessOf(snapshot, 25);

      expect(closeness.size).toBe(3);
      expect(closeness).toEqual(closenessByEveryPair(snapshot, 25));
    },
  );
});
