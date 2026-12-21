/** World units a Boid moves each tick. */
export const BOID_SPEED = 1.5;

/** Largest random change to a Boid's heading in one tick, so it drifts instead of flying straight. */
export const BOID_WANDER_RADIANS_PER_TICK = 0.05;

/** Largest change to a Boid's heading that the Flocking Rules can make in one tick. */
export const BOID_MAX_TURN_RADIANS_PER_TICK = 0.1;

/** How far a Boid can see, in World units. Becomes a Trait with the Genome. */
export const SIGHT_RANGE = 50;

/** Full width of a Boid's forward-facing Sight cone. Becomes a Trait with the Genome. */
export const SIGHT_CONE_WIDTH_RADIANS = (Math.PI * 4) / 3;

/** Flockmates in Sight closer than this, in World units, push a Boid away (separation). */
export const SEPARATION_RANGE = 20;

// Flocking Rule weights. They become Traits with the Genome.
export const SEPARATION_WEIGHT = 3;
export const ALIGNMENT_WEIGHT = 0.8;
export const COHESION_WEIGHT = 1;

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
