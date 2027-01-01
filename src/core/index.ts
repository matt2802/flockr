// The core's public entry point: the single seam other modules and tests use (ADR 0002).
export { createWorld } from "./world";
export { ATTITUDES_HELD_AT_ZERO, TRAIT_NAMES } from "./genome";
export type { Diet, Genome, TraitName, Traits } from "./genome";
export { RATING_NAMES, physiqueOf, ratingOf } from "./ratings";
export type { Physique, RatingTraits, RatingName } from "./ratings";
export { massLawsOf } from "./mass";
export type { MassLaws } from "./mass";
export type { MeatTally, SpeciesFoodWebTally, Tallies } from "./tallies";
export type { Environment } from "./environment";
export type { FoodPatch } from "./food";
export { DEFAULT_WORLD } from "./defaultWorld";
export { FOOD_BUDGET_PER_TICK, foodBudgetShareOf } from "./foodBudget";
export { LANDSCAPES, landscapeConditions, landscapeNamed } from "./landscapes";
export type { Landscape, LandscapeLayout } from "./landscapes";
export type { NewcomerKind } from "./newcomers";
export { DEFAULT_FOOD_RICHNESS, FOOD_RICHNESS_BOUNDS } from "./food";
export { discsOf } from "./geometry";
export type { Disc, KeptBlob } from "./geometry";
export {
  ALARM_HALF_LIFE_TICKS,
  ALARM_PASSED_ON_SHARE,
  BITE_BACK_SHARE,
  BITE_SIZE_FADE,
  CARCASS_ENERGY_PER_MASS,
  CONFIDENCE_HALF_COUNT,
  CRUISE_SPEED,
  DIVERGENCE_WEIGHTS,
  EATING_TIME_FIXED_SHARE,
  ENVIRONMENT_BOUNDS,
  FOOD_BANDS,
  FOOD_PATCH_BRUSH_RADIUS,
  FOUNDING_MINIMUM,
  GESTATION_MASS_EXPONENT,
  GESTATION_PER_CAPACITY_FILL,
  HEALTH_MASS_EXPONENT,
  MAX_LIVING_SPECIES,
  NEWCOMER_JITTER,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  PLAYER_ATTITUDE,
  POWER_PRICE_EXPONENT,
  POWER_PULL_AT_DEFAULT_MUTATION,
  SIGHT_CONE_RADIANS,
  SPECIATION_CHECK_TICKS,
  SPECIATION_GAP_MULTIPLE,
  SPECIATION_PAUSE_TICKS,
  STAMINA_POWER,
  STAMINA_TICKS,
  STARVING_ENERGY_PER_HEALTH,
  PACK_KILL_RANGE,
  SWALLOW_MASS_RATIO,
  TRAIT_BOUNDS,
} from "./tunables";
export type {
  Action,
  BoidPlacement,
  BoidSnapshot,
  CarcassSnapshot,
  EatingWhatSnapshot,
  FertileGroundSnapshot,
  FoodPatchSnapshot,
  FoodSnapshot,
  InitialConditions,
  Obstacle,
  PlayerSnapshot,
  SpeciesAverages,
  SpeciesDefinition,
  SpeciesSnapshot,
  Thicket,
  ThicketSnapshot,
  World,
  WorldSnapshot,
} from "./world";
