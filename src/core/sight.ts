import type { WorldBounds } from "./bounds";
import type { NeighbourGrid } from "./neighbourGrid";
import { PLAIN_PHYSIQUE } from "./tunables";

/**
 * Cell size for the grids that find what a Boid can see: a typical Sight range, so that most
 * lookups visit only the nine cells around a Boid.
 */
export const SIGHT_CELL_SIZE = PLAIN_PHYSIQUE.sightRange;

/**
 * Stationary things a Boid can see and steer by, such as Food or Carcasses, kept in parallel
 * typed arrays with a grid indexed this tick.
 */
export interface SightTargets {
  readonly count: number;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly grid: NeighbourGrid;
  /** The Species each one belongs to, for targets a Boid ignores when they are its own kind. */
  readonly species?: Int32Array;
}

/**
 * The Boid doing the looking: where it is, which way it faces, and its Sight. Steering fills in
 * one Viewer for each Boid in turn, so looking allocates nothing.
 */
export interface Viewer {
  x: number;
  y: number;
  /** Unit vector of its heading. */
  forwardX: number;
  forwardY: number;
  sightRange: number;
  /** The cosine of half its Sight cone's width: anything at a smaller cosine is outside the cone. */
  sightConeMinCosine: number;
  /** Its Species, whose own targets it skips where they have one. */
  species: number;
}

export function createViewer(): Viewer {
  return {
    x: 0,
    y: 0,
    forwardX: 1,
    forwardY: 0,
    sightRange: 0,
    sightConeMinCosine: 1,
    species: -1,
  };
}

/** Where a Boid sees a target: the offset to it and how far away it is. */
export interface Sighting {
  dx: number;
  dy: number;
  distance: number;
}

export function createSighting(): Sighting {
  return { dx: 0, dy: 0, distance: 0 };
}

/**
 * Finds the nearest of `targets` in `viewer`'s Sight, skipping any of its own Species, and writes
 * where it is to `sighting`. Returns false, leaving `sighting` alone, when it sees none. Called in
 * the hot path, so it writes to a sighting the caller reuses rather than allocating one.
 */
export function findNearestInSight(
  targets: SightTargets,
  viewer: Viewer,
  bounds: WorldBounds,
  sighting: Sighting,
): boolean {
  if (targets.count === 0) return false;
  const { x: targetXs, y: targetYs, grid, species } = targets;
  const { x, y, sightRange } = viewer;
  let nearestSquared = sightRange * sightRange;
  let seen = false;
  const candidates = grid.collectNear(x, y, sightRange, bounds.wraparound);
  const found = grid.found;
  for (let c = 0; c < candidates; c++) {
    const k = found[c] ?? 0;
    if (species !== undefined && species[k] === viewer.species) continue;
    const dx = bounds.offsetX((targetXs[k] ?? 0) - x);
    const dy = bounds.offsetY((targetYs[k] ?? 0) - y);
    const distanceSquared = dx * dx + dy * dy;
    if (distanceSquared > nearestSquared || distanceSquared === 0) continue;
    const distance = Math.sqrt(distanceSquared);
    if ((dx * viewer.forwardX + dy * viewer.forwardY) / distance < viewer.sightConeMinCosine) {
      continue;
    }
    nearestSquared = distanceSquared;
    sighting.dx = dx;
    sighting.dy = dy;
    sighting.distance = distance;
    seen = true;
  }
  return seen;
}

/**
 * Whether `viewer` sees the point (x, y), writing where it is to `sighting` if so. Like
 * `findNearestInSight` for a single target, such as the Player.
 */
export function seesPoint(
  viewer: Viewer,
  x: number,
  y: number,
  bounds: WorldBounds,
  sighting: Sighting,
): boolean {
  const dx = bounds.offsetX(x - viewer.x);
  const dy = bounds.offsetY(y - viewer.y);
  const distanceSquared = dx * dx + dy * dy;
  if (distanceSquared > viewer.sightRange * viewer.sightRange || distanceSquared === 0) {
    return false;
  }
  const distance = Math.sqrt(distanceSquared);
  if ((dx * viewer.forwardX + dy * viewer.forwardY) / distance < viewer.sightConeMinCosine) {
    return false;
  }
  sighting.dx = dx;
  sighting.dy = dy;
  sighting.distance = distance;
  return true;
}
