import type { Disc } from "../core";

/** One connected piece of a Food Patch: its outline and any holes in it, as flat [x0, y0, x1, y1, …]. */
export interface FoodPatchShape {
  readonly outline: readonly number[];
  readonly holes: readonly (readonly number[])[];
}

// How far the joins between discs are rounded out, as a share of the Patch's smallest radius. The
// rounding reaches only a quarter of this past the discs, and only where two discs meet.
const JOIN_ROUNDING_SHARE = 0.6;
// The outline is traced on a grid of this many cells across its smallest disc, so curves stay
// smooth on screen…
const CELLS_ACROSS_SMALLEST_RADIUS = 8;
// …but never more than this many across the whole Patch, so a sprawling one stays quick to trace.
const MAX_CELLS_ACROSS = 240;

/**
 * The outline of a Food Patch of overlapping discs, as one smooth organic shape per connected piece.
 * Where discs meet, the join is rounded out rather than pinched to a sharp notch. Traced by marching
 * squares over a smoothed union of the discs' distance fields, so it is worth working out once per
 * Patch and keeping, not every time it is drawn.
 */
export function foodPatchOutline(discs: readonly Disc[]): FoodPatchShape[] {
  if (discs.length === 0) return [];
  const smallestRadius = Math.min(...discs.map((disc) => disc.radius));
  const rounding = JOIN_ROUNDING_SHARE * smallestRadius;
  // Room past the discs for the rounding, and a cell more, so the grid's edge is always outside.
  const margin = rounding / 4 + smallestRadius / CELLS_ACROSS_SMALLEST_RADIUS;
  const left = Math.min(...discs.map((disc) => disc.x - disc.radius)) - margin;
  const top = Math.min(...discs.map((disc) => disc.y - disc.radius)) - margin;
  const right = Math.max(...discs.map((disc) => disc.x + disc.radius)) + margin;
  const bottom = Math.max(...discs.map((disc) => disc.y + disc.radius)) + margin;
  const cellSize = Math.max(
    smallestRadius / CELLS_ACROSS_SMALLEST_RADIUS,
    Math.max(right - left, bottom - top) / MAX_CELLS_ACROSS,
  );
  const columns = Math.ceil((right - left) / cellSize);
  const rows = Math.ceil((bottom - top) / cellSize);

  // How far each grid corner lies outside the Patch: negative inside it.
  const field = new Float64Array((columns + 1) * (rows + 1));
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      field[row * (columns + 1) + column] = smoothDistance(
        discs,
        left + column * cellSize,
        top + row * cellSize,
        rounding,
      );
    }
  }
  const valueAt = (column: number, row: number): number => field[row * (columns + 1) + column] ?? 0;

  // Grid edges are numbered: the horizontal ones first, row by row, then the vertical ones. Each
  // edge the outline crosses is where it enters one cell, and `next` names the edge where it leaves
  // that cell, so following `next` walks the outline.
  const horizontalEdges = columns * (rows + 1);
  const horizontalEdge = (column: number, row: number): number => row * columns + column;
  const verticalEdge = (column: number, row: number): number =>
    horizontalEdges + row * (columns + 1) + column;
  const next = new Int32Array(horizontalEdges + (columns + 1) * rows).fill(-1);

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      // The cell's corners and edges in order around it; edge k runs from corner k to corner k + 1.
      const corners = [
        valueAt(column, row),
        valueAt(column + 1, row),
        valueAt(column + 1, row + 1),
        valueAt(column, row + 1),
      ];
      const edges = [
        horizontalEdge(column, row),
        verticalEdge(column + 1, row),
        horizontalEdge(column, row + 1),
        verticalEdge(column, row),
      ];
      // Edges where going round the cell steps into the Patch, and where it steps out.
      const entering: number[] = [];
      const leaving: number[] = [];
      for (let k = 0; k < 4; k++) {
        const here = (corners[k] ?? 0) < 0;
        const there = (corners[(k + 1) % 4] ?? 0) < 0;
        if (here === there) continue;
        (there ? entering : leaving).push(k);
      }
      if (entering.length === 0) continue;
      // Two entries means opposite corners are inside: the cell's centre decides whether they join.
      const centreInside =
        smoothDistance(
          discs,
          left + (column + 0.5) * cellSize,
          top + (row + 0.5) * cellSize,
          rounding,
        ) < 0;
      for (const k of entering) {
        // Leave by the next edge round the cell to cut off one inside corner, or by the previous
        // edge to join the inside corners across the centre.
        const exit =
          leaving.length === 1 ? (leaving[0] ?? 0) : centreInside ? (k + 3) % 4 : (k + 1) % 4;
        next[edges[k] ?? 0] = edges[exit] ?? 0;
      }
    }
  }

  /** Where the outline crosses grid edge `edge`, found by interpolating the field along it. */
  function crossing(edge: number): [number, number] {
    let column: number;
    let row: number;
    let toColumn: number;
    let toRow: number;
    if (edge < horizontalEdges) {
      column = edge % columns;
      row = Math.floor(edge / columns);
      [toColumn, toRow] = [column + 1, row];
    } else {
      column = (edge - horizontalEdges) % (columns + 1);
      row = Math.floor((edge - horizontalEdges) / (columns + 1));
      [toColumn, toRow] = [column, row + 1];
    }
    const from = valueAt(column, row);
    const share = from / (from - valueAt(toColumn, toRow));
    return [
      left + (column + share * (toColumn - column)) * cellSize,
      top + (row + share * (toRow - row)) * cellSize,
    ];
  }

  const loops: number[][] = [];
  for (let start = 0; start < next.length; start++) {
    if (next[start] === -1) continue;
    const loop: number[] = [];
    let edge = start;
    while (edge !== -1) {
      loop.push(...crossing(edge));
      const following = next[edge] ?? -1;
      next[edge] = -1;
      edge = following;
    }
    loops.push(loop);
  }

  // Each loop keeps the Patch on the same side of it, so it winds one way round a piece of the
  // Patch and the other way round a hole: with y down the screen, pieces come out negative.
  const outlines = loops.filter((loop) => signedArea(loop) < 0);
  const holes = loops.filter((loop) => signedArea(loop) >= 0);
  return outlines.map((outline) => ({
    outline,
    holes: holes.filter((hole) => contains(outline, hole[0] ?? 0, hole[1] ?? 0)),
  }));
}

/**
 * How far (x, y) lies outside the nearest disc, but with the discs blended where they meet: a
 * polynomial smooth minimum, which matches the plain minimum wherever one disc is clearly nearest.
 */
function smoothDistance(discs: readonly Disc[], x: number, y: number, rounding: number): number {
  let distance = Infinity;
  for (const disc of discs) {
    const fromDisc = Math.hypot(x - disc.x, y - disc.y) - disc.radius;
    const blend = Math.max(rounding - Math.abs(distance - fromDisc), 0) / rounding;
    distance = Math.min(distance, fromDisc) - (blend * blend * rounding) / 4;
  }
  return distance;
}

/** Twice the area a loop winds round, positive one way and negative the other (shoelace). */
function signedArea(loop: readonly number[]): number {
  let twiceArea = 0;
  for (let i = 0; i < loop.length; i += 2) {
    const j = (i + 2) % loop.length;
    twiceArea += (loop[i] ?? 0) * (loop[j + 1] ?? 0) - (loop[j] ?? 0) * (loop[i + 1] ?? 0);
  }
  return twiceArea;
}

/** Whether (x, y) lies inside a loop, by counting the loop's edges a ray from it crosses. */
function contains(loop: readonly number[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0; i < loop.length; i += 2) {
    const j = (i + 2) % loop.length;
    const [xi, yi, xj, yj] = [loop[i] ?? 0, loop[i + 1] ?? 0, loop[j] ?? 0, loop[j + 1] ?? 0];
    if (yi > y !== yj > y && x < xi + ((y - yi) * (xj - xi)) / (yj - yi)) inside = !inside;
  }
  return inside;
}
