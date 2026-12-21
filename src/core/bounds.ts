/**
 * The World's extent and whether its edges wrap around or are Walls: what every mechanic needs to
 * know to measure between two points. A World swaps in a new value when wrapping is switched.
 */
export interface WorldBounds {
  readonly width: number;
  readonly height: number;
  /** True when the edges wrap around; false when they are Walls. */
  readonly wraparound: boolean;
  /**
   * The x part of the offset `dx` from one point to another, taken the short way round when the
   * edges wrap, since the nearest copy of the other may lie across an edge.
   */
  offsetX(dx: number): number;
  /** Likewise the y part of an offset. */
  offsetY(dy: number): number;
}

export function createWorldBounds(width: number, height: number, wraparound: boolean): WorldBounds {
  return {
    width,
    height,
    wraparound,
    offsetX: wraparound ? (dx) => nearestOffset(dx, width) : unchanged,
    offsetY: wraparound ? (dy) => nearestOffset(dy, height) : unchanged,
  };
}

/** Whether (x, y) lies inside the World, edges included. */
export function isInside(bounds: WorldBounds, x: number, y: number): boolean {
  return x >= 0 && x <= bounds.width && y >= 0 && y <= bounds.height;
}

function unchanged(offset: number): number {
  return offset;
}

/** The shortest offset along a wrapping axis of length `size`, which may run across the edge. */
function nearestOffset(offset: number, size: number): number {
  if (offset > size / 2) return offset - size;
  if (offset < -size / 2) return offset + size;
  return offset;
}
