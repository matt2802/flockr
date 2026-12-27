import { smoothstep } from "./geometry";
import { TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { SIZE_BANDS } from "./tunables";

/** What an observing Boid can see of the others: their Traits, in the core's per-Boid buffer. */
export interface CueSource {
  readonly traits: Float64Array;
}

/**
 * Boid `observer`'s Attitude towards Boid `other`, which it can see: negative flees, 0 ignores,
 * positive chases. It is the observer's evolved weighted response to the other's Cues and never
 * to its Species (ADR 0001), so a Species the observer has never met draws a reaction straight
 * away. The relative size Cue is answered by the three Size bands, blended smoothly so the
 * Attitude never jumps as the other's size crosses a band edge. Called in the hot path, so it
 * reads the buffers directly and allocates nothing.
 */
export function attitudeTowardsBoid(boids: CueSource, observer: number, other: number): number {
  const { traits } = boids;
  const observerBase = observer * TRAIT_COUNT;
  const otherBase = other * TRAIT_COUNT;
  const observerSize = traits[observerBase + TRAIT_INDEX.size] ?? 0;
  const otherSize = traits[otherBase + TRAIT_INDEX.size] ?? 0;
  // Relative size ρ, from -1 (the other is tiny beside the observer) to 1 (the observer is tiny).
  const relativeSize = (otherSize - observerSize) / (otherSize + observerSize);
  const distinct = smoothstep(
    SIZE_BANDS.similarWithin,
    SIZE_BANDS.distinctFrom,
    Math.abs(relativeSize),
  );
  const larger = relativeSize > 0 ? distinct : 0;
  const smaller = relativeSize < 0 ? distinct : 0;
  return (
    (traits[observerBase + TRAIT_INDEX.smallerAttitude] ?? 0) * smaller +
    (traits[observerBase + TRAIT_INDEX.similarAttitude] ?? 0) * (1 - distinct) +
    (traits[observerBase + TRAIT_INDEX.largerAttitude] ?? 0) * larger +
    // The Diet Cue is the other's Diet itself, from 0 (herbivore) to 1 (carnivore). Appearance
    // (#16) draws it, so a Boid looks exactly as carnivorous as it is and can't bluff.
    (traits[observerBase + TRAIT_INDEX.dietAttitude] ?? 0) *
      (traits[otherBase + TRAIT_INDEX.diet] ?? 0)
  );
}

/**
 * Whether Boid `observer`'s Attitude towards some other Boid could be to chase, judged from its
 * Attitudes alone: any Size band Attitude above 0, or the Diet Cue one (which only runs upwards
 * from 0). Lets a mechanic skip the Boids, most of them in a peaceful World, that chase nothing
 * whatever they meet.
 */
export function mayChaseBoids(traits: Float64Array, observer: number): boolean {
  const base = observer * TRAIT_COUNT;
  return (
    (traits[base + TRAIT_INDEX.smallerAttitude] ?? 0) > 0 ||
    (traits[base + TRAIT_INDEX.similarAttitude] ?? 0) > 0 ||
    (traits[base + TRAIT_INDEX.largerAttitude] ?? 0) > 0 ||
    (traits[base + TRAIT_INDEX.dietAttitude] ?? 0) > 0
  );
}
