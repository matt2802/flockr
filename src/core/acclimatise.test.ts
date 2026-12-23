import { describe, expect, it } from "vitest";
import {
  CARNIVORE_DIET_THRESHOLD,
  createWorld,
  TEMPLATES,
  TRAIT_BOUNDS,
  type BoidPlacement,
  type Genome,
  type InitialConditions,
  type TemplateChoice,
} from ".";

const RANDOM_SEEDS = [1, 2, 3, 4, 5];

/** Boids of the first Species placed in a row, each with `genome`, so no draw moves them. */
function placedRow(count: number, genome: Partial<Genome>): BoidPlacement[] {
  return Array.from({ length: count }, (_, i) => ({
    x: 20 + i * 15,
    y: 200,
    headingRadians: 0,
    genome,
  }));
}

/** The Seed of a Species created from `template` on the first tick of the World `conditions` make. */
function createdSeed(conditions: InitialConditions, template: TemplateChoice): Genome {
  const world = createWorld(conditions);
  world.submit({ type: "createSpecies", tick: 0, name: "Newcomers", colour: "#ffd166", template });
  world.advance(1);
  const seed = world.snapshot().species.at(-1)?.seed;
  if (!seed) throw new Error("No Species was created");
  return seed;
}

// The Traits a newcomer's Seed takes from the living Boids of its kind.
const ACCLIMATISED_TRAITS = [
  "speed",
  "toughness",
  "sightRange",
  "sightConeWidthRadians",
  "dietAttitude",
] as const;

// Two kinds of evolved herbivore, far from every Template's centre in the acclimatised Traits and in
// size and Bite, which are not among them. Their averages lie between them.
const EVOLVED_HERBIVORE_BITE = 8;
const EVOLVED_HERBIVORES = [
  {
    speed: 3,
    size: 8,
    toughness: 5,
    sightRange: 30,
    sightConeWidthRadians: Math.PI / 3,
    dietAttitude: 1,
  },
  {
    speed: 3.6,
    size: 10,
    toughness: 7,
    sightRange: 40,
    sightConeWidthRadians: Math.PI * (2 / 3),
    dietAttitude: 3,
  },
].map((traits) => ({ ...traits, bite: EVOLVED_HERBIVORE_BITE }));
const EVOLVED_HERBIVORE_AVERAGES = {
  speed: 3.3,
  toughness: 6,
  sightRange: 35,
  sightConeWidthRadians: Math.PI / 2,
  dietAttitude: 2,
};

/**
 * Whether `seed` lies within `template`'s jitter of its centre in every Trait it sets, but Sight's,
 * which the Sight area cap may shrink further.
 */
function withinTemplateJitter(seed: Genome, name: TemplateChoice): boolean {
  const template = TEMPLATES.find((candidate) => candidate.name === name);
  if (!template) throw new Error(`No Template is called ${name}`);
  const capped = new Set(["sightRange", "sightConeWidthRadians"]);
  const centres = Object.entries(template.centre).filter(([trait]) => !capped.has(trait));
  return centres.every(([trait, centre]) => {
    const { min, max } = TRAIT_BOUNDS[trait as keyof Genome];
    const jitter = typeof template.jitter === "number" ? template.jitter : 0;
    return Math.abs(seed[trait as keyof Genome] - centre) <= jitter * (max - min) + 1e-9;
  });
}

describe("a Species created from a Template", () => {
  it.each(RANDOM_SEEDS)(
    "takes the Template's draw as it is when no herbivore lives (Random Seed %i)",
    (randomSeed) => {
      const empty = { randomSeed, width: 400, height: 400 };
      // Only carnivores live: a herbivore's Seed is acclimatised to herbivores alone.
      const carnivoresOnly = {
        ...empty,
        boids: placedRow(10, { diet: 1, speed: 3.5, toughness: 7, dietAttitude: 4 }),
      };

      const seed = createdSeed(empty, "grazer");

      expect(withinTemplateJitter(seed, "grazer")).toBe(true);
      expect(createdSeed(carnivoresOnly, "grazer")).toEqual(seed);
    },
  );
});

describe("an acclimatised Seed", () => {
  const evolvedWorld = (randomSeed: number): InitialConditions => ({
    randomSeed,
    width: 400,
    height: 400,
    boids: [...EVOLVED_HERBIVORES.flatMap((genome) => placedRow(10, genome))],
  });

  it.each(RANDOM_SEEDS)(
    "takes its speed, Toughness, Sight and Diet Attitude from near the living herbivores' averages (Random Seed %i)",
    (randomSeed) => {
      const seed = createdSeed(evolvedWorld(randomSeed), "grazer");

      for (const trait of ACCLIMATISED_TRAITS) {
        const { min, max } = TRAIT_BOUNDS[trait];
        const fromAverage = Math.abs(seed[trait] - EVOLVED_HERBIVORE_AVERAGES[trait]);
        expect(fromAverage).toBeLessThan(0.1 * (max - min));
      }
      // The rest of the Seed is the Template's draw: a grazer's size and Bite, not the evolved
      // herbivores'.
      expect(seed.size).toBeLessThan(7);
      expect(seed.bite).toBeLessThan(EVOLVED_HERBIVORE_BITE - 5);
    },
  );
});

describe("an acclimatised carnivore Seed", () => {
  it.each(RANDOM_SEEDS)(
    "takes its Traits from near the living carnivores', not the herbivores' (Random Seed %i)",
    (randomSeed) => {
      const carnivores = { diet: 1, speed: 3.6, toughness: 6, dietAttitude: 3 };
      const conditions = {
        randomSeed,
        width: 400,
        height: 400,
        boids: [
          ...placedRow(10, { speed: 0.5, toughness: 0, dietAttitude: -5 }),
          ...placedRow(10, carnivores),
        ],
      };

      const seed = createdSeed(conditions, "hunter");

      expect(seed.speed).toBeGreaterThan(3);
      expect(seed.toughness).toBeGreaterThan(5);
      expect(seed.dietAttitude).toBeGreaterThan(2);
    },
  );
});

describe("a newcomer's acclimatised Seed", () => {
  it("is drawn from the Boids living when it is created, not those just removed", () => {
    const run = (removeFirst: boolean) => {
      const world = createWorld({
        randomSeed: 3,
        width: 400,
        height: 400,
        boids: placedRow(10, EVOLVED_HERBIVORES[0] ?? {}),
      });
      world.advance(5);
      if (removeFirst) {
        world.submit({ type: "removeBoids", tick: 5, x: 200, y: 200, radius: 400 });
      }
      world.submit({
        type: "createSpecies",
        tick: 5,
        name: "Late",
        colour: "#ffd166",
        template: "grazer",
      });
      world.advance(1);
      return world.snapshot().species.at(-1)?.seed;
    };

    const intoEmptiedWorld = run(true);

    expect(intoEmptiedWorld && withinTemplateJitter(intoEmptiedWorld, "grazer")).toBe(true);
    expect(run(false)?.speed).toBeGreaterThan(2.5);
  });
});

describe("a Species created from a random Template", () => {
  const kindsDrawn = (template: "randomHerbivore" | "randomCarnivore") =>
    RANDOM_SEEDS.flatMap((randomSeed) =>
      [0, 1, 2, 3].map((extra) =>
        createdSeed({ randomSeed: randomSeed * 10 + extra, width: 400, height: 400 }, template),
      ),
    );

  it("is a herbivore for a random herbivore", () => {
    expect(
      kindsDrawn("randomHerbivore").every((seed) => seed.diet <= CARNIVORE_DIET_THRESHOLD),
    ).toBe(true);
  });

  it("is a carnivore for a random carnivore", () => {
    expect(
      kindsDrawn("randomCarnivore").every((seed) => seed.diet > CARNIVORE_DIET_THRESHOLD),
    ).toBe(true);
  });

  it("replays exactly from the same Random Seed and actions", () => {
    const run = () => {
      const world = createWorld({ randomSeed: 4, width: 400, height: 400, boidCount: 40 });
      world.advance(30);
      world.submit({
        type: "createSpecies",
        tick: 30,
        name: "Late",
        colour: "#ffd166",
        template: "randomHerbivore",
      });
      world.submit({
        type: "spawn",
        tick: 31,
        speciesId: 1,
        x: 200,
        y: 200,
        count: 10,
        radius: 50,
      });
      world.advance(100);
      return world.snapshot();
    };

    expect(run()).toEqual(run());
  });
});
