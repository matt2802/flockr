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
      sprintRating: 15,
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

  it("leaves Feeding style outside Power", () => {
    const drinker = { ...PLAIN_CARNIVORE_SEED, feedingStyle: 0 };
    const killer = { ...PLAIN_CARNIVORE_SEED, feedingStyle: 1 };

    expect(physiqueOf(drinker).power).toBeCloseTo(physiqueOf(killer).power, 9);
  });

  it("a Boid of more Power spends more Energy living", () => {
    // Without Toughness, so Mass 1, where Power's share is the same at any POWER_MASS_EXPONENT.
    const [plain, strong] = livingOver(
      [{ toughnessRating: 0 }, { toughnessRating: 0, ...stronger }],
      60,
    );
    const share = 0.4408;
    const powerOf = (boid?: { power: number }) => boid?.power ?? NaN;
    const costOf = (boid?: { power: number }) => 1 - share + (share * powerOf(boid)) / 100;

    expect(powerOf(strong)).toBeGreaterThan(powerOf(plain));
    expect((strong?.lost ?? NaN) / (plain?.lost ?? NaN)).toBeCloseTo(
      costOf(strong) / costOf(plain),
      2,
    );
  });

  it("charges a small Boid the same Energy for Power as a big one, since Power buys the same speed and Sight at any size", () => {
    // Power 150 against Power 100 costs the same extra Energy per tick at Mass 1/4 as at Mass 1.
    const [smallPlain, smallStrong, bigPlain, bigStrong] = livingOver(
      [
        { size: 2, toughnessRating: 0 },
        { size: 2, toughnessRating: 0, ...stronger },
        { toughnessRating: 0 },
        { toughnessRating: 0, ...stronger },
      ],
      100,
    );
    const smallExtra = (smallStrong?.lost ?? NaN) - (smallPlain?.lost ?? NaN);
    const bigExtra = (bigStrong?.lost ?? NaN) - (bigPlain?.lost ?? NaN);
    expect(smallExtra).toBeGreaterThan(0);
    expect(smallExtra / bigExtra).toBeCloseTo(1, 2);
  });

  it("keeps a Boid of Power 0 at the smallest size paying a positive, finite living cost", () => {
    const zeros = {
      size: 1,
      sprintRating: 0,
      sightRating: 0,
      biteRating: 0,
      toughnessRating: 0,
      staminaRating: 0,
    };
    const [tiny] = livingOver([zeros], 50);
    expect(tiny?.power).toBe(0);
    expect(Number.isFinite(tiny?.lost)).toBe(true);
    expect(tiny?.lost ?? 0).toBeGreaterThan(0);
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
