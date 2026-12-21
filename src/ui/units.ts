/** Ticks the World runs per second at normal speed; the UI converts tick counts with it. */
export const TICKS_PER_SECOND = 60;

const DEGREES_PER_RADIAN = 180 / Math.PI;

export function radiansToDegrees(radians: number): number {
  return radians * DEGREES_PER_RADIAN;
}
