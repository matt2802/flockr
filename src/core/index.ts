// The core's public entry point: the single seam other modules and tests use (ADR 0002).
export { createWorld } from "./world";
export { drinkShareOf, killShareOf, TRAIT_NAMES } from "./genome";
export type { Genome, TraitName } from "./genome";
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
  CARCASS_ENERGY_PER_MASS,
  CARNIVORE_DIET_THRESHOLD,
  CONFIDENCE_HALF_COUNT,
  DIVERGENCE_WEIGHTS,
  DRINK_PER_DIGESTION,
  EATING_TIME_FIXED_SHARE,
  ENVIRONMENT_BOUNDS,
  FEEDING_STYLE_CURVE_EXPONENT,
  FOOD_BANDS,
  FOOD_PATCH_BRUSH_RADIUS,
  FOUNDING_MINIMUM,
  GESTATION_MASS_EXPONENT,
  GESTATION_PER_CAPACITY_FILL,
  MAX_LIVING_SPECIES,
  NEWCOMER_JITTER,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  SIGHT_CONE_BOUNDS,
  SPECIATION_CHECK_TICKS,
  SPECIATION_GAP_MULTIPLE,
  SPECIATION_PAUSE_TICKS,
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
