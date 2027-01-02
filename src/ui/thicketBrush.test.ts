import { describe, expect, it } from "vitest";
import { createWorld, SIGHT_CONE_RADIANS, TRAIT_BOUNDS, type Genome } from "../core";
import { TOOLS } from "./tools";

const EAST = 0;
const watcher = { x: 500, y: 500, headingRadians: EAST };
const DAB_RADIUS = TOOLS.paintThicket.brushRadius;

/** The Sights the watcher is given, from the least to the most Sight Rating. */
const SIGHTS_ASKED: readonly Partial<Genome>[] = [0, 5, 10, 15, 20].map((sightRating) => ({
  sightRating,
}));

/** The watcher's heading after one tick with one dab of the Thicket brush at (x, y). */
function headingAfter(sight: Partial<Genome>, thicketAttitude: number, x: number, y: number) {
  const world = createWorld({
    randomSeed: 1,
    width: 1000,
    height: 1000,
    boids: [
      {
        ...watcher,
        genome: { ...sight, smallFoodAttitude: 0, richFoodAttitude: 0, thicketAttitude },
      },
    ],
  });
  const dab = TOOLS.paintThicket.act({ x, y, tick: 0, speciesId: undefined, foodRichness: 1 });
  world.submit(dab);
  world.advance(1);
  return world.snapshot().boids[0]?.headingRadians ?? NaN;
}

/** How far the watcher sees when given the Sight `asked`. */
function rangeGiven(asked: Partial<Genome>): number {
  const world = createWorld({
    randomSeed: 1,
    width: 1000,
    height: 1000,
    boids: [{ ...watcher, genome: asked }],
  });
  const boid = world.snapshot().boids[0];
  if (!boid) throw new Error("The watcher is missing");
  return boid.sightRange;
}

describe("The Thicket brush", () => {
  it("paints a dab a Boid notices anywhere in its Sight, at any Sight Rating", () => {
    const { min: flee, max: chase } = TRAIT_BOUNDS.thicketAttitude;
    const halfCone = SIGHT_CONE_RADIANS / 2;
    let dabsTried = 0;
    for (const asked of SIGHTS_ASKED) {
      const range = rangeGiven(asked);
      // Dabs that leave the watcher in open ground, out to the edge of its Sight.
      const nearest = DAB_RADIUS + 3;
      for (let d = 0; d <= 8; d++) {
        const distance = nearest + ((range - nearest) * d) / 8;
        for (let a = -12; a <= 12; a++) {
          const angle = (halfCone * a) / 12;
          const x = watcher.x + Math.cos(angle) * distance;
          const y = watcher.y + Math.sin(angle) * distance;
          // A Boid that notices the dab is steered by it, towards it when chasing Thicket and
          // away when fleeing it, so the two turn it differently; one that misses it isn't.
          const where = `Sight ${range.toFixed(0)}, dab ${distance.toFixed(0)} at ${angle.toFixed(2)}`;
          expect(headingAfter(asked, chase, x, y), where).not.toBeCloseTo(
            headingAfter(asked, flee, x, y),
            9,
          );
          dabsTried++;
        }
      }
    }
    expect(dabsTried).toBeGreaterThan(200);
  });
});
