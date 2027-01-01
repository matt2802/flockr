import { describe, expect, it } from "vitest";
import {
  PLAIN_HERBIVORE_SEED,
  RATING_NAMES,
  SIGHT_CONE_RADIANS,
  STAMINA_POWER,
  physiqueOf,
  ratingOf,
  type RatingTraits,
} from ".";

const plain: RatingTraits = {
  sprintRating: 10,
  sightRating: 10,
  biteRating: 10,
  toughnessRating: 10,
};

describe("the Rating maths", () => {
  it("every Rating at 10 gives a plain Boid's physique and a Power of 100", () => {
    const p = physiqueOf(plain);
    expect(p.sprintSpeed).toBeCloseTo(1.5, 9);
    expect(p.sightRange).toBeCloseTo(50, 9);
    expect(p.bite).toBeCloseTo(1, 9);
    expect(p.toughness).toBeCloseTo(1, 9);
    expect(p.power).toBeCloseTo(100, 9);
  });

  it("a plain Boid's Power is 100, a fifth of it charged to every Boid alike", () => {
    expect(physiqueOf(PLAIN_HERBIVORE_SEED).power).toBeCloseTo(100, 9);
    const none = { sprintRating: 0, sightRating: 0, biteRating: 0, toughnessRating: 0 };
    expect(physiqueOf({ ...PLAIN_HERBIVORE_SEED, ...none }).power).toBeCloseTo(STAMINA_POWER, 9);
    expect(STAMINA_POWER).toBeCloseTo(100 / 5, 9);
  });

  it("the four Ratings share the rest of a plain Boid's Power evenly", () => {
    expect(RATING_NAMES).toHaveLength(4);
    for (const name of RATING_NAMES) {
      expect(physiqueOf({ ...plain, [name]: 0 }).power, name).toBeCloseTo(80, 9);
    }
  });

  it("each point of a Rating costs more Power than the last", () => {
    const powerAt = (r: number) => physiqueOf({ ...plain, sprintRating: r }).power;
    let previous = powerAt(1) - powerAt(0);
    for (let r = 1; r < 20; r++) {
      const extra = powerAt(r + 1) - powerAt(r);
      expect(extra).toBeGreaterThan(previous);
      previous = extra;
    }
  });

  it("ratingOf inverts each Rating's mapping", () => {
    const quantityAt = (name: (typeof RATING_NAMES)[number], r: number) => {
      const p = physiqueOf({ ...plain, [name]: r });
      return {
        sprintRating: p.sprintSpeed,
        sightRating: (p.sightRange ** 2 * SIGHT_CONE_RADIANS) / 2,
        biteRating: p.bite,
        toughnessRating: p.toughness,
      }[name];
    };
    for (const name of RATING_NAMES) {
      for (const r of [0, 3, 10, 17, 20]) {
        expect(ratingOf(name, quantityAt(name, r))).toBeCloseTo(r, 9);
      }
    }
  });

  it("ratingOf clamps a quantity beyond what Ratings 0 to 20 can give", () => {
    expect(ratingOf("biteRating", 100)).toBe(20);
    expect(ratingOf("sprintRating", 0)).toBe(0);
  });
});
