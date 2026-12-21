import type { Environment } from "./environment";
import type { FoodPatch } from "./food";
import type { Genome, TraitName } from "./genome";

/**
 * The Seed a Species starts from when it is given none, and the Traits a partial Seed leaves out.
 * Speed and Sight range are in World units (per tick for speed); cone width is in radians.
 */
export const DEFAULT_SEED: Genome = {
  speed: 1.5,
  size: 4,
  sightRange: 50,
  sightConeWidthRadians: (Math.PI * 4) / 3,
  // A herbivore chases nothing, so its Bite serves only to Bite back at what attacks it.
  bite: 1,
  toughness: 0,
  separationWeight: 3,
  alignmentWeight: 0.8,
  cohesionWeight: 1,
  diet: 0,
  sizeAttitude: 0,
  approachAttitude: 0,
  dietAttitude: 0,
  groupAttitude: 0,
  // A default Boid is a herbivore, so it heads for Food it sees and leaves Carcasses alone.
  foodAttitude: 1,
  carcassAttitude: 0,
  // Boids start wary of the Player, as the Scare mode suggests; evolution may teach them otherwise.
  playerAttitude: -2,
};

/** The range of every Attitude, from chasing hard to fleeing hard. */
const ATTITUDE_BOUNDS = { min: -5, max: 5 };

/** The lowest and highest value each Trait can take, whatever a Seed asks for. */
export const TRAIT_BOUNDS: { readonly [Name in TraitName]: { min: number; max: number } } = {
  speed: { min: 0.2, max: 4 },
  size: { min: 1, max: 15 },
  sightRange: { min: 10, max: 150 },
  sightConeWidthRadians: { min: Math.PI / 6, max: Math.PI * 2 },
  bite: { min: 0, max: 10 },
  toughness: { min: 0, max: 10 },
  separationWeight: { min: 0, max: 10 },
  alignmentWeight: { min: 0, max: 10 },
  cohesionWeight: { min: 0, max: 10 },
  diet: { min: 0, max: 1 },
  sizeAttitude: ATTITUDE_BOUNDS,
  approachAttitude: ATTITUDE_BOUNDS,
  dietAttitude: ATTITUDE_BOUNDS,
  groupAttitude: ATTITUDE_BOUNDS,
  foodAttitude: ATTITUDE_BOUNDS,
  carcassAttitude: ATTITUDE_BOUNDS,
  playerAttitude: ATTITUDE_BOUNDS,
};

/**
 * The largest area, in square World units, a Boid's Sight can cover (range² × cone width / 2).
 * It makes range and cone width trade off: a Boid can see far or see wide, not both. Set at half
 * as much again as the default Seed's Sight, so a Species has some room to grow before trading.
 */
export const MAX_SIGHT_AREA =
  1.5 * ((DEFAULT_SEED.sightRange ** 2 * DEFAULT_SEED.sightConeWidthRadians) / 2);

/** The Environment a World starts with when it is given none, and the parts a partial one leaves out. */
export const DEFAULT_ENVIRONMENT: Environment = {
  movementCost: 1,
  foodRegrowthRate: 1,
  mutationRate: 0.05,
  // 90 seconds at normal speed.
  carcassFadeTicks: 5400,
};

/** The lowest and highest value each part of the Environment can take, whatever the user asks for. */
export const ENVIRONMENT_BOUNDS: {
  readonly [Name in keyof Environment]: { min: number; max: number };
} = {
  movementCost: { min: 0, max: 5 },
  foodRegrowthRate: { min: 0, max: 5 },
  mutationRate: { min: 0, max: 0.5 },
  // From 5 seconds to 5 minutes at normal speed. Never 0: every Carcass lasts at least a while.
  carcassFadeTicks: { min: 300, max: 18000 },
};

/**
 * How many Food a Food Patch holds when full, per square World unit of its area: about one Food
 * per 20 × 20 units. Every Patch holds at least one.
 */
export const FOOD_CAP_PER_SQUARE_UNIT = 1 / 400;

/**
 * Ticks an emptied Food Patch takes to regrow to its cap at the default regrowth rate (20 s at
 * normal speed). Bigger Patches regrow more Food per tick, in proportion to their cap.
 */
export const FOOD_REGROWTH_TICKS = 1200;

/**
 * Energy a pure herbivore gains from eating one Food: enough to live about 300 ticks at the default
 * Seed's drain. A Boid's Diet scales it by (1 − diet), so a pure carnivore gains none.
 */
export const FOOD_ENERGY = 10;

/** How far, in World units, a Food reaches from its centre: a Boid whose body touches that eats it. */
export const FOOD_RADIUS = 1.5;

/**
 * The Food Patches the default World opens with, full of Food so there is something to graze, in
 * World units of a 1600 × 900 World.
 */
export const DEFAULT_FOOD_PATCHES: readonly FoodPatch[] = [
  { x: 400, y: 300, radius: 120 },
  { x: 1150, y: 600, radius: 120 },
  { x: 800, y: 450, radius: 60 },
];

/**
 * The radius, in World units, of each Food Patch the user paints with one dab of the Food brush.
 * With FOOD_CAP_PER_SQUARE_UNIT it sets how much Food each dab adds: about 7.
 */
export const FOOD_PATCH_BRUSH_RADIUS = 30;

/**
 * Energy a Carcass holds per unit of the dead Boid's size, on top of whatever Energy it had left:
 * a default-sized Boid leaves 40, enough to feed a pure carnivore for about 1,000 ticks.
 */
export const CARCASS_ENERGY_PER_SIZE = 10;

/** The Energy a Spawned Boid starts with. */
export const INITIAL_ENERGY = 100;

/**
 * The Energy at which a Boid splits off a Child (Reproduction), sharing its Energy with it. Twice a
 * Spawned Boid's, so each half starts where a Spawned Boid does.
 */
export const REPRODUCTION_ENERGY = 2 * INITIAL_ENERGY;

/** Energy every Boid spends each tick just by being alive, whatever its Genome. */
export const BASE_LIVING_ENERGY_PER_TICK = 0.01;

/**
 * Energy each physical Trait costs per tick, per unit of the Trait, on top of living, so that
 * evolution faces trade-offs instead of maxing every number. Speed is also charged through moving
 * (MOVEMENT_ENERGY_PER_UNIT), which the Environment's movement cost scales; its own small cost
 * here keeps it from being free when moving is.
 */
export const TRAIT_ENERGY_PER_TICK: { readonly [Name in TraitName]?: number } = {
  // A sixth of what moving at the default cost charges for the same speed.
  speed: 0.0007,
  size: 0.002,
  sightRange: 0.0001,
  sightConeWidthRadians: 0.001,
  // At the default Seed's Bite of 1, about a tenth of what a default Boid spends to live and move.
  bite: 0.003,
  toughness: 0.003,
};

/** Energy a Boid spends per World unit it moves, at the default movement cost of 1. */
export const MOVEMENT_ENERGY_PER_UNIT = 0.004;

/** Largest random change to a Boid's heading in one tick, so it drifts instead of flying straight. */
export const BOID_WANDER_RADIANS_PER_TICK = 0.05;

/** Largest change to a Boid's heading that the Flocking Rules can make in one tick. */
export const BOID_MAX_TURN_RADIANS_PER_TICK = 0.1;

/** Flockmates in Sight closer than this, in World units, push a Boid away (separation). */
export const SEPARATION_RANGE = 20;

/**
 * A Boid's group, for the group size Cue, is itself and the Boids of its Species within this many
 * World units, in any direction. A little wider than the separation range, so a flock holding its
 * spacing still reads as one group.
 */
export const GROUP_RANGE = 25;

/**
 * How many others a Boid's group must hold for the group size Cue to read 0.5. The Cue saturates
 * towards 1, so a flock of hundreds doesn't swamp every other Cue.
 */
export const GROUP_CUE_HALF_SIZE = 5;

/** How far ahead, in World units, a Boid watches for Obstacles and Walls to steer around. */
export const AVOIDANCE_LOOKAHEAD = 50;

/** The gap, in World units, a Boid aims to leave between itself and an Obstacle it passes. */
export const OBSTACLE_CLEARANCE = 10;

/** How hard a nearby Wall pushes a Boid's steering away from it, against its Flocking Rules. */
export const WALL_AVOIDANCE_WEIGHT = 4;

/** The Species a World starts with when it is given none. */
export const DEFAULT_SPECIES = { name: "Flock", colour: "#7fd4ff" } as const;
