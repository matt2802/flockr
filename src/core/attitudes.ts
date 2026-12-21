import { TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { GROUP_CUE_HALF_SIZE } from "./tunables";

// Where each Trait the Attitudes read sits within a Boid's stretch of the Trait buffer.
const SIZE = TRAIT_INDEX.size;
const DIET = TRAIT_INDEX.diet;
const SIZE_ATTITUDE = TRAIT_INDEX.sizeAttitude;
const APPROACH_ATTITUDE = TRAIT_INDEX.approachAttitude;
const DIET_ATTITUDE = TRAIT_INDEX.dietAttitude;
const GROUP_ATTITUDE = TRAIT_INDEX.groupAttitude;

/** What an observing Boid can see of the others: their Traits, in the core's per-Boid buffer. */
export interface CueSource {
  readonly traits: Float64Array;
  /** Unit vector of each Boid's heading at the start of the tick. */
  readonly forwardX: Float64Array;
  readonly forwardY: Float64Array;
  /** How many Boids each Boid's group holds, itself included, as counted last tick. */
  readonly groupSize: Float64Array;
}

/**
 * Boid `observer`'s Attitude towards Boid `other`, which it can see (dx, dy and distance from the
 * observer to the other, the nearest copy across a wrapping edge): negative flees, 0 ignores,
 * positive chases. It is the observer's evolved weighted response to the other's Cues and never
 * to its Species (ADR 0001), so a Species the observer has never met draws a reaction straight
 * away. Called in the hot path, so it reads the buffers directly and allocates nothing.
 */
export function attitudeTowardsBoid(
  boids: CueSource,
  observer: number,
  other: number,
  dx: number,
  dy: number,
  distance: number,
): number {
  const { traits } = boids;
  const observerBase = observer * TRAIT_COUNT;
  const otherBase = other * TRAIT_COUNT;
  const observerSize = traits[observerBase + SIZE] ?? 0;
  const otherSize = traits[otherBase + SIZE] ?? 0;
  // Relative size, from -1 (the other is tiny beside the observer) to 1 (the observer is tiny).
  const relativeSize = (otherSize - observerSize) / (otherSize + observerSize);
  // Approach, from -1 (heading straight away from the observer) to 1 (straight at it).
  const approach =
    -((boids.forwardX[other] ?? 0) * dx + (boids.forwardY[other] ?? 0) * dy) / distance;
  // Group size, from 0 (alone) towards 1 (a crowd), reading 0.5 at GROUP_CUE_HALF_SIZE others.
  const others = (boids.groupSize[other] ?? 1) - 1;
  const group = others / (others + GROUP_CUE_HALF_SIZE);
  return (
    (traits[observerBase + SIZE_ATTITUDE] ?? 0) * relativeSize +
    (traits[observerBase + APPROACH_ATTITUDE] ?? 0) * approach +
    // The Diet signal is the other's Diet itself, from 0 (herbivore) to 1 (carnivore). Appearance
    // (#16) draws it, so a Boid looks exactly as carnivorous as it is and can't bluff.
    (traits[observerBase + DIET_ATTITUDE] ?? 0) * (traits[otherBase + DIET] ?? 0) +
    (traits[observerBase + GROUP_ATTITUDE] ?? 0) * group
  );
}

/**
 * Whether Boid `observer`'s Attitude towards some other Boid could be to chase, judged from its
 * Attitudes alone against the range each Cue can take: relative size and approach run both ways,
 * the Diet signal and group size only upwards from 0. Lets a mechanic skip the Boids, most of them
 * in a peaceful World, that chase nothing whatever they meet.
 */
export function mayChaseBoids(traits: Float64Array, observer: number): boolean {
  const base = observer * TRAIT_COUNT;
  return (
    (traits[base + SIZE_ATTITUDE] ?? 0) !== 0 ||
    (traits[base + APPROACH_ATTITUDE] ?? 0) !== 0 ||
    (traits[base + DIET_ATTITUDE] ?? 0) > 0 ||
    (traits[base + GROUP_ATTITUDE] ?? 0) > 0
  );
}
