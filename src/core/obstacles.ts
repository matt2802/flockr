import { keepBoids, type BoidBuffers } from "./boids";
import { isInside, type WorldBounds } from "./bounds";
import { discsOverlap, TWO_PI, type Disc } from "./geometry";

/**
 * A solid disc that Boids steer around and never enter. Drawing overlapping discs builds larger
 * shapes. Obstacles don't wrap: with wraparound on, the part of one beyond an edge is simply gone.
 */
export type Obstacle = Disc;

// How far outside an Obstacle's edge a Boid is put when pushed out, so rounding can't leave it a
// hair inside.
export const OBSTACLE_EDGE_GAP = 0.01;
// Points tried around each Obstacle's edge when the nearest edge point lies inside another.
const EDGE_SAMPLES = 32;

/** The first Obstacle with (x, y) strictly inside it, if any. */
export function obstacleContaining(
  obstacles: readonly Obstacle[],
  x: number,
  y: number,
): Obstacle | undefined {
  for (let k = 0; k < obstacles.length; k++) {
    const obstacle = obstacles[k];
    if (!obstacle) continue;
    const dx = x - obstacle.x;
    const dy = y - obstacle.y;
    if (dx * dx + dy * dy < obstacle.radius * obstacle.radius) return obstacle;
  }
  return undefined;
}

/** Whether (x, y) lies inside the World and outside every Obstacle. */
export function isFree(
  obstacles: readonly Obstacle[],
  bounds: WorldBounds,
  x: number,
  y: number,
): boolean {
  return isInside(bounds, x, y) && obstacleContaining(obstacles, x, y) === undefined;
}

/**
 * The point nearest (x, y), itself if it qualifies, that lies inside the World and at least
 * `clearance` outside every Obstacle; undefined if there is none. Outside the hot path, so it
 * searches simply: just past the edge of each Obstacle, straight out from (x, y) and at evenly
 * spaced points around it.
 */
export function nearestFreePoint(
  obstacles: readonly Obstacle[],
  bounds: WorldBounds,
  x: number,
  y: number,
  clearance = 0,
): { x: number; y: number } | undefined {
  const isClear = (pointX: number, pointY: number) =>
    isInside(bounds, pointX, pointY) && !nearAnyObstacle(obstacles, pointX, pointY, clearance);
  if (isClear(x, y)) return { x, y };
  let nearest: { x: number; y: number } | undefined;
  let nearestDistance = Infinity;
  const consider = (candidateX: number, candidateY: number) => {
    const distance = Math.hypot(candidateX - x, candidateY - y);
    if (distance < nearestDistance && isClear(candidateX, candidateY)) {
      nearest = { x: candidateX, y: candidateY };
      nearestDistance = distance;
    }
  };
  for (const obstacle of obstacles) {
    const reach = obstacle.radius + clearance + OBSTACLE_EDGE_GAP;
    const dx = x - obstacle.x;
    const dy = y - obstacle.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 0) {
      consider(obstacle.x + (dx / distance) * reach, obstacle.y + (dy / distance) * reach);
    }
    for (let s = 0; s < EDGE_SAMPLES; s++) {
      const angle = (s / EDGE_SAMPLES) * TWO_PI;
      consider(obstacle.x + Math.cos(angle) * reach, obstacle.y + Math.sin(angle) * reach);
    }
  }
  return nearest;
}

/** Whether (x, y) lies less than `clearance` outside some Obstacle, or inside one. */
function nearAnyObstacle(
  obstacles: readonly Obstacle[],
  x: number,
  y: number,
  clearance: number,
): boolean {
  return obstacles.some((obstacle) => {
    const reach = obstacle.radius + clearance;
    const dx = x - obstacle.x;
    const dy = y - obstacle.y;
    return dx * dx + dy * dy < reach * reach;
  });
}

/** Removes every Obstacle that overlaps `brush`, keeping the rest in order. */
export function removeObstacles(obstacles: Obstacle[], brush: Disc): void {
  let kept = 0;
  for (const obstacle of obstacles) {
    if (discsOverlap(obstacle, brush)) continue;
    obstacles[kept++] = obstacle;
  }
  obstacles.length = kept;
}

/**
 * Moves each Boid inside an Obstacle to the nearest point outside them all, removing any Boid
 * that has nowhere to go because Obstacles fill the World, and telling `removed` of its Species.
 */
export function moveBoidsOutOfObstacles(
  boids: BoidBuffers,
  obstacles: readonly Obstacle[],
  bounds: WorldBounds,
  removed: (speciesId: number) => void,
): void {
  keepBoids(boids, (i) => {
    const point = nearestFreePoint(obstacles, bounds, boids.x[i] ?? 0, boids.y[i] ?? 0);
    if (!point) {
      removed(boids.species[i] ?? 0);
      return false;
    }
    boids.x[i] = point.x;
    boids.y[i] = point.y;
    return true;
  });
}
