import { describe, expect, it } from "vitest";
import { PLAIN_HERBIVORE_SEED, RATING_NAMES, physiqueOf, ratingOf, type RatingTraits } from ".";

const PLAIN_SHAPE = 7 / 11;
const plain: RatingTraits = {
  sprintRating: 10,
  sightRating: 10,
  biteRating: 10,
  toughnessRating: 10,
  staminaRating: 10,
  sightShape: PLAIN_SHAPE,
};

describe("the Rating maths", () => {
  it("every Rating at 10 gives a plain Boid's physique and a Power of 100", () => {
    const p = physiqueOf(plain);
    expect(p.sprintSpeed).toBeCloseTo(1.5, 9);
    expect(p.sightRange).toBeCloseTo(50, 9);
    expect(p.sightConeWidthRadians).toBeCloseTo((4 * Math.PI) / 3, 9);
    expect(p.bite).toBeCloseTo(1, 9);
    expect(p.toughness).toBeCloseTo(1, 9);
    expect(p.power).toBeCloseTo(100, 9);
  });

  it("prices five Ratings, each a fifth of a plain Boid's Power of 100", () => {
    expect(physiqueOf(PLAIN_HERBIVORE_SEED).power).toBeCloseTo(100, 9);
    expect(physiqueOf({ ...PLAIN_HERBIVORE_SEED, staminaRating: 0 }).power).toBeCloseTo(80, 9);
  });

  it("gives a deeper Stamina pool for a higher Stamina Rating, a plain Boid's at 10", () => {
    const poolAt = (r: number) => physiqueOf({ ...plain, staminaRating: r }).staminaTicks;
    expect(poolAt(0)).toBeLessThan(poolAt(10));
    expect(poolAt(10)).toBeLessThan(poolAt(20));
    expect(ratingOf("staminaRating", poolAt(10))).toBeCloseTo(10, 9);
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
        sightRating: (p.sightRange ** 2 * p.sightConeWidthRadians) / 2,
        biteRating: p.bite,
        toughnessRating: p.toughness,
        staminaRating: p.staminaTicks,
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

  it("a wider Sight shape sees wider and nearer at the same Sight Rating", () => {
    const wide = physiqueOf({ ...plain, sightShape: 0.9 });
    const narrow = physiqueOf({ ...plain, sightShape: 0.3 });
    expect(wide.sightConeWidthRadians).toBeGreaterThan(narrow.sightConeWidthRadians);
    expect(wide.sightRange).toBeLessThan(narrow.sightRange);
    const area = (p: typeof wide) => (p.sightRange ** 2 * p.sightConeWidthRadians) / 2;
    expect(area(wide)).toBeCloseTo(area(narrow), 9);
  });

  it("Sight at its extremes stays within its bounds", () => {
    for (const sightRating of [0, 20]) {
      for (const sightShape of [0, 1]) {
        const p = physiqueOf({ ...plain, sightRating, sightShape });
        expect(Number.isFinite(p.sightRange)).toBe(true);
        expect(p.sightRange).toBeGreaterThanOrEqual(10);
        expect(p.sightRange).toBeLessThanOrEqual(150);
        expect(p.sightConeWidthRadians).toBeGreaterThanOrEqual(Math.PI / 6 - 1e-12);
        expect(p.sightConeWidthRadians).toBeLessThanOrEqual(Math.PI * 2 + 1e-12);
      }
    }
  });
});
