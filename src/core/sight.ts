import { foodBandAttitudeOf } from "./attitudes";
import type { WorldBounds } from "./bounds";
import type { NeighbourGrid } from "./neighbourGrid";
import { PLAIN_PHYSIQUE, SIGHT_CONE_RADIANS } from "./tunables";

/**
 * Cell size for the grids that find what a Boid can see: a typical Sight range, so that most
 * lookups visit only the nine cells around a Boid.
 */
export const SIGHT_CELL_SIZE = PLAIN_PHYSIQUE.sightRange;

/**
 * The cosine of half every Boid's Sight cone: a thing is inside the cone when the cosine of the
 * angle to it is at least this.
 */
export const SIGHT_CONE_MIN_COSINE = Math.cos(SIGHT_CONE_RADIANS / 2);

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
    if ((dx * viewer.forwardX + dy * viewer.forwardY) / distance < SIGHT_CONE_MIN_COSINE) {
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

/** Food as Sight finds it: where each is, and the Food Richness it grew with. */
export interface FoodTargets extends SightTargets {
  readonly energyWhenGrown: Float64Array;
}

/**
 * Finds the Food in `viewer`'s Sight that pulls it, by its Food bands (`smallFoodAttitude`,
 * `richFoodAttitude`) and its whole Mouthful of `mouthful`, writes where it is to `sighting`, and
 * returns the Boid's blended Attitude towards it. Of the Food it chases (blend above 0) it picks the
 * one with the highest Attitude ÷ distance, so it heads for one Food at a time, the one it is drawn
 * to most. If it chases none it sees, the nearest Food pulls it by its blend: away if it flees it,
 * not at all if it ignores it. Returns 0, leaving `sighting` alone, when it sees no Food.
 *
 * Among Food of equal Attitude this is exactly `findNearestInSight`'s choice, the same tie included
 * (the last of equally near Food found wins): equal Attitudes compare by squared distance as it
 * does, so a Boid whose Food bands are equal steers as one Food Attitude did. Called in the hot
 * path: a few sums per candidate, and nothing allocated.
 */
export function findFoodInSight(
  food: FoodTargets,
  viewer: Viewer,
  bounds: WorldBounds,
  smallFoodAttitude: number,
  richFoodAttitude: number,
  mouthful: number,
  sighting: Sighting,
): number {
  if (food.count === 0) return 0;
  const { x: foodXs, y: foodYs, grid, energyWhenGrown } = food;
  const { x, y, sightRange } = viewer;
  const sightRangeSquared = sightRange * sightRange;
  // The nearest Food seen, whatever its Attitude, for when the Boid chases none it sees.
  let nearestSquared = sightRangeSquared;
  let nearestDx = 0;
  let nearestDy = 0;
  let nearestDistance = 0;
  let nearestAttitude = 0;
  let seen = false;
  // The chased Food it is drawn to most.
  let chosenAttitude = 0;
  let chosenSquared = 0;
  let chosenDistance = 0;
  let chosenDx = 0;
  let chosenDy = 0;
  const candidates = grid.collectNear(x, y, sightRange, bounds.wraparound);
  const found = grid.found;
  for (let c = 0; c < candidates; c++) {
    const k = found[c] ?? 0;
    const dx = bounds.offsetX((foodXs[k] ?? 0) - x);
    const dy = bounds.offsetY((foodYs[k] ?? 0) - y);
    const distanceSquared = dx * dx + dy * dy;
    if (distanceSquared > sightRangeSquared || distanceSquared === 0) continue;
    const distance = Math.sqrt(distanceSquared);
    if ((dx * viewer.forwardX + dy * viewer.forwardY) / distance < SIGHT_CONE_MIN_COSINE) {
      continue;
    }
    const attitude = foodBandAttitudeOf(
      smallFoodAttitude,
      richFoodAttitude,
      energyWhenGrown[k] ?? 0,
      mouthful,
    );
    if (distanceSquared <= nearestSquared) {
      nearestSquared = distanceSquared;
      nearestDx = dx;
      nearestDy = dy;
      nearestDistance = distance;
      nearestAttitude = attitude;
      seen = true;
    }
    if (!(attitude > 0)) continue;
    // Attitude ÷ distance at least the chosen one's, multiplied out; equal Attitudes compare by
    // squared distance, exactly as the nearest Food is found.
    const drawn =
      attitude === chosenAttitude
        ? distanceSquared <= chosenSquared
        : attitude * chosenDistance >= chosenAttitude * distance;
    if (chosenAttitude > 0 && !drawn) continue;
    chosenAttitude = attitude;
    chosenSquared = distanceSquared;
    chosenDistance = distance;
    chosenDx = dx;
    chosenDy = dy;
  }
  if (chosenAttitude > 0) {
    sighting.dx = chosenDx;
    sighting.dy = chosenDy;
    sighting.distance = chosenDistance;
    return chosenAttitude;
  }
  if (!seen) return 0;
  sighting.dx = nearestDx;
  sighting.dy = nearestDy;
  sighting.distance = nearestDistance;
  return nearestAttitude;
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
  if ((dx * viewer.forwardX + dy * viewer.forwardY) / distance < SIGHT_CONE_MIN_COSINE) {
    return false;
  }
  sighting.dx = dx;
  sighting.dy = dy;
  sighting.distance = distance;
  return true;
}
