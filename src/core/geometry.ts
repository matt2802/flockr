/** The shortest offset along a wrapping axis of length `size`, which may run across the edge. */
export function nearestOffset(offset: number, size: number): number {
  if (offset > size / 2) return offset - size;
  if (offset < -size / 2) return offset + size;
  return offset;
}
