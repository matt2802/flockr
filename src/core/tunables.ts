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
