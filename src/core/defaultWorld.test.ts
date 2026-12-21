import { describe, expect, it } from "vitest";
import { createWorld, DEFAULT_WORLD, type SpeciesSnapshot, type WorldSnapshot } from ".";

// Seeded scenario tests for the default World (#17). Their assertions are coarse on purpose, so
// that retuning the balance (npm run balance) doesn't break them while the ecosystem still works.

const species = DEFAULT_WORLD.species ?? [];

/** A Species is a herbivore or a carnivore by its Seed's Diet, never by its name or id. */
function isCarnivore(entry: SpeciesSnapshot): boolean {
  return entry.seed.diet > 0.5;
}

function population(snapshot: WorldSnapshot, carnivores: boolean): number {
  return snapshot.species
    .filter((entry) => isCarnivore(entry) === carnivores)
    .reduce((total, entry) => total + entry.population, 0);
}

/** The default World's Species, each starting with `count(carnivore)` Boids. */
function speciesStartingWith(count: (carnivore: boolean) => number) {
  return species.map((definition) => ({
    ...definition,
    boidCount: count((definition.seed?.diet ?? 0) > 0.5),
  }));
}

describe("the default World", () => {
  it("has both herbivores and carnivores", () => {
    const snapshot = createWorld({ randomSeed: 1, ...DEFAULT_WORLD }).snapshot();

    expect(population(snapshot, false)).toBeGreaterThan(0);
    expect(population(snapshot, true)).toBeGreaterThan(0);
  });

  // The balance harness runs it for ten minutes at normal speed; this is a shorter guard.
  it("keeps both herbivores and carnivores alive at a Mutation rate of 0.05, without intervention", () => {
    for (const randomSeed of [1, 2, 3]) {
      const world = createWorld({
        randomSeed,
        ...DEFAULT_WORLD,
        environment: { ...DEFAULT_WORLD.environment, mutationRate: 0.05 },
      });
      const start = world.snapshot();

      world.advance(5_000);
      // Enough Food for the population it starts with: it doesn't crash.
      expect(world.snapshot().boids.length).toBeGreaterThan(start.boids.length / 2);
      world.advance(10_000);

      const end = world.snapshot();
      expect(population(end, false), `herbivores, Random Seed ${randomSeed}`).toBeGreaterThan(0);
      expect(population(end, true), `carnivores, Random Seed ${randomSeed}`).toBeGreaterThan(0);
    }
  }, 60_000);

  it("lets a small, low-cost Species persist alongside a hunter Species", () => {
    // The default World's Food Patches and carnivores, with herbivores as small and cheap as a
    // Boid can usefully be in place of its own: they are easy to catch and carry little Energy,
    // but they cost little to keep and breed on little Energy.
    const hunter = species.find((definition) => (definition.seed?.diet ?? 0) > 0.5);
    if (!hunter) throw new Error("expected the default World to have carnivores");
    const small = {
      name: "Speck",
      colour: "#e0d070",
      boidCount: 150,
      seed: { size: 2, speed: 1.2, bite: 0, sightConeWidthRadians: 2 * Math.PI, dietAttitude: -4 },
    };
    for (const randomSeed of [1, 2]) {
      const world = createWorld({ randomSeed, ...DEFAULT_WORLD, species: [small, hunter] });

      world.advance(10_000);

      // The hunters can eat nothing but the small Species, and starve within a few thousand ticks
      // without it, so hunters still alive have been catching it all along.
      const [specks, hunters] = world.snapshot().species;
      expect(specks?.population, `small Species, Random Seed ${randomSeed}`).toBeGreaterThan(0);
      expect(hunters?.population, `hunters, Random Seed ${randomSeed}`).toBeGreaterThan(0);
    }
  }, 60_000);

  it("holds more Boids the faster its Food regrows", () => {
    function boidsAfterAWhile(foodRegrowthRate: number): number {
      const world = createWorld({
        randomSeed: 1,
        ...DEFAULT_WORLD,
        environment: { ...DEFAULT_WORLD.environment, foodRegrowthRate },
      });
      world.advance(3_000);
      return world.snapshot().boids.length;
    }

    expect(boidsAfterAWhile(2)).toBeGreaterThan(boidsAfterAWhile(0.5));
  }, 20_000);

  it("with no Food, its herbivores die out", () => {
    const world = createWorld({
      randomSeed: 1,
      ...DEFAULT_WORLD,
      species: speciesStartingWith((carnivore) => (carnivore ? 0 : 50)),
      foodPatches: [],
    });

    world.advance(5_000);

    expect(population(world.snapshot(), false)).toBe(0);
  });

  it("its carnivore Seed, among herbivores, gains Energy from Bites within a bounded time", () => {
    // One carnivore in the middle of a herd, in a World with no Food, so a carnivore with any
    // herbivore Diet left can't gain Energy any other way than by Biting.
    const world = createWorld({
      randomSeed: 1,
      width: 800,
      height: 600,
      species: speciesStartingWith(() => 0),
    });
    const carnivoreId = world.snapshot().species.findIndex(isCarnivore);
    const herbivoreId = world.snapshot().species.findIndex((entry) => !isCarnivore(entry));
    world.submit({ type: "spawn", tick: 0, speciesId: carnivoreId, x: 400, y: 300 });
    world.submit({
      type: "spawn",
      tick: 0,
      speciesId: herbivoreId,
      x: 400,
      y: 300,
      count: 40,
      radius: 150,
    });

    let gained = false;
    let previous = Infinity;
    for (let tick = 0; tick < 1_500 && !gained; tick++) {
      world.advance(1);
      const energy = world
        .snapshot()
        .boids.filter((boid) => boid.speciesId === carnivoreId)
        .reduce((total, boid) => total + boid.energy, 0);
      gained = energy > previous;
      previous = energy;
    }

    expect(gained).toBe(true);
  });
});
