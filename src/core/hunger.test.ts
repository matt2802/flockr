import { describe, expect, it } from "vitest";
import {
  createWorld,
  massLawsOf,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  type BoidPlacement,
  type BoidSnapshot,
  type Genome,
} from ".";

const EAST = 0;
const PREY = 0;
const HUNTERS = 1;

// A roomy walled World where Food never regrows, with Prey and Hunters as two Species.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  environment: { foodRegrowthRate: 0, mutationRate: 0 },
  species: [
    { name: "Prey", colour: "#7fd4ff" },
    { name: "Hunters", colour: "#ff7f7f", seed: { diet: "carnivore" } },
  ],
} as const;

// Ignores Alarm and Confidence, so only the Hunger threshold a test sets is at work.
const UNMOVED: Partial<Genome> = { alarmResponse: 0, confidenceResponse: 0 };

/** The Energy a Boid of `genome` needs to reproduce. */
function reproductionEnergyOf(genome: Genome): number {
  return massLawsOf(genome).reproductionEnergy;
}

/** A carnivore with the Hunger threshold given, that chases the smaller Boids in its Sight. */
function hunterGenome(hungerThreshold: number): Genome {
  return { ...PLAIN_CARNIVORE_SEED, ...UNMOVED, hungerThreshold, toughnessRating: 0 };
}

/** A Boid that all but stands still, with nothing to chase. */
const PREY_GENOME: Genome = {
  ...PLAIN_HERBIVORE_SEED,
  ...UNMOVED,
  size: 2,
  sprintRating: 0,
  toughnessRating: 0,
};

// How far ahead of the hunter its Prey starts: inside a plain carnivore's Sight.
const PREY_GAP = 40;

/** A hunter at (300, 500) with `energyShare` of its reproduction Energy, and Prey `gap` ahead of it. */
function huntFrom(
  genome: Genome,
  energyShare: number,
  gap = PREY_GAP,
): { hunter: BoidPlacement; prey: BoidPlacement } {
  return {
    hunter: {
      x: 300,
      y: 500,
      headingRadians: EAST,
      speciesId: HUNTERS,
      genome,
      energy: energyShare * reproductionEnergyOf(genome),
    },
    prey: {
      x: 300 + gap,
      y: 500,
      headingRadians: EAST,
      speciesId: PREY,
      genome: PREY_GENOME,
    },
  };
}

/** What the hunter does over `ticks` ticks of chasing its Prey: where it ends, and whether it sprinted. */
function chase(genome: Genome, energyShare: number, ticks = 30) {
  const { hunter, prey } = huntFrom(genome, energyShare);
  const world = createWorld({ ...roomy, boids: [hunter, prey] });
  let sprinted = false;
  for (let t = 0; t < ticks; t++) {
    world.advance(1);
    sprinted ||= world.snapshot().boids[0]?.sprinting === true;
  }
  const [self] = world.snapshot().boids;
  return { x: self?.x ?? NaN, y: self?.y ?? NaN, sprinted };
}

describe("Hunger", () => {
  it("counts the Energy in the Gut: 0 at the Energy Reproduction needs, 1 with both empty", () => {
    const genome: Genome = { ...PLAIN_HERBIVORE_SEED, ...UNMOVED, toughnessRating: 0 };
    const world = createWorld({
      ...roomy,
      foodPatches: [{ x: 500, y: 500, radius: 0.01 }],
      boids: [{ x: 500, y: 500, headingRadians: EAST, genome, energy: 10 }],
    });
    const hungerOf = (boid: BoidSnapshot | undefined) => boid?.hunger ?? NaN;
    const before = world.snapshot().boids[0];
    expect(before?.gut).toBe(0);
    world.advance(1);
    const after = world.snapshot().boids[0];

    const reproductionEnergy = reproductionEnergyOf(genome);
    expect(after?.gut).toBeGreaterThan(0);
    expect(hungerOf(after)).toBeCloseTo(
      1 - ((after?.energy ?? NaN) + (after?.gut ?? NaN)) / reproductionEnergy,
      9,
    );
    expect(hungerOf(before)).toBeCloseTo(1 - 10 / reproductionEnergy, 9);
    expect(hungerOf(after)).toBeLessThan(hungerOf(before));
    // The Mouthful's Energy over the reproduction Energy, less a tick's living cost.
    expect(hungerOf(before) - hungerOf(after)).toBeLessThan(
      (after?.gut ?? NaN) / reproductionEnergy + 0.01,
    );
  });

  it("a fed hunter doesn't go looking for Prey, and a hungry one does", () => {
    const genome = hunterGenome(0.5);
    const fed = chase(genome, 0.99);
    const hungry = chase(genome, 0.2);

    expect(300 + PREY_GAP - hungry.x).toBeLessThan(300 + PREY_GAP - fed.x);
    expect(hungry.sprinted).toBe(true);
    expect(fed.sprinted).toBe(false);
  });

  it("a Hunger threshold of 0 never fades a chase", () => {
    const genome = hunterGenome(0);
    const fed = chase(genome, 0.99);
    const hungry = chase(genome, 0.2);

    expect(fed.x).toBeCloseTo(hungry.x, 9);
    expect(fed.y).toBeCloseTo(hungry.y, 9);
    expect(fed.sprinted).toBe(true);
  });

  it("a fed grazer standing on Food keeps eating", () => {
    const genome: Genome = {
      ...PLAIN_HERBIVORE_SEED,
      ...UNMOVED,
      hungerThreshold: 0.9,
      toughnessRating: 0,
    };
    const world = createWorld({
      ...roomy,
      foodPatches: [{ x: 500, y: 500, radius: 0.01 }],
      boids: [
        {
          x: 500,
          y: 500,
          headingRadians: EAST,
          genome,
          energy: 0.95 * reproductionEnergyOf(genome),
        },
      ],
    });
    world.advance(1);

    expect(world.snapshot().boids[0]?.gutFill).toBeGreaterThan(0);
  });

  it("a fed hunter that touches Prey still Bites it", () => {
    const { hunter, prey } = huntFrom(hunterGenome(0.9), 0.99, 1);
    const world = createWorld({ ...roomy, boids: [hunter, prey] });
    world.advance(1);

    expect(world.snapshot().tallies.bites).toBeGreaterThan(0);
  });

  it("never weakens a flight", () => {
    // A herbivore that meets a carnivore just ahead of it, in its Sight, with the Energy and the
    // Diet Attitude given: where it ends, how far from the carnivore, and whether it sprinted.
    function meeting(energyShare: number, dietAttitude: number) {
      const genome: Genome = {
        ...PLAIN_HERBIVORE_SEED,
        ...UNMOVED,
        hungerThreshold: 0.9,
        dietAttitude,
        toughnessRating: 0,
      };
      const hunter: BoidPlacement = {
        x: 530,
        y: 500,
        headingRadians: EAST,
        speciesId: HUNTERS,
        genome: { ...hunterGenome(0), sprintRating: 0 },
      };
      const grazer: BoidPlacement = {
        x: 500,
        y: 500,
        headingRadians: EAST,
        speciesId: PREY,
        genome,
        energy: energyShare * reproductionEnergyOf(genome),
      };
      const world = createWorld({ ...roomy, boids: [grazer, hunter] });
      let sprinted = false;
      for (let t = 0; t < 30; t++) {
        world.advance(1);
        sprinted ||= world.snapshot().boids[0]?.sprinting === true;
      }
      const [self, other] = world.snapshot().boids;
      if (!self || !other) throw new Error("a Boid died");
      const distance = Math.hypot(self.x - other.x, self.y - other.y);
      return { x: self.x, y: self.y, distance, sprinted };
    }
    const fed = meeting(0.99, -2);
    const hungry = meeting(0.2, -2);
    const unafraid = meeting(0.99, 0);

    expect(fed.x).toBeCloseTo(hungry.x, 9);
    expect(fed.y).toBeCloseTo(hungry.y, 9);
    // It did flee: it sprinted, and ended well clear of where one that ignores carnivores does.
    expect(fed.sprinted).toBe(true);
    expect(fed.distance).toBeGreaterThan(unafraid.distance + 20);
  });
});
