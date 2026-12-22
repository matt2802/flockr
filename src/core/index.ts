// The core's public entry point: the single seam other modules and tests use (ADR 0002).
export { createWorld } from "./world";
export { TRAIT_NAMES } from "./genome";
export type { Genome, TraitName } from "./genome";
export {
  gutAndDigestionOf,
  healthAndHealingOf,
  massAndTurningCircleOf,
  reproductionAndCapacityOf,
} from "./mass";
export type {
  GutAndDigestion,
  HealthAndHealing,
  MassAndTurningCircle,
  ReproductionAndCapacity,
} from "./mass";
export type { Tallies } from "./tallies";
export type { Environment } from "./environment";
export type { FoodPatch } from "./food";
export { DEFAULT_WORLD } from "./defaultWorld";
export { DEFAULT_FOOD_RICHNESS, FOOD_RICHNESS_BOUNDS } from "./food";
export {
  ENVIRONMENT_BOUNDS,
  FOOD_PATCH_BRUSH_RADIUS,
  MAX_LIVING_SPECIES,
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
