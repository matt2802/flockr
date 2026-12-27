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

/**
 * A Blob: a disc, or several overlapping discs that act as one shape. It is the shape of a Food
 * Patch and of a Thicket.
 */
export interface Blob extends Disc {
  /** Further discs joined to the one at (x, y) to make it any shape. None if left out. */
  readonly moreDiscs?: readonly Disc[];
}

/**
 * A Blob as the World keeps and reports it: its discs are copied from what it was given, and its
 * discs after the first are one array for as long as it exists, so a renderer can key what it works
 * out from the Blob's shape on that array.
 */
export interface KeptBlob extends Blob {
  readonly moreDiscs: readonly Disc[];
}

/** Every disc of a Blob, its first one first. */
export function discsOf(blob: Blob): readonly Disc[] {
  return [blob, ...(blob.moreDiscs ?? [])];
}

/** The Blob of `discs`, the first of them at its (x, y). */
export function blobOf(discs: readonly Disc[]): KeptBlob {
  const [first, ...moreDiscs] = discs;
  if (!first) throw new RangeError("A Blob needs at least one disc");
  return { x: first.x, y: first.y, radius: first.radius, moreDiscs };
}

/** A copy of `blob`'s discs, as the World keeps it. */
export function keptBlobOf(blob: Blob): KeptBlob {
  return blobOf(discsOf(blob).map(({ x, y, radius }) => ({ x, y, radius })));
}

/** Whether every disc of a Blob has a positive radius, as every Blob the World keeps needs. */
export function hasPositiveDiscs(blob: Blob): boolean {
  return discsOf(blob).every((disc) => disc.radius > 0);
}

/** Whether two discs overlap; discs that only touch don't. */
export function discsOverlap(a: Disc, b: Disc): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < a.radius + b.radius;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 0 at or below `from`, 1 at or above `to`, and a smooth S-curve between (zero slope at both ends). */
export function smoothstep(from: number, to: number, value: number): number {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

/** An angle brought into [-π, π). */
export function wrapAngle(radians: number): number {
  return radians - TWO_PI * Math.floor((radians + Math.PI) / TWO_PI);
}
