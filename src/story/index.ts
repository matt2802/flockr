// The story module's public entry point: how Species live, read from the core's snapshots outside
// the World (ADR 0014).
export { BAR_NAMES, barsOf, standoutKindOf, standoutsOf } from "./bars";
export type { BarName, Bars, Standout, StandoutKind } from "./bars";
export { FOOD_SOURCES, NICHE_ROLES } from "./niches";
export type { FoodSource, Niche, NicheMovement, NicheRole } from "./niches";
export { STORY_RULES, createStoryTracker } from "./tracker";
export type { SpeciesStory, StoryTracker } from "./tracker";
