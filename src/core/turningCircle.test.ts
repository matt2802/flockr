import { describe, expect, it } from "vitest";
import { createWorld, type Genome } from ".";

const EAST = 0;

/**
 * How far a lone Boid grown from `genome` turns in `ticks` ticks while fleeing hard from a Player
 * just ahead of it, so that it wants to turn right round and turns as sharply as it can: its
 * heading with the Player there minus its heading without one. It draws the same wander either
 * way, so the difference is the steering alone.
 */
function hardestTurn(genome: Partial<Genome>, ticks = 1): number {
  const heading = (withPlayer: boolean) => {
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 400,
      boids: [{ x: 200, y: 200, headingRadians: EAST, genome: { ...genome, playerAttitude: -5 } }],
    });
    if (withPlayer) world.submit({ type: "movePlayer", tick: 0, x: 220, y: 199 });
    world.advance(ticks);
    return world.snapshot().boids[0]?.headingRadians ?? NaN;
  };
  return Math.abs(heading(true) - heading(false));
}

describe("the Turning Circle", () => {
  it("is wider for a tougher Boid of the same size", () => {
    const tender = hardestTurn({ size: 4, toughness: 0 });
    const tough = hardestTurn({ size: 4, toughness: 8 });

    expect(tough).toBeGreaterThan(0);
    expect(tough).toBeLessThan(tender);
  });
});
