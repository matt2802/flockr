import { describe, expect, it } from "vitest";
import {
  CONFIDENCE_HALF_COUNT,
  createWorld,
  CRUISE_SPEED,
  physiqueOf,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  TRAIT_BOUNDS,
  type BoidPlacement,
  type Diet,
  type Genome,
  type InitialConditions,
} from ".";

const EAST = 0;
const HERD = 0;
const OTHERS = 1;

// A roomy walled World where Food never regrows: the Boid and its flockmates as one Species, the
// Boid it chases or flees as another. Each Species takes its Diet from its Boids.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  environment: { foodRegrowthRate: 0, mutationRate: 0 },
} as const;

/** Where the Boid starts, heading east. */
const START = { x: 300, y: 500 };

/**
 * Ten flockmates to either side of the Boid, beyond SEPARATION_RANGE of it and of each other, so
 * none pushes it. They start far enough ahead to stay in its Sight while it sprints past them.
 */
const FLOCKMATE_OFFSETS: readonly (readonly [number, number])[] = [
  [5, 30],
  [5, -30],
  [30, 30],
  [30, -30],
  [5, 55],
  [5, -55],
  [30, 55],
  [30, -55],
  [-20, 45],
  [-20, -45],
];

/**
 * A herbivore that keeps to its own line rather than flocking, with the neutral Hunger threshold
 * and Alarm response, so only Confidence moves it.
 */
function herbivore(extra: Partial<Genome>): Genome {
  return {
    ...PLAIN_HERBIVORE_SEED,
    hungerThreshold: 0,
    alarmResponse: 0,
    confidenceResponse: 0,
    herding: 0,
    ...extra,
  };
}

/** The Boid whose Confidence a test watches: it sees as far as it can. */
function watched(extra: Partial<Genome>): Genome {
  return herbivore({
    sightRating: TRAIT_BOUNDS.sightRating.max,
    ...extra,
  });
}

/** A flockmate of Diet `diet` that cruises east as fast as the Boid does and steers by nothing. */
function flockmate(diet: Diet): Genome {
  return herbivore({ diet });
}

// The Sprint speed of Prey that cruises as fast as a plain carnivore does, so only a chaser that
// sprints gains on it.
const SLOW_SPRINT = ratingOf(
  "sprintRating",
  (physiqueOf(PLAIN_HERBIVORE_SEED).sprintSpeed * CRUISE_SPEED.carnivore) / CRUISE_SPEED.herbivore,
);

// The least a chase closes on that Prey in these tests. A chaser that doesn't see it, or doesn't
// chase it, closes only as far as wander takes it, a small part of one World unit.
const CHASE_CLOSES = 5;

/** Prey the Boid's size that cruises east as fast as a chaser does, and steers by nothing. */
const SIMILAR_PREY: Genome = herbivore({ sprintRating: SLOW_SPRINT });

/** A carnivore twice the Boid's size that all but stands still and chases nothing. */
const LARGER_CARNIVORE: Genome = {
  ...PLAIN_CARNIVORE_SEED,
  size: 2 * PLAIN_HERBIVORE_SEED.size,
  sprintRating: 0,
  smallerAttitude: 0,
  similarAttitude: 0,
  largerAttitude: 0,
  herding: 0,
};

/**
 * The Boid with `genome` at START, the other Boid at `otherOffset` from it, and `flockmateCount`
 * flockmates around it. When it is alone, its flockmates are still there but far out of its Sight,
 * so the World draws the same wander for the Boid either way.
 */
function placements(
  genome: Genome,
  other: Genome,
  otherOffset: readonly [number, number],
  crowd: boolean,
  flockmateCount = FLOCKMATE_OFFSETS.length,
): BoidPlacement[] {
  const boids: BoidPlacement[] = [
    { ...START, headingRadians: EAST, speciesId: HERD, genome },
    {
      x: START.x + otherOffset[0],
      y: START.y + otherOffset[1],
      headingRadians: EAST,
      speciesId: OTHERS,
      genome: other,
    },
  ];
  for (let k = 0; k < flockmateCount; k++) {
    const [dx, dy] = FLOCKMATE_OFFSETS[k] ?? [0, 0];
    boids.push({
      x: START.x + dx,
      y: START.y + dy + (crowd ? 0 : 400),
      headingRadians: EAST,
      speciesId: HERD,
      genome: flockmate(genome.diet),
    });
  }
  return boids;
}

/** Runs the Boids for `ticks` ticks: the Boid's distance from the other at the start and the end, and where it ends. */
function run(boids: BoidPlacement[], ticks: number, extra: Partial<InitialConditions> = {}) {
  const seedOf = (speciesId: number) => {
    const diet = boids.find((boid) => boid.speciesId === speciesId)?.genome?.diet;
    return diet === undefined ? {} : { diet };
  };
  const species = [
    { name: "Herd", colour: "#7fd4ff", seed: seedOf(HERD) },
    { name: "Others", colour: "#ff7f7f", seed: seedOf(OTHERS) },
  ];
  const world = createWorld({ ...roomy, species, ...extra, boids });
  const distance = () => {
    const [self, other] = world.snapshot().boids;
    return Math.hypot((self?.x ?? NaN) - (other?.x ?? NaN), (self?.y ?? NaN) - (other?.y ?? NaN));
  };
  const before = distance();
  world.advance(ticks);
  const [self] = world.snapshot().boids;
  return {
    closed: before - distance(),
    distance: distance(),
    x: self?.x ?? NaN,
    y: self?.y ?? NaN,
    genome: self?.genome,
  };
}

/**
 * A carnivore that chases Boids its size, with the Confidence response given: it cruises slowly and
 * sprints to chase.
 */
function similarChaser(confidenceResponse: number): Genome {
  return watched({ diet: "carnivore", similarAttitude: 1, confidenceResponse });
}

/** The distance a chaser closes on Prey its size 40 ahead in 30 ticks, alone or in a crowd. */
function closedOnSimilarPrey(chaser: Genome, crowd: boolean, flockmateCount?: number): number {
  return run(placements(chaser, SIMILAR_PREY, [40, 0], crowd, flockmateCount), 30).closed;
}

/** A herbivore that flees carnivores, with the Confidence response given. */
function carnivoreFleer(confidenceResponse: number, dietAttitude = -2): Genome {
  return watched({ dietAttitude, confidenceResponse });
}

/** A larger carnivore ahead and to the north of the Boid, in its Sight. */
const CARNIVORE_OFFSET = [20, -35] as const;

/** The Boid's distance from the larger carnivore after 20 ticks, alone or in a crowd. */
function distanceFromCarnivore(fleer: Genome, crowd: boolean): number {
  return run(placements(fleer, LARGER_CARNIVORE, CARNIVORE_OFFSET, crowd), 20).distance;
}

/**
 * The Boid's distance after 20 ticks from a larger carnivore straight ahead, beyond a Food it is
 * drawn to as hard as it flees the carnivore without Confidence, alone or in a crowd.
 */
function distanceFromCarnivoreBeyondFood(
  fleer: Genome,
  crowd: boolean,
  flockmateCount?: number,
): number {
  const world = { foodPatches: [{ x: START.x + 30, y: START.y, radius: 0.01 }] };
  const boids = placements(fleer, LARGER_CARNIVORE, [45, 0], crowd, flockmateCount);
  return run(boids, 20, world).distance;
}

/**
 * A herbivore as drawn to Food as it flees carnivores, with the Confidence response given, so that
 * a small change in its flight decides which wins.
 */
function tornFleer(confidenceResponse: number): Genome {
  return watched({
    dietAttitude: -2,
    confidenceResponse,
    smallFoodAttitude: 2,
    richFoodAttitude: 2,
  });
}

describe("Confidence", () => {
  it("the crowd of these tests is past the half count, so it emboldens a Boid", () => {
    expect(FLOCKMATE_OFFSETS.length).toBeGreaterThan(CONFIDENCE_HALF_COUNT);
  });

  it("a lone Boid with a high Confidence response chases a Boid its size less than one in a crowd does", () => {
    const chaser = similarChaser(1);
    const alone = closedOnSimilarPrey(chaser, false);
    const inCrowd = closedOnSimilarPrey(chaser, true);

    expect(inCrowd).toBeGreaterThan(CHASE_CLOSES);
    expect(alone).toBeLessThan(inCrowd);
  });

  it("leaves its chase of a smaller Boid alone, whatever its Confidence", () => {
    const smallPrey = herbivore({ size: 1, sprintRating: SLOW_SPRINT });
    const chaserOf = (confidenceResponse: number) =>
      watched({ diet: "carnivore", smallerAttitude: 1, confidenceResponse });
    const confident = run(placements(chaserOf(1), smallPrey, [40, 0], false), 30);
    const unmoved = run(placements(chaserOf(0), smallPrey, [40, 0], false), 30);

    expect(confident.closed).toBeGreaterThan(CHASE_CLOSES);
    expect(confident.x).toBeCloseTo(unmoved.x, 9);
    expect(confident.y).toBeCloseTo(unmoved.y, 9);
  });

  it("lets a herd stand its ground: a herbivore that flees carnivores flees a larger one less in a crowd than alone", () => {
    // Without Confidence the Food's pull and the flight cancel. Alone, Confidence strengthens the
    // flight past the Food's pull, and in a crowd weakens it below.
    const fleer = tornFleer(1);
    const alone = distanceFromCarnivoreBeyondFood(fleer, false);
    const inCrowd = distanceFromCarnivoreBeyondFood(fleer, true);

    // By a clear margin: with Confidence off the two still differ by a hair.
    expect(inCrowd).toBeLessThan(alone - 5);
  });

  it("ignores Confidence at a response of 0", () => {
    const chaser = similarChaser(0);
    const alone = closedOnSimilarPrey(chaser, false);
    const inCrowd = closedOnSimilarPrey(chaser, true);

    expect(inCrowd).toBeGreaterThan(CHASE_CLOSES);
    expect(alone).toBeCloseTo(inCrowd, 9);
  });

  it("leaves Attitudes as they are with exactly the half count of flockmates in Sight", () => {
    expect(Number.isInteger(CONFIDENCE_HALF_COUNT)).toBe(true);
    expect(CONFIDENCE_HALF_COUNT).toBeLessThanOrEqual(FLOCKMATE_OFFSETS.length);
    // How much further from the carnivore Confidence leaves it, among `flockmates` flockmates.
    const movedBy = (flockmates: number) =>
      distanceFromCarnivoreBeyondFood(tornFleer(1), true, flockmates) -
      distanceFromCarnivoreBeyondFood(tornFleer(0), true, flockmates);

    expect(movedBy(CONFIDENCE_HALF_COUNT)).toBeCloseTo(0, 9);
    // One flockmate fewer is enough to move it.
    expect(Math.abs(movedBy(CONFIDENCE_HALF_COUNT - 1))).toBeGreaterThan(0.5);
  });

  describe("never flips the sign of an Attitude", () => {
    // Its bound keeps the Confidence response at most 1, so Confidence can scale an Attitude
    // anywhere from nothing to double, never past nothing into its opposite.
    it("bounds the Confidence response at 1", () => {
      expect(TRAIT_BOUNDS.confidenceResponse.max).toBe(1);
      const asked = run(placements(similarChaser(5), SIMILAR_PREY, [40, 0], false), 1);

      expect(asked.genome?.confidenceResponse).toBe(TRAIT_BOUNDS.confidenceResponse.max);
    });

    it("at most cancels a lone Boid's chase of a Boid its size, never turning it to flight", () => {
      // A chaser asking for more than the bound, alone: it goes exactly where one that ignores the
      // Prey goes.
      const strongest = run(placements(similarChaser(5), SIMILAR_PREY, [40, 0], false), 30);
      const ignoring = run(
        placements(watched({ diet: "carnivore" }), SIMILAR_PREY, [40, 0], false),
        30,
      );

      expect(strongest.x).toBeCloseTo(ignoring.x, 9);
      expect(strongest.y).toBeCloseTo(ignoring.y, 9);
    });

    it("never turns a crowded Boid's flight from a larger one into a chase", () => {
      // A herbivore asking for more than the bound, in a crowd: it still ends further from the
      // carnivore than one that ignores carnivores.
      const strongest = distanceFromCarnivore(carnivoreFleer(5), true);
      const ignoring = distanceFromCarnivore(carnivoreFleer(5, 0), true);

      expect(strongest).toBeGreaterThan(ignoring);
    });
  });
});
