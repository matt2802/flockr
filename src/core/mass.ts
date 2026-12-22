import type { Genome } from "./genome";
import {
  LIGHTEST_TURN_RADIANS_PER_TICK,
  MASS_PER_SQUARE_SIZE,
  MASS_PER_TOUGHNESS,
  SPEED_MASS_HALVING_TURN,
} from "./tunables";

// The laws that make physical Traits trade off through Mass (ADR 0003). Each is worked out from
// Traits whenever it is needed and never stored in the Genome. The core reads them through the
// scalar functions, which allocate nothing; everyone else through `massAndTurningCircleOf`.

/**
 * A Boid's Mass, from its size and Toughness: 1 at the default Seed's size with no Toughness, and
 * 1.25 for a default Seed's Boid, with its Toughness of 1.
 */
export function massOf(size: number, toughness: number): number {
  return MASS_PER_SQUARE_SIZE * size * size + MASS_PER_TOUGHNESS * toughness;
}

/**
 * The most, in radians, a Boid moving at `speed` with `mass` can turn in one tick. It shrinks as
 * speed × Mass grows, so heavier and faster Boids have a wider Turning Circle. It is the limit
 * all steering obeys, Wall and Obstacle avoidance included.
 */
export function maxTurnRadiansPerTickOf(speed: number, mass: number): number {
  return LIGHTEST_TURN_RADIANS_PER_TICK / (1 + (speed * mass) / SPEED_MASS_HALVING_TURN);
}

/** A Boid's Mass and Turning Circle, as derived from its Genome. */
export interface MassAndTurningCircle {
  readonly mass: number;
  /** The most the Boid can turn in one tick, in radians. */
  readonly maxTurnRadiansPerTick: number;
  /**
   * The radius, in World units, of the tightest circle the Boid can fly: turning as hard as it can
   * each tick at its speed. Wander can tighten or widen it a little from tick to tick.
   */
  readonly turningCircleRadius: number;
}

/**
 * The Mass and Turning Circle of a Boid with `genome`. Pure, so the renderer and the UI derive them
 * exactly as the core does, from a Boid's Genome or a Species' average Traits.
 */
export function massAndTurningCircleOf(
  genome: Pick<Genome, "speed" | "size" | "toughness">,
): MassAndTurningCircle {
  const mass = massOf(genome.size, genome.toughness);
  const maxTurnRadiansPerTick = maxTurnRadiansPerTickOf(genome.speed, mass);
  return {
    mass,
    maxTurnRadiansPerTick,
    // Each tick the Boid turns, then moves `speed` in a straight line: a chord of the circle that
    // subtends the turn.
    turningCircleRadius: genome.speed / (2 * Math.sin(maxTurnRadiansPerTick / 2)),
  };
}
