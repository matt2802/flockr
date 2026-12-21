export const TWO_PI = Math.PI * 2;

/**
 * A disc in the World: the shape of an Obstacle, a Food Patch, and every brush that places or
 * removes things.
 */
export interface Disc {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/** Whether two discs overlap; discs that only touch don't. */
export function discsOverlap(a: Disc, b: Disc): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < a.radius + b.radius;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** An angle brought into [-π, π). */
export function wrapAngle(radians: number): number {
  return radians - TWO_PI * Math.floor((radians + Math.PI) / TWO_PI);
}
