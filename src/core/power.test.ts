import { describe, expect, it } from "vitest";
import {
  createWorld,
  massLawsOf,
  physiqueOf,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  type BoidPlacement,
  type Genome,
} from ".";

// A roomy walled World with no Food, so a Boid in it only spends Energy.
const roomy = { randomSeed: 1, width: 1000, height: 1000 } as const;

// Sight and Bite Ratings here each price at twice a plain Rating's 25, so a Boid with both
// has Power 150, and neither adds Mass.
const STRONGER = 10 * 2 ** (2 / 3);
const stronger: Partial<Genome> = { sightRating: STRONGER, biteRating: STRONGER };

function boidAt(x: number, y: number, genome: Partial<Genome>): BoidPlacement {
  return { x, y, headingRadians: 0, genome };
}

/** Energy each Boid lost over `ticks` ticks with moving free, in placement order, and its Power. */
function livingOver(genomes: Partial<Genome>[], ticks: number) {
  const world = createWorld({
    ...roomy,
    environment: { movementCost: 0 },
    boids: genomes.map((genome, i) => boidAt(150 + i * 200, 150 + i * 200, genome)),
  });
  const before = world.snapshot().boids.map((boid) => boid.energy);
  world.advance(ticks);
  return world.snapshot().boids.map((boid, i) => ({
    lost: (before[i] ?? NaN) - boid.energy,
    power: boid.power,
  }));
}

describe("Power", () => {
  it("a plain Mass-1 Boid's Digestion is unchanged by Power", () => {
    expect(
      massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 }).digestionEnergyPerTick,
    ).toBeCloseTo(0.1370664, 6);
  });

  it("a Boid's Power is in its snapshot", () => {
    const fifteens: Genome = {
      ...PLAIN_HERBIVORE_SEED,
      speedRating: 15,
      sightRating: 15,
      biteRating: 15,
      toughnessRating: 15,
    };
    const world = createWorld({
      ...roomy,
      boids: [boidAt(200, 200, PLAIN_HERBIVORE_SEED), boidAt(700, 700, fifteens)],
    });
    const [plain, strong] = world.snapshot().boids;

    expect(plain?.power).toBeCloseTo(100, 9);
    expect(strong?.power).toBeCloseTo(physiqueOf(fifteens).power, 9);
    expect(strong?.power).toBeGreaterThan(100);
  });

  it("a Boid of more Power spends more Energy living", () => {
    const [plain, strong] = livingOver([{}, stronger], 60);
    const share = 0.4408;
    const power = strong?.power ?? NaN;

    expect(power).toBeCloseTo(150, 6);
    expect((strong?.lost ?? NaN) / (plain?.lost ?? NaN)).toBeCloseTo(
      1 - share + (share * power) / 100,
      2,
    );
  });

  it("Power's living cost grows with Mass as living does", () => {
    const extraShareOfDigestion = (size: number) => {
      const [twin, strong] = livingOver([{ size }, { size, ...stronger }], 60);
      const digestion = massLawsOf({ ...PLAIN_HERBIVORE_SEED, size }).digestionEnergyPerTick;
      return ((strong?.lost ?? NaN) - (twin?.lost ?? NaN)) / digestion;
    };
    const small = extraShareOfDigestion(2);
    const big = extraShareOfDigestion(8);

    expect(small).toBeGreaterThan(0);
    expect(big / small).toBeCloseTo(1, 6);
  });

  it("the plain carnivore's Power is within 95–105", () => {
    const { power } = physiqueOf(PLAIN_CARNIVORE_SEED);
    expect(power).toBeGreaterThanOrEqual(95);
    expect(power).toBeLessThanOrEqual(105);
  });

  it("the plain carnivore Bites twice as hard as a plain Boid, for less Sight", () => {
    expect(PLAIN_CARNIVORE_SEED.biteRating).toBeCloseTo(ratingOf("biteRating", 2), 9);
    expect(physiqueOf(PLAIN_CARNIVORE_SEED).bite).toBeCloseTo(2, 9);
    expect(PLAIN_CARNIVORE_SEED.sightRating).toBeLessThan(PLAIN_HERBIVORE_SEED.sightRating);
    expect(PLAIN_CARNIVORE_SEED.toughnessRating).toBe(PLAIN_HERBIVORE_SEED.toughnessRating);
  });
});
