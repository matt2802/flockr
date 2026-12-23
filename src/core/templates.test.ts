import { describe, expect, it } from "vitest";
import {
  CARNIVORE_DIET_THRESHOLD,
  createWorld,
  TEMPLATES,
  TRAIT_BOUNDS,
  TRAIT_NAMES,
  type Genome,
  type TemplateChoice,
} from ".";

/**
 * The Seeds of `count` Species created from `template`, one after another, in a World with no
 * living Boid, so that acclimatising leaves each as the Template drew it.
 */
function seedsDrawn(template: TemplateChoice, count: number, randomSeed = 1): Genome[] {
  const world = createWorld({ randomSeed, width: 400, height: 400 });
  for (let i = 0; i < count; i++) {
    world.submit({
      type: "createSpecies",
      tick: 0,
      name: `Drawn ${i}`,
      colour: "#ffd166",
      template,
    });
  }
  world.advance(1);
  // The World's own first Species is the default one; the rest were drawn.
  return world
    .snapshot()
    .species.slice(1)
    .map((species) => species.seed);
}

function withinTraitBounds(seed: Genome): boolean {
  return TRAIT_NAMES.every(
    (name) => seed[name] >= TRAIT_BOUNDS[name].min && seed[name] <= TRAIT_BOUNDS[name].max,
  );
}

describe("a Template", () => {
  it.each(TEMPLATES.map(({ name }) => name))(
    "%s gives a fresh Seed within Trait bounds on every draw",
    (name) => {
      const [first, second] = seedsDrawn(name, 2);

      expect(first).toBeDefined();
      expect(first).not.toEqual(second);
      expect(first && withinTraitBounds(first)).toBe(true);
      expect(second && withinTraitBounds(second)).toBe(true);
    },
  );
});

describe("every Seed a Template gives", () => {
  const draws = (name: TemplateChoice) => seedsDrawn(name, 200, 7);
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

  it.each(TEMPLATES.map(({ name }) => name))(
    "ignores Thicket, for a %s, so that evolution finds what Thicket is good for",
    (name) => {
      for (const seed of draws(name)) expect(seed.thicketAttitude).toBe(0);
    },
  );

  it("is a carnivore that chases Carcasses more than Boids, for a scavenger", () => {
    for (const seed of draws("scavenger")) {
      expect(herbivorous(seed)).toBe(false);
      expect(seed.carcassAttitude).toBeGreaterThan(Math.abs(seed.sizeAttitude));
    }
  });
});
