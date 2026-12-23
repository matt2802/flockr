import { ARCHIPELAGO } from "./archipelago";
import { CANYONS } from "./canyons";
import { CLASSIC } from "./classic";
import { foodBudgetShareOf } from "./foodBudget";
import { RIVERLANDS } from "./riverlands";
import { createRandom, type Random } from "./random";
import { isCarnivore } from "./genome";
import { OASIS } from "./oasis";
import {
  DEFAULT_SEED,
  LANDSCAPE_WORLD_SIZE,
  STARTING_HERBIVORES_AT_FOOD_BUDGET,
  STARTING_HERBIVORES_PER_CARNIVORE,
} from "./tunables";
import type { FoodPatch } from "./food";
import type { Thicket } from "./thicket";
import type { InitialConditions, Obstacle, SpeciesDefinition } from "./world";

/**
 * A named recipe for a World: it lays out the World's Food Patches, Obstacles, Thicket and Species
 * line-up from its Random Seed, so the Landscape and Random Seed together replay the whole World,
 * layout and all (ADR 0007). To add one, write its recipe and list it in LANDSCAPES.
 */
export interface Landscape {
  /** What URLs call it, in lower case: `?landscape=classic`. */
  readonly name: string;
  /** What the page calls it. */
  readonly label: string;
  /**
   * Lays the World out in a World of LANDSCAPE_WORLD_SIZE, drawing every random choice from
   * `random`, which the Random Seed starts. Its Food Patches should regrow the Food Budget, within a
   * tenth either way.
   */
  layOut(random: Random): LandscapeLayout;
  /**
   * The Species the World starts with, in order, drawing every random choice from `random`, a
   * generator of its own so that the line-up never moves the layout. Their starting counts follow
   * from the Food Budget, so any `boidCount` they have is replaced.
   */
  lineUp(random: Random): readonly SpeciesDefinition[];
}

/** What a Landscape lays out: the World's Food Patches, Obstacles and Thickets. */
export interface LandscapeLayout {
  readonly foodPatches?: readonly FoodPatch[];
  readonly obstacles?: readonly Obstacle[];
  readonly thickets?: readonly Thicket[];
}

/** Every Landscape the page can open on. */
export const LANDSCAPES: readonly Landscape[] = [CLASSIC, ARCHIPELAGO, CANYONS, OASIS, RIVERLANDS];

// Mixed into the Random Seed for a Landscape's own generators, so that their draws don't repeat the
// World's, which scatter the Boids, or each other's: otherwise the first Food Patch would sit where
// the first Boid starts.
const LAYOUT_RANDOM_SEED_MIX = 0x9e3779b9;
const LINE_UP_RANDOM_SEED_MIX = 0x85ebca6b;

/** The Landscape URLs call `name`, if there is one. */
export function landscapeNamed(name: string): Landscape | undefined {
  return LANDSCAPES.find((landscape) => landscape.name === name);
}

/** The World `landscape` lays out from `randomSeed`, with its starting counts from the Food Budget. */
export function landscapeConditions(landscape: Landscape, randomSeed: number): InitialConditions {
  return { randomSeed, ...landscapeWorld(landscape, randomSeed) };
}

/** The World `landscape` lays out from `randomSeed`, all but the Random Seed itself. */
export function landscapeWorld(
  landscape: Landscape,
  randomSeed: number,
): Omit<InitialConditions, "randomSeed"> {
  const layout = landscape.layOut(createRandom((randomSeed ^ LAYOUT_RANDOM_SEED_MIX) >>> 0));
  const lineUp = landscape.lineUp(createRandom((randomSeed ^ LINE_UP_RANDOM_SEED_MIX) >>> 0));
  return {
    ...LANDSCAPE_WORLD_SIZE,
    ...layout,
    species: withStartingCounts(lineUp, foodBudgetShareOf(layout)),
  };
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

/** Whether a Species' Seed is a carnivore's. */
function isCarnivorous({ seed }: SpeciesDefinition): boolean {
  return isCarnivore(seed?.diet ?? DEFAULT_SEED.diet);
}
