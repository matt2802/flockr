import { ARCHIPELAGO } from "./archipelago";
import { CANYONS } from "./canyons";
import { CLASSIC } from "./classic";
import { foodRegrowthPerTickOf } from "./food";
import { createRandom, type Random } from "./random";
import {
  CLASSIC_IN_MOUTHFULS,
  DEFAULT_SEED,
  LANDSCAPE_WORLD_SIZE,
  STARTING_HERBIVORES_AT_FOOD_BUDGET,
  STARTING_HERBIVORES_PER_CARNIVORE,
} from "./tunables";
import type { FoodPatch } from "./food";
import type { InitialConditions, Obstacle, SpeciesDefinition } from "./world";

/**
 * A named recipe for a World: it lays out the World's Food Patches, Obstacles and Species line-up
 * from its Random Seed, so the Landscape and Random Seed together replay the whole World, layout
 * and all (ADR 0007). To add one, write its recipe and list it in LANDSCAPES.
 */
export interface Landscape {
  /** What URLs call it, in lower case: `?landscape=classic`. */
  readonly name: string;
  /** What the page calls it. */
  readonly label: string;
  /**
   * Lays the World out in a World of LANDSCAPE_WORLD_SIZE, drawing every random choice from
   * `random`, which the Random Seed starts. Its Food Patches should regrow the Food budget, within a
   * tenth either way.
   */
  layOut(random: Random): LandscapeLayout;
}

/** What a Landscape lays out: everything in a World but its size and how many Boids it starts. */
export interface LandscapeLayout {
  readonly foodPatches?: readonly FoodPatch[];
  readonly obstacles?: readonly Obstacle[];
  /**
   * The Species the World starts with, in order. Their starting counts follow from the Food
   * budget, so any `boidCount` they have is replaced.
   */
  readonly species: readonly SpeciesDefinition[];
}

/** Every Landscape the page can open on. */
export const LANDSCAPES: readonly Landscape[] = [CLASSIC, ARCHIPELAGO, CANYONS];

/**
 * The Food budget: the Food Energy every Landscape's Patches regrow per tick between them at a
 * regrowth rate of 1, within a tenth either way. It is what Classic's Patches regrow, so retuning
 * Classic's Patches in tunables.ts retunes every Landscape. Keeping every Landscape on one budget
 * means a regrowth rate feeds about as many Boids whichever Landscape a World was laid out by.
 */
export const FOOD_BUDGET_PER_TICK = foodRegrowthPerTickOf(CLASSIC_IN_MOUTHFULS.foodPatches);

// Mixed into the Random Seed for a Landscape's own generator, so that its draws don't repeat the
// World's, which scatter the Boids: otherwise the first Food Patch would sit where the first Boid
// starts.
const LAYOUT_RANDOM_SEED_MIX = 0x9e3779b9;

/** The Landscape URLs call `name`, if there is one. */
export function landscapeNamed(name: string): Landscape | undefined {
  return LANDSCAPES.find((landscape) => landscape.name === name);
}

/** The World `landscape` lays out from `randomSeed`, with its starting counts from the Food budget. */
export function landscapeConditions(landscape: Landscape, randomSeed: number): InitialConditions {
  return { randomSeed, ...landscapeWorld(landscape, randomSeed) };
}

/** The World `landscape` lays out from `randomSeed`, all but the Random Seed itself. */
export function landscapeWorld(
  landscape: Landscape,
  randomSeed: number,
): Omit<InitialConditions, "randomSeed"> {
  const layout = landscape.layOut(createRandom((randomSeed ^ LAYOUT_RANDOM_SEED_MIX) >>> 0));
  return {
    ...LANDSCAPE_WORLD_SIZE,
    ...layout,
    species: withStartingCounts(layout.species, foodBudgetShareOf(layout)),
  };
}

/** The share of the Food budget a World's Food Patches regrow: 1 is right on it. */
export function foodBudgetShareOf(conditions: Pick<InitialConditions, "foodPatches">): number {
  return foodRegrowthPerTickOf(conditions.foodPatches ?? []) / FOOD_BUDGET_PER_TICK;
}

/**
 * The line-up, each Species starting with its share of the Boids `foodBudgetShare` of the Food
 * budget feeds. Herbivores and carnivores are told apart by their Seeds' Diet, as their Food is.
 */
function withStartingCounts(
  species: readonly SpeciesDefinition[],
  foodBudgetShare: number,
): SpeciesDefinition[] {
  const herbivores = STARTING_HERBIVORES_AT_FOOD_BUDGET * foodBudgetShare;
  const carnivores = herbivores / STARTING_HERBIVORES_PER_CARNIVORE;
  const carnivoreSpecies = species.filter(isCarnivorous).length;
  const herbivoreSpecies = species.length - carnivoreSpecies;
  return species.map((definition) => ({
    ...definition,
    boidCount: Math.round(
      isCarnivorous(definition) ? carnivores / carnivoreSpecies : herbivores / herbivoreSpecies,
    ),
  }));
}

/** Whether a Species' Seed sits nearer the carnivore end of Diet. */
function isCarnivorous({ seed }: SpeciesDefinition): boolean {
  return (seed?.diet ?? DEFAULT_SEED.diet) > 0.5;
}
