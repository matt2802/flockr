// The core's public entry point: the single seam other modules and tests use (ADR 0002).
export { createWorld } from "./world";
export { TRAIT_NAMES } from "./genome";
export type { Genome, TraitName } from "./genome";
export { massAndTurningCircleOf } from "./mass";
export type { MassAndTurningCircle } from "./mass";
export { reproductionAndCapacityOf } from "./energyCapacity";
export type { ReproductionAndCapacity } from "./energyCapacity";
export { gutAndDigestionOf } from "./gut";
export type { GutAndDigestion } from "./gut";
export { healthAndHealingOf } from "./health";
export type { HealthAndHealing } from "./health";
export type { Tallies } from "./tallies";
export type { Environment } from "./environment";
export type { FoodPatch } from "./food";
export {
  DEFAULT_FOOD_RICHNESS,
  DEFAULT_WORLD,
  ENVIRONMENT_BOUNDS,
  FOOD_PATCH_BRUSH_RADIUS,
  FOOD_RICHNESS_BOUNDS,
  MAX_LIVING_SPECIES,
  TRAIT_BOUNDS,
} from "./tunables";
export type {
  Action,
  BoidPlacement,
  BoidSnapshot,
  CarcassSnapshot,
  FoodPatchSnapshot,
  FoodSnapshot,
  InitialConditions,
  Obstacle,
  PlayerSnapshot,
  SpeciesDefinition,
  SpeciesSnapshot,
  World,
  WorldSnapshot,
} from "./world";
