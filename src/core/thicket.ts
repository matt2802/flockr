import type { WorldBounds } from "./bounds";
import { discsOf, discsOverlap, keptBlobOf, type Blob, type Disc, type KeptBlob } from "./geometry";
import type { Sighting, Viewer } from "./sight";
import { THICKET_SIGHT_RANGE_FRACTION, TRAIT_BOUNDS } from "./tunables";

/**
 * A Thicket: dense ground of any Blob shape, as a Food Patch is, which slows the Boids inside it by
 * their Mass.
 */
export type Thicket = Blob;

/**
 * The side, in World units, of the cells Thicket is marked in. Whether a point is in Thicket is
 * asked for every Boid every tick, so it is answered from a grid of cells, each in Thicket when its
 * centre is, rather than by testing every disc. A cell is as wide as the smallest Boid, so a point
 * is misjudged only within half a cell's diagonal of Thicket's edge, less than that Boid is across;
 * a finer grid would cost memory in proportion to the World's area for no difference a Boid feels.
 */
const THICKET_CELL_SIZE = 2 * TRAIT_BOUNDS.size.min;

/**
 * The World's Thickets, and the cells they mark, for finding whether a point is in one. Changed
 * only by `paintThicket` and `eraseThickets`.
 */
export interface Thickets {
  /** Every Thicket, in the order painted: a new array whenever one is painted or erased. */
  shapes: readonly KeptBlob[];
  readonly width: number;
  readonly height: number;
  readonly columns: number;
  readonly rows: number;
  /** 1 for each cell in Thicket, row by row; made when the first Thicket is painted. */
  cells: Uint8Array | undefined;
}

/** A World of `width` × `height` with no Thicket. */
export function createThickets(width: number, height: number): Thickets {
  return {
    shapes: [],
    width,
    height,
    columns: Math.max(1, Math.ceil(width / THICKET_CELL_SIZE)),
    rows: Math.max(1, Math.ceil(height / THICKET_CELL_SIZE)),
    cells: undefined,
  };
}

/** Adds a Thicket of the shape given. */
export function paintThicket(thickets: Thickets, thicket: Thicket): void {
  const shape = keptBlobOf(thicket);
  thickets.shapes = [...thickets.shapes, shape];
  thickets.cells ??= new Uint8Array(thickets.columns * thickets.rows);
  markThicket(thickets, thickets.cells, shape);
}

/** Removes every Thicket any disc of which overlaps `brush`, whole. */
export function eraseThickets(thickets: Thickets, brush: Disc): void {
  const kept = thickets.shapes.filter(
    (shape) => !discsOf(shape).some((disc) => discsOverlap(disc, brush)),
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
  const { cells, width, height, columns, rows } = thickets;
  if (!cells || !(x >= 0 && y >= 0 && x <= width && y <= height)) return false;
  // A point on the far edge of the World belongs to the last cell.
  const column = Math.min(Math.floor(x / THICKET_CELL_SIZE), columns - 1);
  const row = Math.min(Math.floor(y / THICKET_CELL_SIZE), rows - 1);
  return cells[row * columns + column] === 1;
}

/**
 * How many rays a Boid looks along for Thicket each side of straight ahead, spread evenly out to
 * the edges of its Sight cone, and at how many distances, evenly spaced out to its Sight range, it
 * looks along each: rings of points. Enough that, at any Sight Rating and Sight shape, no point of
 * its Sight is as far from one of them as a dab of the Thicket brush reaches, so a Boid doesn't miss
 * a dab it can see (src/ui/thicketBrush.test.ts). The rays each side are four because the gap
 * between them is found by halving twice (findThicketEdgeInSight).
 */
const THICKET_SIGHT_RAYS_EACH_SIDE = 4;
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
  const { x, y, forwardX, forwardY, sightRange, sightConeMinCosine } = viewer;
  // The gap between rays is a quarter of the angle from straight ahead to the cone's edge, reached
  // from that angle's cosine by halving it twice, which needs no trigonometry, for the hot path:
  // cos(θ/2) and sin(θ/2) are √((1 + cos θ) / 2) and √((1 − cos θ) / 2) for θ up to π.
  const halfwayCos = Math.sqrt((1 + sightConeMinCosine) / 2);
  const gapCos = Math.sqrt((1 + halfwayCos) / 2);
  const gapSin = Math.sqrt((1 - halfwayCos) / 2);
  // A cone all the way round has its two edges both straight behind, so that ray is taken once.
  const lastMinusRay =
    sightConeMinCosine <= -1 ? THICKET_SIGHT_RAYS_EACH_SIDE - 1 : THICKET_SIGHT_RAYS_EACH_SIDE;
  for (let ring = 1; ring <= THICKET_SIGHT_RINGS; ring++) {
    const distance = (sightRange * ring) / THICKET_SIGHT_RINGS;
    // Rays fan out from straight ahead, turning each way in turn a ray gap at a time.
    let plusX = forwardX;
    let plusY = forwardY;
    let minusX = forwardX;
    let minusY = forwardY;
    if (seesEdgeAt(thickets, x, y, forwardX, forwardY, distance, bounds, inThicket, sighting)) {
      return true;
    }
    for (let ray = 1; ray <= THICKET_SIGHT_RAYS_EACH_SIDE; ray++) {
      const turnedPlusX = plusX * gapCos - plusY * gapSin;
      plusY = plusX * gapSin + plusY * gapCos;
      plusX = turnedPlusX;
      if (seesEdgeAt(thickets, x, y, plusX, plusY, distance, bounds, inThicket, sighting)) {
        return true;
      }
      if (ray > lastMinusRay) continue;
      const turnedMinusX = minusX * gapCos + minusY * gapSin;
      minusY = -minusX * gapSin + minusY * gapCos;
      minusX = turnedMinusX;
      if (seesEdgeAt(thickets, x, y, minusX, minusY, distance, bounds, inThicket, sighting)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Whether the point `distance` from (x, y) along the unit vector (rayX, rayY) lies across a
 * Thicket's edge from a Boid in Thicket or not as `inThicket` says, writing where it is to
 * `sighting` if so. Beyond a Wall is neither Thicket nor open ground.
 */
function seesEdgeAt(
  thickets: Thickets,
  x: number,
  y: number,
  rayX: number,
  rayY: number,
  distance: number,
  { width, height, wraparound }: WorldBounds,
  inThicket: boolean,
  sighting: Sighting,
): boolean {
  let pointX = x + rayX * distance;
  let pointY = y + rayY * distance;
  if (wraparound) {
    pointX -= Math.floor(pointX / width) * width;
    pointY -= Math.floor(pointY / height) * height;
  } else if (pointX < 0 || pointX > width || pointY < 0 || pointY > height) {
    return false;
  }
  if (isInThicket(thickets, pointX, pointY) === inThicket) return false;
  sighting.dx = rayX * distance;
  sighting.dy = rayY * distance;
  sighting.distance = distance;
  return true;
}

/**
 * How far a Boid whose Sight range is `sightRange` sees, in Thicket or out of it: all of it in open
 * ground, cut to THICKET_SIGHT_RANGE_FRACTION of it in Thicket.
 */
export function sightRangeWhere(inThicket: boolean, sightRange: number): number {
  return inThicket ? sightRange * THICKET_SIGHT_RANGE_FRACTION : sightRange;
}

/** Marks every cell whose centre lies in one of `shape`'s discs. */
function markThicket(thickets: Thickets, cells: Uint8Array, shape: KeptBlob): void {
  const { columns, rows } = thickets;
  for (const disc of discsOf(shape)) {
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
