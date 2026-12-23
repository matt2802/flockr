import { describe, expect, it } from "vitest";
import {
  CARNIVORE_DIET_THRESHOLD,
  seedFrom,
  templateNamed,
  TEMPLATES,
  TRAIT_BOUNDS,
  TRAIT_NAMES,
  type Genome,
  type TemplateName,
} from ".";

/** A small seeded generator for the tests, so every draw replays. */
function seededRandom(randomSeed: number): () => number {
  let last = randomSeed;
  return () => {
    last = (last * 1103515245 + 12345) % 2147483648;
    return last / 2147483648;
  };
}

function withinTraitBounds(seed: Genome): boolean {
  return TRAIT_NAMES.every(
    (name) => seed[name] >= TRAIT_BOUNDS[name].min && seed[name] <= TRAIT_BOUNDS[name].max,
  );
}

describe("a Template", () => {
  it.each(TEMPLATES.map((template) => [template.name, template] as const))(
    "%s gives a fresh Seed within Trait bounds on every draw",
    (_name, template) => {
      const random = seededRandom(1);
      const first = seedFrom(template, random);
      const second = seedFrom(template, random);

      expect(first).not.toEqual(second);
      expect(withinTraitBounds(first)).toBe(true);
      expect(withinTraitBounds(second)).toBe(true);
    },
  );
});

describe("every Seed a Template gives", () => {
  const draws = (name: TemplateName) => {
    const random = seededRandom(7);
    return Array.from({ length: 200 }, () => seedFrom(templateNamed(name), random));
  };
  const herbivorous = (seed: Genome) => seed.diet <= CARNIVORE_DIET_THRESHOLD;

  it("is a herbivore that chases Food and flees carnivores, for a grazer or a darter", () => {
    for (const seed of [...draws("grazer"), ...draws("darter")]) {
      expect(herbivorous(seed)).toBe(true);
      expect(seed.foodAttitude).toBeGreaterThan(0);
      expect(seed.dietAttitude).toBeLessThan(0);
    }
  });

  it("is smaller and faster for a darter than for a grazer, on average", () => {
    const average = (seeds: Genome[], name: "size" | "speed") =>
      seeds.reduce((sum, seed) => sum + seed[name], 0) / seeds.length;

    expect(average(draws("darter"), "size")).toBeLessThan(average(draws("grazer"), "size"));
    expect(average(draws("darter"), "speed")).toBeGreaterThan(average(draws("grazer"), "speed"));
  });

  it("is a carnivore that chases smaller Boids, for a hunter", () => {
    for (const seed of draws("hunter")) {
      expect(herbivorous(seed)).toBe(false);
      expect(seed.sizeAttitude).toBeLessThan(0);
    }
  });

  it("is a carnivore that chases Carcasses more than Boids, for a scavenger", () => {
    for (const seed of draws("scavenger")) {
      expect(herbivorous(seed)).toBe(false);
      expect(seed.carcassAttitude).toBeGreaterThan(Math.abs(seed.sizeAttitude));
    }
  });
});
