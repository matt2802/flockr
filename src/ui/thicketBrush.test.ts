import { describe, expect, it } from "vitest";
import { createWorld, TRAIT_BOUNDS, type Genome } from "../core";
import { TOOLS } from "./tools";

const EAST = 0;
const watcher = { x: 500, y: 500, headingRadians: EAST };
const DAB_RADIUS = TOOLS.paintThicket.brushRadius;

/**
 * The Sights the watcher is asked for, at the far end of the Sight area each could be: the World
 * cuts any over the Sight area cap down to one it allows, so each is read back from a snapshot.
 * They run from the widest cone at its longest range to the longest range at its widest cone.
 */
const SIGHTS_ASKED: readonly Partial<Genome>[] = [
  { sightRange: 40, sightConeWidthRadians: 2 * Math.PI },
  { sightRange: 50, sightConeWidthRadians: 2 * Math.PI },
  { sightRange: 75, sightConeWidthRadians: 2 * Math.PI },
  { sightRange: 100, sightConeWidthRadians: 2 * Math.PI },
  { sightRange: TRAIT_BOUNDS.sightRange.max, sightConeWidthRadians: 1 },
  { sightRange: TRAIT_BOUNDS.sightRange.max, sightConeWidthRadians: 2 * Math.PI },
];

/** The watcher's heading after one tick with one dab of the Thicket brush at (x, y). */
function headingAfter(sight: Partial<Genome>, thicketAttitude: number, x: number, y: number) {
  const world = createWorld({
    randomSeed: 1,
    width: 1000,
    height: 1000,
    boids: [{ ...watcher, genome: { ...sight, foodAttitude: 0, thicketAttitude } }],
  });
  const dab = TOOLS.paintThicket.act({ x, y, tick: 0, speciesId: undefined, foodRichness: 1 });
  world.submit(dab);
  world.advance(1);
  return world.snapshot().boids[0]?.headingRadians ?? NaN;
}

/** The Sight the World gives a watcher asked for `asked`. */
function sightGiven(asked: Partial<Genome>): Pick<Genome, "sightRange" | "sightConeWidthRadians"> {
  const world = createWorld({
    randomSeed: 1,
    width: 1000,
    height: 1000,
    boids: [{ ...watcher, genome: asked }],
  });
  const genome = world.snapshot().boids[0]?.genome;
  if (!genome) throw new Error("The watcher is missing");
  return { sightRange: genome.sightRange, sightConeWidthRadians: genome.sightConeWidthRadians };
}

describe("The Thicket brush", () => {
  it("paints a dab a Boid notices anywhere in its Sight, at any Sight the Sight area allows", () => {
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
          expect(headingAfter(sight, chase, x, y), where).not.toBeCloseTo(
            headingAfter(sight, flee, x, y),
            9,
          );
          dabsTried++;
        }
      }
    }
    expect(dabsTried).toBeGreaterThan(200);
  });
});
