import { describe, expect, it } from "vitest";
import {
  CARCASS_ENERGY_PER_MASS,
  createWorld,
  HEALTH_MASS_EXPONENT,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
} from ".";

describe("The Genome query", () => {
  it("gives what Mass sets for a Genome just as a Boid grown from it has it in a World", () => {
    const genome = {
      sprintRating: ratingOf("sprintRating", 3),
      size: 6,
      toughnessRating: ratingOf("toughnessRating", 0.5),
    };
    const world = createWorld({
      randomSeed: 1,
      width: 400,
      height: 400,
      boids: [{ x: 200, y: 200, headingRadians: 0, genome }],
    });
    const snapshot = world.snapshot();
    const boid = snapshot.boids[0];
    const averages = snapshot.species[0]?.averages;
    const laws = massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...genome });

    // A Boid is born whole, and its lone Species' averages are its own.
    expect(boid?.health).toBe(laws.maxHealth);
    expect(averages?.mass).toBe(laws.mass);
    expect(averages?.energyCapacity).toBe(laws.energyCapacity);
  });
});

describe("Health", () => {
  // So that size protects, and hunting big prey takes a pack (ADR 0018).
  it("a heavier Boid has more Health for its Mass", () => {
    const light = massLawsOf({ ...PLAIN_HERBIVORE_SEED, size: 3 });
    const heavy = massLawsOf({ ...PLAIN_HERBIVORE_SEED, size: 9 });

    expect(heavy.maxHealth / heavy.mass).toBeGreaterThan(light.maxHealth / light.mass);
    expect(heavy.maxHealth / light.maxHealth).toBeCloseTo(
      (heavy.mass / light.mass) ** HEALTH_MASS_EXPONENT,
    );
  });
});

describe("Meat", () => {
  // A coarse ratio, so that a retune has room to move it.
  it("is worth most of the Energy a Mass 1 Boid's Reproduction needs, so hunting pays", () => {
    const { mass, reproductionEnergy } = massLawsOf({
      ...PLAIN_HERBIVORE_SEED,
      toughnessRating: 0,
    });

    expect(mass).toBe(1);
    expect(mass * CARCASS_ENERGY_PER_MASS).toBeGreaterThan(0.8 * reproductionEnergy);
  });
});
