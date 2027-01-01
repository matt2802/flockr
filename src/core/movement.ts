import { wasHeldThisTick, type EatingTimes } from "./eating";
import { STAMINA_RECOVERED_SHARE, STAMINA_REFILL_MULTIPLE, STAMINA_TICKS } from "./tunables";

// Movement: the speed a Boid moves at each tick, sprint or cruise, the turn that speed allows, and
// the Stamina pool sprinting drains and cruising refills. Steering chooses whether a Boid sprints;
// moving, Upkeep and the Turning Circle all read that choice from here, so they can't disagree.

/** What movement reads and changes of the Boids: the core's per-Boid buffers. */
export interface MovingBoids extends EatingTimes {
  /** World units each Boid moves per tick while it sprints, before Thicket slows it. */
  readonly sprintSpeed: Float64Array;
  /**
   * World units each Boid moves per tick while it cruises: its Diet's CRUISE_SPEED × its Sprint
   * speed.
   */
  readonly cruisingSpeed: Float64Array;
  /**
   * Ticks of sprinting each Boid has left in its Stamina pool: STAMINA_TICKS, a full pool, at
   * birth.
   */
  readonly stamina: Float64Array;
  /** 1 for each Boid whose Stamina ran dry and hasn't yet refilled STAMINA_RECOVERED_SHARE of it. */
  readonly tired: Uint8Array;
  /** Each Boid's store of Energy: with none it can't sprint (ADR 0018). */
  readonly energy: Float64Array;
  /** 1 for each Boid that sprints this tick, as steering chose. */
  readonly sprinting: Uint8Array;
  /** The most each Boid can turn in one tick while it sprints. */
  readonly sprintMaxTurnRadiansPerTick: Float64Array;
  /** The most each Boid can turn in one tick while it cruises: more, as it moves slower. */
  readonly cruiseMaxTurnRadiansPerTick: Float64Array;
  readonly count: number;
}

/** The speed Boid i moves at this tick before Thicket slows it: 0 if its Eating Time held it, else its sprint or cruise speed. Upkeep charges this. */
export function speedMovedOf(boids: MovingBoids, i: number): number {
  if (wasHeldThisTick(boids, i)) return 0;
  return boids.sprinting[i] === 1 ? (boids.sprintSpeed[i] ?? 0) : (boids.cruisingSpeed[i] ?? 0);
}

/** The most Boid i can turn this tick, at the speed it chose. */
export function maxTurnOf(boids: MovingBoids, i: number): number {
  return boids.sprinting[i] === 1
    ? (boids.sprintMaxTurnRadiansPerTick[i] ?? 0)
    : (boids.cruiseMaxTurnRadiansPerTick[i] ?? 0);
}

/** Whether Boid i can sprint: it has Energy, and Stamina left, and isn't tired. */
export function maySprint(boids: MovingBoids, i: number): boolean {
  return (boids.energy[i] ?? 0) > 0 && (boids.stamina[i] ?? 0) > 0 && boids.tired[i] !== 1;
}

/** Drains a sprinting Boid's pool by one tick, refills any other's by 1 / STAMINA_REFILL_MULTIPLE up to full, marks it tired at empty and rested at STAMINA_RECOVERED_SHARE. */
export function spendStamina(boids: MovingBoids): void {
  const { stamina, tired, sprinting } = boids;
  for (let i = 0; i < boids.count; i++) {
    if (sprinting[i] === 1) {
      const left = Math.max(0, (stamina[i] ?? 0) - 1);
      stamina[i] = left;
      if (left === 0) tired[i] = 1;
    } else {
      const left = Math.min(STAMINA_TICKS, (stamina[i] ?? 0) + 1 / STAMINA_REFILL_MULTIPLE);
      stamina[i] = left;
      if (left >= STAMINA_RECOVERED_SHARE * STAMINA_TICKS) tired[i] = 0;
    }
  }
}
