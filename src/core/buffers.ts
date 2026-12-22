// The core keeps Boids, Food, Carcasses and Bites in parallel typed arrays, reused across ticks to
// keep the hot path allocation-free. These grow one when it fills, keeping what it holds.

export function growFloat64(buffer: Float64Array, capacity: number): Float64Array {
  const grown = new Float64Array(capacity);
  grown.set(buffer);
  return grown;
}

export function growInt32(buffer: Int32Array, capacity: number): Int32Array {
  const grown = new Int32Array(capacity);
  grown.set(buffer);
  return grown;
}

export function growUint8(buffer: Uint8Array, capacity: number): Uint8Array {
  const grown = new Uint8Array(capacity);
  grown.set(buffer);
  return grown;
}
