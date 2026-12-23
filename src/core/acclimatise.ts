import type { BoidBuffers } from "./boids";
import { jitterGenome, TRAIT_COUNT, TRAIT_INDEX, type Genome, type TraitName } from "./genome";
import type { Random } from "./random";
import { seedFrom, templateChosen, type TemplateChoice } from "./templates";
import { ACCLIMATISED_JITTER, CARNIVORE_DIET_THRESHOLD } from "./tunables";

/**
 * The Traits an acclimatised Seed takes from the living Boids of its kind: how it keeps pace with
 * them, withstands Bites, sees and reacts to carnivores. The rest, size among them, stay the
 * Template's, so that a Template keeps its character.
 */
const ACCLIMATISED_TRAITS = [
  "speed",
  "toughness",
  "sightRange",
  "sightConeWidthRadians",
  "dietAttitude",
] as const satisfies readonly TraitName[];

type AcclimatisedTraits = Record<(typeof ACCLIMATISED_TRAITS)[number], number>;

/**
 * The acclimatised Traits averaged over the World's living herbivores and over its living
 * carnivores, each Boid counted by its own Diet; null for a kind with no living Boid.
 */
export interface LivingAverages {
  readonly herbivores: AcclimatisedTraits | null;
  readonly carnivores: AcclimatisedTraits | null;
}

/** What a World has before its first Boid: nothing to acclimatise to. */
export const NO_LIVING_BOIDS: LivingAverages = { herbivores: null, carnivores: null };

// The same share for every acclimatised Trait, and none for the rest, which keep the Template's draw.
const ACCLIMATISED_SHARES = Object.fromEntries(
  ACCLIMATISED_TRAITS.map((name) => [name, ACCLIMATISED_JITTER]),
);

/**
 * A new Species' Seed: drawn from the Template `choice` names, then acclimatised to `living`. A
 * World's line-up draws its Seeds the same way before any Boid lives, when acclimatising leaves
 * them as drawn (ADR 0008).
 */
export function newSpeciesSeed(
  choice: TemplateChoice,
  living: LivingAverages,
  random: Random,
): Genome {
  return acclimatise(seedFrom(templateChosen(choice, random), random), living, random);
}

/**
 * `seed` with its acclimatised Traits drawn near the averages of the living Boids of its kind,
 * herbivore or carnivore by its own Diet, so that it starts where evolution has taken them. With no
 * living Boid of its kind it is `seed` unchanged, and draws nothing.
 */
function acclimatise(seed: Genome, living: LivingAverages, random: Random): Genome {
  const averages = seed.diet > CARNIVORE_DIET_THRESHOLD ? living.carnivores : living.herbivores;
  if (!averages) return seed;
  return jitterGenome({ ...seed, ...averages }, ACCLIMATISED_SHARES, random);
}

/** The averages acclimatising draws near, read from the living Boids now. */
export function livingAveragesOf(boids: BoidBuffers): LivingAverages {
  const herbivores = new Float64Array(ACCLIMATISED_TRAITS.length);
  const carnivores = new Float64Array(ACCLIMATISED_TRAITS.length);
  let herbivoreCount = 0;
  let carnivoreCount = 0;
  for (let i = 0; i < boids.count; i++) {
    const base = i * TRAIT_COUNT;
    const carnivorous = (boids.traits[base + TRAIT_INDEX.diet] ?? 0) > CARNIVORE_DIET_THRESHOLD;
    const sums = carnivorous ? carnivores : herbivores;
    if (carnivorous) carnivoreCount++;
    else herbivoreCount++;
    for (let t = 0; t < ACCLIMATISED_TRAITS.length; t++) {
      const name = ACCLIMATISED_TRAITS[t] ?? "speed";
      sums[t] = (sums[t] ?? 0) + (boids.traits[base + TRAIT_INDEX[name]] ?? 0);
    }
  }
  return {
    herbivores: averagesOf(herbivores, herbivoreCount),
    carnivores: averagesOf(carnivores, carnivoreCount),
  };
}

function averagesOf(sums: Float64Array, count: number): AcclimatisedTraits | null {
  if (count === 0) return null;
  const averages: Partial<AcclimatisedTraits> = {};
  ACCLIMATISED_TRAITS.forEach((name, t) => {
    averages[name] = (sums[t] ?? 0) / count;
  });
  return averages as AcclimatisedTraits;
}
