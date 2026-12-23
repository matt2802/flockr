// The core's public entry point: the single seam other modules and tests use (ADR 0002).
export { createWorld } from "./world";
export { TRAIT_NAMES } from "./genome";
export type { Genome, TraitName } from "./genome";
export { massLawsOf } from "./mass";
export type { MassLaws } from "./mass";
export type { Tallies } from "./tallies";
export type { Environment } from "./environment";
export type { FoodPatch } from "./food";
export { DEFAULT_WORLD } from "./defaultWorld";
export { FOOD_BUDGET_PER_TICK, foodBudgetShareOf } from "./foodBudget";
export { LANDSCAPES, landscapeConditions, landscapeNamed } from "./landscapes";
export type { Landscape, LandscapeLayout } from "./landscapes";
export { seedFrom, templateNamed } from "./templates";
export type { Template, TemplateChoice, TemplateName } from "./templates";
export { DEFAULT_FOOD_RICHNESS, discsOf, FOOD_RICHNESS_BOUNDS } from "./food";
export type { Disc } from "./geometry";
export {
  CARNIVORE_DIET_THRESHOLD,
  ENVIRONMENT_BOUNDS,
  FOOD_PATCH_BRUSH_RADIUS,
  MAX_LIVING_SPECIES,
  TEMPLATES,
  TRAIT_BOUNDS,
} from "./tunables";
export type {
  Action,
  BoidPlacement,
  BoidSnapshot,
  CarcassSnapshot,
  EatingWhatSnapshot,
  FoodPatchSnapshot,
  FoodSnapshot,
  InitialConditions,
  Obstacle,
  PlayerSnapshot,
  SpeciesAverages,
  SpeciesDefinition,
  SpeciesSnapshot,
  World,
  WorldSnapshot,
} from "./world";
