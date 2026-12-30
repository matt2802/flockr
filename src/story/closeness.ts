import type { WorldSnapshot } from "../core";

/**
 * Per Species id, the average number of other Boids of its own Species within `range` of each of its
 * Boids, wrapping across edges when the World wraps. Species with no Boids are absent.
 *
 * Boids are filed into a uniform grid of cells at least `range` wide, so that each is compared only
 * with those in its own cell and the ones around it.
 */
export function closenessOf(
  snapshot: Pick<WorldSnapshot, "boids" | "width" | "height" | "wraparound">,
  range: number,
): Map<number, number> {
  const { boids, width, height, wraparound } = snapshot;
  const columns = Math.max(1, Math.floor(width / range));
  const rows = Math.max(1, Math.floor(height / range));
  const columnOf = (x: number): number => cellAlong(x, width, columns);
  const rowOf = (y: number): number => cellAlong(y, height, rows);

  const cells = Array.from({ length: columns * rows }, (): (typeof boids)[number][] => []);
  for (const boid of boids) cells[rowOf(boid.y) * columns + columnOf(boid.x)]?.push(boid);
  const columnsNear = Array.from({ length: columns }, (_, c) => cellsNear(c, columns, wraparound));
  const rowsNear = Array.from({ length: rows }, (_, r) => cellsNear(r, rows, wraparound));

  const othersNear = (boid: (typeof boids)[number]): number => {
    let count = 0;
    for (const row of rowsNear[rowOf(boid.y)] ?? []) {
      for (const column of columnsNear[columnOf(boid.x)] ?? []) {
        for (const other of cells[row * columns + column] ?? []) {
          if (other === boid || other.speciesId !== boid.speciesId) continue;
          const dx = offsetAlong(other.x - boid.x, width, wraparound);
          const dy = offsetAlong(other.y - boid.y, height, wraparound);
          if (dx * dx + dy * dy <= range * range) count++;
        }
      }
    }
    return count;
  };

  const sums = new Map<number, { boids: number; others: number }>();
  for (const boid of boids) {
    const sum = sums.get(boid.speciesId) ?? { boids: 0, others: 0 };
    sum.boids++;
    sum.others += othersNear(boid);
    sums.set(boid.speciesId, sum);
  }
  return new Map([...sums].map(([speciesId, sum]) => [speciesId, sum.others / sum.boids]));
}

/** Which of `count` equal cells along an axis of length `size` holds `position`; a Boid on the far edge is in the last. */
function cellAlong(position: number, size: number, count: number): number {
  return Math.min(count - 1, Math.max(0, Math.floor((position / size) * count)));
}

/** A cell and those beside it along one axis, each once, even where wrapping reaches one from both sides. */
function cellsNear(cell: number, count: number, wraparound: boolean): number[] {
  const near = [cell - 1, cell, cell + 1];
  return wraparound
    ? [...new Set(near.map((c) => (c + count) % count))]
    : near.filter((c) => c >= 0 && c < count);
}

/** An offset along an axis of length `size`, taken the short way round when the World wraps. */
function offsetAlong(offset: number, size: number, wraparound: boolean): number {
  return wraparound ? offset - size * Math.round(offset / size) : offset;
}
