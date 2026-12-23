export type Random = () => number;

// Mulberry32: tiny, fast and good enough for a simulation. Every random draw in
// the core comes from one of these, so a World replays exactly from its seed (ADR 0002).
export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The numbers from `min` to `max`, both included, that a random choice is drawn from. */
export interface Range {
  readonly min: number;
  readonly max: number;
}

/** A number drawn evenly from `range`. */
export function between(random: Random, { min, max }: Range): number {
  return min + random() * (max - min);
}

/** A whole number drawn evenly from `range`, whose ends are whole numbers. */
export function wholeBetween(random: Random, { min, max }: Range): number {
  return min + Math.floor(random() * (max - min + 1));
}
