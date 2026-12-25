// How much is left of something on screen that wears away as it is used up, such as a Carcass or
// Fertile Ground, for dimming it as it does.

/**
 * How much is left of something that wears away, `left` of `whole`, for dimming it as it does, but
 * never below `min`, so that even nearly gone it stays visible.
 */
export function freshnessOf(left: number, whole: number, min: number): number {
  return Math.max(min, whole > 0 ? left / whole : 0);
}
