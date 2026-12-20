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

/** The Species a World starts with when it is given none. */
export const DEFAULT_SPECIES = { name: "Flock", colour: "#7fd4ff" } as const;
