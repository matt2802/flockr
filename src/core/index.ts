// The core's public entry point: the single seam other modules and tests use (ADR 0002).
export { createWorld } from "./world";
export type {
  Action,
  BoidPlacement,
  BoidSnapshot,
  InitialConditions,
  Obstacle,
  PlayerSnapshot,
  SpeciesDefinition,
  SpeciesSnapshot,
  World,
  WorldSnapshot,
} from "./world";
