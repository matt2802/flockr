import type { WorldBounds } from "./bounds";
import { discsOverlap, type Disc } from "./geometry";
import type { Sighting, Viewer } from "./sight";
import { THICKET_SIGHT_RANGE_FRACTION } from "./tunables";

/**
 * A Thicket: dense ground of the same blob shapes as a Food Patch, a disc or several overlapping
 * discs that act as one, which slows the Boids inside it by their Mass.
 */
export interface Thicket extends Disc {
  /** Further discs joined to the one at (x, y) to make it any shape. None if left out. */
  readonly moreDiscs?: readonly Disc[];
}

/** A Thicket as the World keeps and reports it. */
export interface ThicketShape extends Thicket {
  /** Its discs after the first: one array for as long as it exists. */
  readonly moreDiscs: readonly Disc[];
}

/**
 * The side, in World units, of the cells Thicket is marked in. Whether a point is in Thicket is
 * asked for every Boid every tick, so it is answered from a grid of cells, each in Thicket when its
 * centre is, rather than by testing every disc: fine enough that its edge is off by less than the
 * smallest Boid.
 */
const THICKET_CELL_SIZE = 2;

/**
 * The World's Thickets, and the cells they mark, for finding whether a point is in one. Changed
 * only by `paintThicket` and `eraseThickets`.
 */
export interface Thickets {
  /** Every Thicket, in the order painted: a new array whenever one is painted or erased. */
  shapes: readonly ThicketShape[];
  readonly columns: number;
  readonly rows: number;
  /** 1 for each cell in Thicket, row by row; made when the first Thicket is painted. */
  cells: Uint8Array | undefined;
}

/** A World of `width` × `height` with no Thicket. */
export function createThickets(width: number, height: number): Thickets {
  return {
    shapes: [],
    columns: Math.max(1, Math.ceil(width / THICKET_CELL_SIZE)),
    rows: Math.max(1, Math.ceil(height / THICKET_CELL_SIZE)),
    cells: undefined,
  };
}

/** Every disc of a Thicket, its first one first. */
export function discsOfThicket(thicket: Thicket): readonly Disc[] {
  return [thicket, ...(thicket.moreDiscs ?? [])];
}

/** Whether every disc of a Thicket has a positive radius, as a Thicket the World keeps needs. */
export function hasPositiveThicketDiscs(thicket: Thicket): boolean {
  return discsOfThicket(thicket).every((disc) => disc.radius > 0);
}

/** Adds a Thicket of the shape given. */
export function paintThicket(thickets: Thickets, thicket: Thicket): void {
  const shape: ThicketShape = {
    x: thicket.x,
    y: thicket.y,
    radius: thicket.radius,
    moreDiscs: (thicket.moreDiscs ?? []).map(({ x, y, radius }) => ({ x, y, radius })),
  };
  thickets.shapes = [...thickets.shapes, shape];
  thickets.cells ??= new Uint8Array(thickets.columns * thickets.rows);
  markThicket(thickets, thickets.cells, shape);
}

/** Removes every Thicket any disc of which overlaps `brush`, whole. */
export function eraseThickets(thickets: Thickets, brush: Disc): void {
  const kept = thickets.shapes.filter(
    (shape) => !discsOfThicket(shape).some((disc) => discsOverlap(disc, brush)),
  );
  if (kept.length === thickets.shapes.length) return;
  thickets.shapes = kept;
  const { cells } = thickets;
  if (!cells) return;
  // Thickets may overlap, so the cells are marked afresh from those left.
  cells.fill(0);
  for (const shape of kept) markThicket(thickets, cells, shape);
}

/**
 * Whether (x, y) is in Thicket, to within a cell. Nothing outside the World is. Allocates nothing,
 * so the hot path may ask it of every Boid.
 */
export function isInThicket(thickets: Thickets, x: number, y: number): boolean {
  const { cells, columns, rows } = thickets;
  if (!cells || !(x >= 0 && y >= 0)) return false;
  const column = Math.floor(x / THICKET_CELL_SIZE);
  const row = Math.floor(y / THICKET_CELL_SIZE);
  // A point on the far edge of the World belongs to the last cell.
  if (column > columns || row > rows) return false;
  return cells[Math.min(row, rows - 1) * columns + Math.min(column, columns - 1)] === 1;
}

/**
 * How many rays, spread evenly across a Boid's Sight cone, it looks along for Thicket, and at how
 * many distances, evenly spaced out to its Sight range, it looks along each: rings of points.
 * Enough that the points sit closer together than a dab of the Thicket brush is across, at any
 * Sight the Sight area allows, so a Boid doesn't miss a dab it can see.
 */
const THICKET_SIGHT_RAYS = 9;
const THICKET_SIGHT_RINGS = 4;

/**
 * Finds the nearest point in `viewer`'s Sight that lies across a Thicket's edge from it: in Thicket
 * when `inThicket` is false, open ground when it is true. Writes where it is to `sighting`, and
 * returns false, leaving `sighting` alone, when it sees none. Thicket fills cells of all shapes, so
 * rather than measure to every disc, a Boid looks at a fixed fan of points over its Sight, nearest
 * first and, at each distance, the most nearly ahead first. Allocates nothing, for the hot path.
 */
export function findThicketEdgeInSight(
  thickets: Thickets,
  viewer: Viewer,
  bounds: WorldBounds,
  inThicket: boolean,
  sighting: Sighting,
): boolean {
  if (!thickets.cells) return false;
  const { x, y, forwardX, forwardY, sightRange } = viewer;
  const { width, height, wraparound } = bounds;
  const halfConeRadians = Math.acos(viewer.sightConeMinCosine);
  const rayGapRadians = (2 * halfConeRadians) / (THICKET_SIGHT_RAYS - 1);
  const gapCos = Math.cos(rayGapRadians);
  const gapSin = Math.sin(rayGapRadians);
  for (let ring = 1; ring <= THICKET_SIGHT_RINGS; ring++) {
    const distance = (sightRange * ring) / THICKET_SIGHT_RINGS;
    // Rays fan out from straight ahead, turning each way in turn a ray gap at a time.
    let onePlusX = forwardX;
    let onePlusY = forwardY;
    let oneMinusX = forwardX;
    let oneMinusY = forwardY;
    for (let ray = 0; ray < THICKET_SIGHT_RAYS; ray++) {
      let rayX: number;
      let rayY: number;
      if (ray === 0) {
        rayX = forwardX;
        rayY = forwardY;
      } else if (ray % 2 === 1) {
        const turnedX = onePlusX * gapCos - onePlusY * gapSin;
        onePlusY = onePlusX * gapSin + onePlusY * gapCos;
        onePlusX = turnedX;
        rayX = onePlusX;
        rayY = onePlusY;
      } else {
        const turnedX = oneMinusX * gapCos + oneMinusY * gapSin;
        oneMinusY = -oneMinusX * gapSin + oneMinusY * gapCos;
        oneMinusX = turnedX;
        rayX = oneMinusX;
        rayY = oneMinusY;
      }
      let pointX = x + rayX * distance;
      let pointY = y + rayY * distance;
      if (wraparound) {
        pointX -= Math.floor(pointX / width) * width;
        pointY -= Math.floor(pointY / height) * height;
      } else if (pointX < 0 || pointX > width || pointY < 0 || pointY > height) {
        // Beyond a Wall is neither Thicket nor open ground.
        continue;
      }
      if (isInThicket(thickets, pointX, pointY) === inThicket) continue;
      sighting.dx = rayX * distance;
      sighting.dy = rayY * distance;
      sighting.distance = distance;
      return true;
    }
  }
  return false;
}

/**
 * How far a Boid whose Sight range is `sightRange` sees from (x, y): all of it in open ground, cut
 * to THICKET_SIGHT_RANGE_FRACTION of it in Thicket. Allocates nothing.
 */
export function sightRangeAt(thickets: Thickets, x: number, y: number, sightRange: number): number {
  return sightRangeWhere(isInThicket(thickets, x, y), sightRange);
}

/** How far a Boid whose Sight range is `sightRange` sees, in Thicket or out of it. */
export function sightRangeWhere(inThicket: boolean, sightRange: number): number {
  return inThicket ? sightRange * THICKET_SIGHT_RANGE_FRACTION : sightRange;
}

/** Marks every cell whose centre lies in one of `shape`'s discs. */
function markThicket(thickets: Thickets, cells: Uint8Array, shape: ThicketShape): void {
  const { columns, rows } = thickets;
  for (const disc of discsOfThicket(shape)) {
    const firstRow = Math.max(0, Math.floor((disc.y - disc.radius) / THICKET_CELL_SIZE));
    const lastRow = Math.min(rows - 1, Math.floor((disc.y + disc.radius) / THICKET_CELL_SIZE));
    const firstColumn = Math.max(0, Math.floor((disc.x - disc.radius) / THICKET_CELL_SIZE));
    const lastColumn = Math.min(
      columns - 1,
      Math.floor((disc.x + disc.radius) / THICKET_CELL_SIZE),
    );
    const radiusSquared = disc.radius * disc.radius;
    for (let row = firstRow; row <= lastRow; row++) {
      const dy = (row + 0.5) * THICKET_CELL_SIZE - disc.y;
      for (let column = firstColumn; column <= lastColumn; column++) {
        const dx = (column + 0.5) * THICKET_CELL_SIZE - disc.x;
        if (dx * dx + dy * dy < radiusSquared) cells[row * columns + column] = 1;
      }
    }
  }
}
