import { smoothstep } from "./geometry";
import { TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { FOOD_BANDS, SIZE_BANDS } from "./tunables";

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
  const relativeSize = relativeSizeOf(traits, observerBase, otherBase);
  const distinct = distinctnessOf(relativeSize);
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
 * How far Boid `other` falls in `observer`'s similar and larger Size bands, 0 to 1: the blend weights
 * attitudeTowardsBoid gives those two bands. Confidence scales an Attitude by it, so it acts on a
 * Boid's Attitude towards Boids about its size or larger and leaves the smaller ones alone. Called
 * in the hot path, so it reads the buffers directly and allocates nothing.
 */
export function similarOrLargerShareOf(
  traits: Float64Array,
  observer: number,
  other: number,
): number {
  const relativeSize = relativeSizeOf(traits, observer * TRAIT_COUNT, other * TRAIT_COUNT);
  // A larger Boid's similar and larger weights sum to 1 (1 − distinct + distinct), kept exact here.
  return relativeSize > 0 ? 1 : 1 - distinctnessOf(relativeSize);
}

/**
 * The relative size ρ of the Boid whose Traits start at `otherBase` beside the one whose Traits
 * start at `observerBase`, from -1 (the other is tiny beside the observer) to 1 (the observer is
 * tiny).
 */
function relativeSizeOf(traits: Float64Array, observerBase: number, otherBase: number): number {
  const observerSize = traits[observerBase + TRAIT_INDEX.size] ?? 0;
  const otherSize = traits[otherBase + TRAIT_INDEX.size] ?? 0;
  return (otherSize - observerSize) / (otherSize + observerSize);
}

/** How far a relative size ρ falls outside the similar Size band: 0 within it, 1 in a distinct band. */
function distinctnessOf(relativeSize: number): number {
  return smoothstep(SIZE_BANDS.similarWithin, SIZE_BANDS.distinctFrom, Math.abs(relativeSize));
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

/**
 * A Boid's Attitude towards a Food of `foodRichness`, from its Food bands, for its whole Mouthful of
 * `mouthful`. The Cue is the Food's Food Richness in the Boid's own Mouthfuls, the Energy the Food
 * grew with rather than what is left of it, so a part-eaten bush stays rich Food until it is gone
 * and the Attitude never changes mid-meal. The bands blend smoothly between their edges, as the Size
 * bands do. Written so that two equal bands give exactly their value whatever the Food, as one Food
 * Attitude did. Called in the hot path, per Food in Sight, so it is plain arithmetic.
 */
export function foodBandAttitudeOf(
  smallFoodAttitude: number,
  richFoodAttitude: number,
  foodRichness: number,
  mouthful: number,
): number {
  if (smallFoodAttitude === richFoodAttitude) return smallFoodAttitude;
  const rich = smoothstep(
    FOOD_BANDS.smallBelowMouthfuls,
    FOOD_BANDS.richAboveMouthfuls,
    foodRichness / mouthful,
  );
  return smallFoodAttitude + (richFoodAttitude - smallFoodAttitude) * rich;
}

/**
 * Whether Boid `i`'s Attitude towards some Food could be to chase, judged from its Food bands alone:
 * either above 0. Lets eating and steering skip the Boids that chase no Food whatever its Food
 * Richness.
 */
export function mayChaseFood(traits: Float64Array, i: number): boolean {
  const base = i * TRAIT_COUNT;
  return (
    (traits[base + TRAIT_INDEX.smallFoodAttitude] ?? 0) > 0 ||
    (traits[base + TRAIT_INDEX.richFoodAttitude] ?? 0) > 0
  );
}
