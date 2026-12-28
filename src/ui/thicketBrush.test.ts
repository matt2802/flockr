import { describe, expect, it } from "vitest";
import { createWorld, TRAIT_BOUNDS, type BoidSnapshot, type Genome } from "../core";
import { TOOLS } from "./tools";

const EAST = 0;
const watcher = { x: 500, y: 500, headingRadians: EAST };
const DAB_RADIUS = TOOLS.paintThicket.brushRadius;

/**
 * The Sights the watcher is asked for, from the least to the most Sight Rating and from the
 * narrowest to the widest Sight shape, each read back from a snapshot as the range and cone they
 * give.
 */
const SIGHTS_ASKED: readonly Partial<Genome>[] = [0, 10, 20].flatMap((sightRating) =>
  [0, 0.5, 1].map((sightShape) => ({ sightRating, sightShape })),
);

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

/** The Sight the World gives a watcher asked for `asked`. */
function sightGiven(
  asked: Partial<Genome>,
): Pick<BoidSnapshot, "sightRange" | "sightConeWidthRadians"> {
  const world = createWorld({
    randomSeed: 1,
    width: 1000,
    height: 1000,
    boids: [{ ...watcher, genome: asked }],
  });
  const boid = world.snapshot().boids[0];
  if (!boid) throw new Error("The watcher is missing");
  return { sightRange: boid.sightRange, sightConeWidthRadians: boid.sightConeWidthRadians };
}

describe("The Thicket brush", () => {
  it("paints a dab a Boid notices anywhere in its Sight, at any Sight Rating and Sight shape", () => {
    const { min: flee, max: chase } = TRAIT_BOUNDS.thicketAttitude;
    let dabsTried = 0;
    for (const asked of SIGHTS_ASKED) {
      const sight = sightGiven(asked);
      const halfCone = sight.sightConeWidthRadians / 2;
      // Dabs that leave the watcher in open ground, out to the edge of its Sight.
      const nearest = DAB_RADIUS + 3;
      for (let d = 0; d <= 8; d++) {
        const distance = nearest + ((sight.sightRange - nearest) * d) / 8;
        for (let a = -12; a <= 12; a++) {
          const angle = (halfCone * a) / 12;
          const x = watcher.x + Math.cos(angle) * distance;
          const y = watcher.y + Math.sin(angle) * distance;
          // A Boid that notices the dab is steered by it, towards it when chasing Thicket and
          // away when fleeing it, so the two turn it differently; one that misses it isn't.
          const where = `Sight ${sight.sightRange.toFixed(0)} wide ${halfCone.toFixed(2)}, dab ${distance.toFixed(0)} at ${angle.toFixed(2)}`;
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
