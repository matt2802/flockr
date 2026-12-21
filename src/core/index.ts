// The core's public entry point: the single seam other modules and tests use (ADR 0002).
export { createWorld } from "./world";
export { TRAIT_NAMES } from "./genome";
export type { Genome, TraitName } from "./genome";
export type { Environment } from "./environment";
export type { FoodPatch } from "./food";
export { ENVIRONMENT_BOUNDS, TRAIT_BOUNDS } from "./tunables";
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
