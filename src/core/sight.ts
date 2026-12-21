import { nearestOffset } from "./geometry";
import type { NeighbourGrid } from "./neighbourGrid";

/**
 * Stationary things a Boid can see and steer by, such as Food or Carcasses, kept in parallel
 * typed arrays with a grid indexed this tick.
 */
export interface SightTargets {
  readonly count: number;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly grid: NeighbourGrid;
  readonly width: number;
  readonly height: number;
  /** The Species each one belongs to, for targets a Boid ignores when they are its own kind. */
  readonly species?: Int32Array;
}

/** Where a Boid sees the nearest target: the offset to it and how far away it is. */
export interface Sighting {
  dx: number;
  dy: number;
  distance: number;
}

/**
 * Finds the nearest of `targets` in the Sight of a Boid at (x, y) facing (forwardX, forwardY),
 * skipping any of Species `ownSpecies`, and writes where it is to `sighting`. Returns false,
 * leaving `sighting` alone, when it sees none. Called in the hot path, so it writes to a sighting
 * the caller reuses rather than allocating one.
 */
export function findNearestInSight(
  targets: SightTargets,
  x: number,
  y: number,
  forwardX: number,
  forwardY: number,
  sightRange: number,
  sightConeMinCosine: number,
  wraparound: boolean,
  sighting: Sighting,
  ownSpecies = -1,
): boolean {
  if (targets.count === 0) return false;
  const { x: targetXs, y: targetYs, grid, width, height, species } = targets;
  let nearestSquared = sightRange * sightRange;
  let seen = false;
  const candidates = grid.collectNear(x, y, sightRange, wraparound);
  const found = grid.found;
  for (let c = 0; c < candidates; c++) {
    const k = found[c] ?? 0;
    if (species !== undefined && species[k] === ownSpecies) continue;
    let dx = (targetXs[k] ?? 0) - x;
    let dy = (targetYs[k] ?? 0) - y;
    if (wraparound) {
      dx = nearestOffset(dx, width);
      dy = nearestOffset(dy, height);
    }
    const distanceSquared = dx * dx + dy * dy;
    if (distanceSquared > nearestSquared || distanceSquared === 0) continue;
    const distance = Math.sqrt(distanceSquared);
    if ((dx * forwardX + dy * forwardY) / distance < sightConeMinCosine) continue;
    nearestSquared = distanceSquared;
    sighting.dx = dx;
    sighting.dy = dy;
    sighting.distance = distance;
    seen = true;
  }
  return seen;
}
