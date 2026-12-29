import { describe, expect, it } from "vitest";
import {
  CARNIVORE_DIET_THRESHOLD,
  createWorld,
  NEWCOMER_JITTER,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  physiqueOf,
  TRAIT_BOUNDS,
  TRAIT_NAMES,
  type Genome,
  type NewcomerKind,
} from ".";

const conditions = { width: 400, height: 300, boidCount: 30 };

/** The Seeds of the Newcomers created in a World, one per kind given, each on its own tick. */
function seedsOfNewcomers(
  randomSeed: number,
  kinds: readonly (NewcomerKind | undefined)[],
): Genome[] {
  const world = createWorld({ randomSeed, ...conditions });
  const first = world.snapshot().species.length;
  kinds.forEach((kind, index) => {
    world.submit({
      type: "createSpecies",
      tick: index + 1,
      name: `Arrival ${index}`,
      colour: "#ffffff",
      ...(kind ? { kind } : {}),
    });
  });
  world.advance(kinds.length + 1);
  return world
    .snapshot()
    .species.slice(first)
    .map(({ seed }) => seed);
}

function seedOf(kind: NewcomerKind, randomSeed = 1): Genome {
  const [seed] = seedsOfNewcomers(randomSeed, [kind]);
  if (!seed) throw new Error("The Newcomer's Species is missing");
  return seed;
}

describe("Newcomers", () => {
  it("a Newcomer's Seed is drawn near the Plain Seed of its kind", () => {
    const kinds = [
      { kind: "herbivore", plain: PLAIN_HERBIVORE_SEED },
      { kind: "carnivore", plain: PLAIN_CARNIVORE_SEED },
    ] as const;
    for (const { kind, plain } of kinds) {
      for (let randomSeed = 1; randomSeed <= 10; randomSeed++) {
        const seed = seedOf(kind, randomSeed);
        for (const name of TRAIT_NAMES) {
          const { min, max } = TRAIT_BOUNDS[name];
          // A Rating is also pulled to Power 100, which can carry it beyond the jitter, though
          // never as far again: scaling four jittered Ratings back to Power 100 moves each by
          // less than one more jitter.
          const reach = name.endsWith("Rating") ? 2 : 1;
          expect(
            Math.abs(seed[name] - plain[name]),
            `${kind} ${name}, Random Seed ${randomSeed}`,
          ).toBeLessThanOrEqual(reach * NEWCOMER_JITTER * (max - min) + 1e-9);
        }
        if (kind === "carnivore") expect(seed.diet).toBeGreaterThan(CARNIVORE_DIET_THRESHOLD);
        else expect(seed.diet).toBeLessThanOrEqual(CARNIVORE_DIET_THRESHOLD);
      }
    }
  });

  it("two Newcomers of one kind start from different Seeds", () => {
    const [first, second] = seedsOfNewcomers(1, ["carnivore", "carnivore"]);

    expect(first).not.toEqual(second);
  });

  it("a Newcomer's Seed replays from the Random Seed", () => {
    expect(seedOf("herbivore", 7)).toEqual(seedOf("herbivore", 7));
    expect(seedOf("herbivore", 7)).not.toEqual(seedOf("herbivore", 8));
  });

  it("every Newcomer starts its Thicket Attitude at ignore", () => {
    for (const kind of ["herbivore", "carnivore"] as const) {
      expect(seedOf(kind).thicketAttitude).toBe(0);
    }
  });

  it("a Newcomer's Seed doesn't depend on the Boids living in the World", () => {
    const newcomer = {
      type: "createSpecies",
      tick: 0,
      name: "Arrival",
      colour: "#ffffff",
      kind: "carnivore",
    } as const;
    const crowded = createWorld({ randomSeed: 3, ...conditions });
    const emptied = createWorld({ randomSeed: 3, ...conditions });
    emptied.submit({ type: "removeBoids", tick: 0, x: 200, y: 150, radius: 1000 });
    // Both draw the Seed on the first tick, before the Boids have drawn from the generator.
    for (const world of [crowded, emptied]) {
      world.submit(newcomer);
      world.advance(1);
    }

    expect(emptied.snapshot().boids).toHaveLength(0);
    expect(crowded.snapshot().boids.length).toBeGreaterThan(0);
    expect(emptied.snapshot().species.at(-1)?.seed).toEqual(
      crowded.snapshot().species.at(-1)?.seed,
    );
  });

  it("a Species created without a kind starts from the default Seed", () => {
    const [seed] = seedsOfNewcomers(1, [undefined]);

    expect(seed).toEqual(PLAIN_HERBIVORE_SEED);
  });

  it("a Newcomer's Power is 100", () => {
    for (const kind of ["herbivore", "carnivore"] as const) {
      const seeds = seedsOfNewcomers(
        1,
        Array.from({ length: 50 }, () => kind),
      );

      expect(seeds).toHaveLength(50);
      for (const seed of seeds) expect(Math.abs(physiqueOf(seed).power - 100)).toBeLessThan(0.5);
      expect(new Set(seeds.map((seed) => seed.sprintRating)).size).toBeGreaterThan(1);
    }
  });
});
