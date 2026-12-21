import type { Environment } from "./environment";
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
  separationWeight: 3,
  alignmentWeight: 0.8,
  cohesionWeight: 1,
};

/** The lowest and highest value each Trait can take, whatever a Seed asks for. */
export const TRAIT_BOUNDS: { readonly [Name in TraitName]: { min: number; max: number } } = {
  speed: { min: 0.2, max: 4 },
  size: { min: 1, max: 15 },
  sightRange: { min: 10, max: 150 },
  sightConeWidthRadians: { min: Math.PI / 6, max: Math.PI * 2 },
  separationWeight: { min: 0, max: 10 },
  alignmentWeight: { min: 0, max: 10 },
  cohesionWeight: { min: 0, max: 10 },
};

/**
 * The largest area, in square World units, a Boid's Sight can cover (range² × cone width / 2).
 * It makes range and cone width trade off: a Boid can see far or see wide, not both. Set at half
 * as much again as the default Seed's Sight, so a Species has some room to grow before trading.
 */
export const MAX_SIGHT_AREA =
  1.5 * ((DEFAULT_SEED.sightRange ** 2 * DEFAULT_SEED.sightConeWidthRadians) / 2);

/** The Environment a World starts with when it is given none, and the settings a partial one leaves out. */
export const DEFAULT_ENVIRONMENT: Environment = {
  movementCost: 1,
  mutationRate: 0.05,
};

/** The lowest and highest value each Environment setting can take, whatever the user asks for. */
export const ENVIRONMENT_BOUNDS: {
  readonly [Name in keyof Environment]: { min: number; max: number };
} = {
  movementCost: { min: 0, max: 5 },
  mutationRate: { min: 0, max: 0.5 },
};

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
 * evolution faces trade-offs instead of maxing every number. Speed isn't here: it is charged
 * through moving (MOVEMENT_ENERGY_PER_UNIT), which the Environment's movement cost scales.
 */
export const TRAIT_ENERGY_PER_TICK: { readonly [Name in TraitName]?: number } = {
  size: 0.002,
  sightRange: 0.0001,
  sightConeWidthRadians: 0.001,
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
 * Every Boid's Attitude towards the Player it sees: negative flees, 0 ignores, positive chases, and
 * its size is how strongly, weighed like a Flocking Rule weight. One fixed value for now; it becomes
 * an evolvable Attitude Trait in the Genome (#13).
 */
export const PLAYER_ATTITUDE = -2;

/** How far ahead, in World units, a Boid watches for Obstacles and Walls to steer around. */
export const AVOIDANCE_LOOKAHEAD = 50;

/** The gap, in World units, a Boid aims to leave between itself and an Obstacle it passes. */
export const OBSTACLE_CLEARANCE = 10;

/** How hard a nearby Wall pushes a Boid's steering away from it, against its Flocking Rules. */
export const WALL_AVOIDANCE_WEIGHT = 4;

/** The Species a World starts with when it is given none. */
export const DEFAULT_SPECIES = { name: "Flock", colour: "#7fd4ff" } as const;
