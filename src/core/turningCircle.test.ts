import { describe, expect, it } from "vitest";
import { hardestTurn, sightOf } from "../../tests/seamHelpers";
import {
  createWorld,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  type BoidPlacement,
  type Genome,
} from ".";

const speed = (quantity: number) => ratingOf("sprintRating", quantity);
const toughness = (quantity: number) => ratingOf("toughnessRating", quantity);

const EAST = 0;

// Fast and heavy: its Turning Circle is several times a light, slow Boid's.
const CHASER_SPEED = 2;
const CHASER_SIZE = 8;
// Chases any Boid that looks carnivorous; Bites nothing, so neither is wounded.
const CHASER: Partial<Genome> = {
  sprintRating: speed(CHASER_SPEED),
  hungerThreshold: 0,
  size: CHASER_SIZE,
  toughnessRating: 0,
  diet: "carnivore",
  dietAttitude: 5,
  biteRating: 0,
  ...sightOf(50),
};
// Looks carnivorous, so the chaser chases it, and flees anything that does, so it flees the chaser.
const QUARRY: Partial<Genome> = {
  toughnessRating: 0,
  diet: "carnivore",
  dietAttitude: -5,
  biteRating: 0,
  ...sightOf(50),
};

/**
 * How many of `ticks` ticks the chaser spends touching a Boid grown from `quarry`. They start out
 * of touch, the quarry to the chaser's right and heading off at an angle to it, so each sees the
 * other and has to turn: the chaser onto its quarry, and the quarry away. They are in an open,
 * wrapping World where nothing else can make either of them turn.
 */
function ticksCaught(quarry: Partial<Genome>, randomSeed: number, ticks = 300): number {
  const side = 1000;
  // As much Energy as a Boid can have short of reproducing, so both live the whole chase as they are:
  // a small quarry has little, so the chase is kept short enough for it.
  const fed = (genome: Partial<Genome>): Partial<BoidPlacement> => ({
    genome,
    energy:
      0.99 *
      massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0, ...genome }).reproductionEnergy,
  });
  // The shorter way round along one axis of the wrapping World.
  const across = (offset: number) => Math.min(Math.abs(offset), side - Math.abs(offset));
  const world = createWorld({
    randomSeed,
    width: side,
    height: side,
    wraparound: true,
    // Moving is free, so the chase can't wear out either of them.
    environment: { movementCost: 0 },
    species: [
      { name: "Chasers", colour: "#ff7f7f", seed: { diet: "carnivore" } },
      { name: "Quarry", colour: "#7fd4ff", seed: { diet: "carnivore" } },
    ],
    boids: [
      { x: 500, y: 480, headingRadians: EAST, speciesId: 0, ...fed(CHASER) },
      {
        x: 500,
        y: 500,
        headingRadians: Math.PI / 4,
        speciesId: 1,
        ...fed({ ...QUARRY, ...quarry }),
      },
    ],
  });
  let caught = 0;
  for (let tick = 0; tick < ticks; tick++) {
    world.advance(1);
    const [chaser, prey] = world.snapshot().boids;
    if (!chaser || !prey) throw new Error("a Boid died during the chase");
    const touching = chaser.genome.size + prey.genome.size;
    if (Math.hypot(across(chaser.x - prey.x), across(chaser.y - prey.y)) <= touching) caught++;
  }
  return caught;
}

describe("the Turning Circle", () => {
  it.each([1, 2, 3])(
    "lets a slow, light Boid escape a fast, heavy chaser by turning, but not one of its own Mass and speed, at Random Seed %i",
    (randomSeed) => {
      // The light quarry turns away inside the chaser's Turning Circle, so the chaser, though
      // faster, swings wide and never touches it.
      expect(ticksCaught({ sprintRating: speed(1.2), size: 2 }, randomSeed)).toBe(0);
      // A quarry as heavy and fast as the chaser can neither outrun it nor turn tighter than it.
      const even = { sprintRating: speed(CHASER_SPEED), size: CHASER_SIZE };
      expect(ticksCaught(even, randomSeed)).toBeGreaterThan(100);
    },
  );

  it("is wider for a tougher Boid of the same size", () => {
    const tender = hardestTurn({ size: 4, toughnessRating: 0 });
    const tough = hardestTurn({ size: 4, toughnessRating: 20 });

    expect(tough).toBeGreaterThan(0);
    expect(tough).toBeLessThan(tender);
  });

  it("is the one the core's exported Mass and Turning Circle say, for any Genome", () => {
    for (const genome of [
      { sprintRating: speed(0.5), size: 2, toughnessRating: 0 },
      { sprintRating: speed(1.5), size: 4, toughnessRating: 0 },
      { sprintRating: speed(3), size: 12, toughnessRating: toughness(5) },
    ]) {
      expect(hardestTurn(genome)).toBeCloseTo(
        massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...genome }).maxTurnRadiansPerTick,
        10,
      );
    }
  });
});

describe("Mass", () => {
  // A default Seed's speed and size with no Toughness, but for those `genome` changes.
  const physical = (genome: Partial<Genome>) => ({
    ...PLAIN_HERBIVORE_SEED,
    toughnessRating: 0,
    ...genome,
  });
  const massOf = (genome: Partial<Genome>) => massLawsOf(physical(genome)).mass;
  const turningCircleRadiusOf = (genome: Partial<Genome>) =>
    massLawsOf(physical(genome)).turningCircleRadius;

  it("grows with size, and with Toughness at the same size", () => {
    expect(massOf({ size: 8 })).toBeGreaterThan(massOf({ size: 4 }));
    expect(massOf({ size: 4, toughnessRating: toughness(5) })).toBeGreaterThan(
      massOf({ size: 4, toughnessRating: 0 }),
    );
  });

  it("widens the Turning Circle, as speed does", () => {
    expect(turningCircleRadiusOf({ size: 8 })).toBeGreaterThan(turningCircleRadiusOf({ size: 4 }));
    expect(turningCircleRadiusOf({ toughnessRating: toughness(5) })).toBeGreaterThan(
      turningCircleRadiusOf({ toughnessRating: 0 }),
    );
    expect(turningCircleRadiusOf({ sprintRating: speed(3) })).toBeGreaterThan(
      turningCircleRadiusOf({ sprintRating: speed(1) }),
    );
  });
});
