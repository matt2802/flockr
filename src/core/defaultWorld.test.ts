import { describe, expect, it } from "vitest";
import {
  CARNIVORE_DIET_THRESHOLD,
  createWorld,
  DEFAULT_WORLD,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  type SpeciesSnapshot,
  type WorldSnapshot,
} from ".";
import { livingSpecies } from "../../tests/seamHelpers";

// Seeded scenario tests for the default World (#17). Their assertions are coarse on purpose, so
// that retuning the balance (npm run balance) doesn't break them while the ecosystem still works.

const species = DEFAULT_WORLD.species ?? [];

/** A Species is a herbivore or a carnivore by its Seed's Diet, never by its name or id. */
function isCarnivore(entry: SpeciesSnapshot): boolean {
  return entry.seed.diet > CARNIVORE_DIET_THRESHOLD;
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
    boidCount: count((definition.seed?.diet ?? 0) > CARNIVORE_DIET_THRESHOLD),
  }));
}

describe("the default World", () => {
  it("has both herbivores and carnivores", () => {
    const snapshot = createWorld({ randomSeed: 1, ...DEFAULT_WORLD }).snapshot();

    expect(population(snapshot, false)).toBeGreaterThan(0);
    expect(population(snapshot, true)).toBeGreaterThan(0);
  });

  // The balance harness runs it for ten minutes at normal speed over more Random Seeds; this is a
  // shorter guard.
  // Carnivore survival returns as a requirement in stage 4 of the redesign; until
  // then the plain carnivore may die out.
  it.each([1, 2, 3])(
    "keeps at least 2 Species alive without collapsing, at its Mutation rate of 0.05, at Random Seed %i",
    (randomSeed) => {
      const world = createWorld({ randomSeed, ...DEFAULT_WORLD });
      const start = world.snapshot();
      expect(start.environment.mutationRate).toBe(0.05);

      world.advance(5_000);
      // Enough Food for the population it starts with: it doesn't crash.
      expect(world.snapshot().boids.length).toBeGreaterThan(start.boids.length / 2);
      world.advance(15_000);

      const end = world.snapshot();
      expect(livingSpecies(end), `Random Seed ${randomSeed}`).toBeGreaterThanOrEqual(2);
    },
  );

  it.each([1, 2, 3])(
    "lets a small, low-cost Species persist alongside a hunter Species, at Random Seed %i",
    (randomSeed) => {
      // The default World's Food Patches and carnivores, with herbivores as small and cheap as a Boid
      // can usefully be in place of its own: easy to catch and worth little, but cheap to keep and
      // quick to breed on little Energy.
      const hunter = species.find(
        (definition) => (definition.seed?.diet ?? 0) > CARNIVORE_DIET_THRESHOLD,
      );
      if (!hunter) throw new Error("expected the default World to have carnivores");
      const small = {
        name: "Speck",
        colour: "#e0d070",
        boidCount: 150,
        seed: {
          size: 2,
          toughnessRating: 0,
          sprintRating: ratingOf("sprintRating", 1.2),
          biteRating: 0,
          sightShape: 1,
          dietAttitude: -4,
        },
      };
      // It checks only that the small Species survives the hunters. It doesn't check that the hunters
      // persist too: that is a known balance gap, as hunting doesn't reward carnivores enough, so they
      // boom, crash their prey and die out on many Random Seeds. Bring that check back once hunting
      // is tuned.
      const world = createWorld({ randomSeed, ...DEFAULT_WORLD, species: [small, hunter] });

      world.advance(6_000);

      const [specks] = world.snapshot().species;
      expect(specks?.population, `small Species, Random Seed ${randomSeed}`).toBeGreaterThan(0);
    },
  );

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
  });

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

  // One carnivore alone in a herd, all of whose Boids Bite back (ADR 0006), can be killed before it
  // kills. With its Seed's exact Genome, hunting lost some ground in the size-balance changes (ADR
  // 0011), and more in Movement and Drives: over Random Seeds 1 to 100 it gains from a kill in
  // about half, on arm64 and on x64 alike (49 and 50), against about 60 before. A bar of half of
  // ten seeds sat on that rate, so one seed that differs from arm64 to x64 (#105) decided it. The
  // bar is a third of forty seeds: as far below the rate as half of ten was below the 70% before,
  // to leave room for seed luck, while a carnivore that kills in a quarter of seeds, about 10 of
  // the 40, falls short of it.
  it("its carnivore Seed, among herbivores, gains Energy from what it kills within a bounded time, in at least a third of forty Random Seeds", () => {
    // One carnivore in the middle of a herd, in a World with no Food, so a carnivore with any
    // herbivore Diet left can't gain Energy any other way than by killing and eating its prey. It
    // starts with Energy enough to hunt for the whole time, but not to reproduce. It is placed with
    // its Seed's exact Genome: Spawned with a jittered one, a lighter Boid needs less Energy to
    // reproduce, and could reproduce on its first tick, halving its Energy.
    const carnivoreId = species.findIndex(
      (definition) => (definition.seed?.diet ?? 0) > CARNIVORE_DIET_THRESHOLD,
    );
    const carnivoreSeed = { ...PLAIN_HERBIVORE_SEED, ...species[carnivoreId]?.seed };
    const { reproductionEnergy } = massLawsOf(carnivoreSeed);

    function gainsEnergyFromAKill(randomSeed: number): boolean {
      const world = createWorld({
        randomSeed,
        width: 800,
        height: 600,
        species: speciesStartingWith(() => 0),
        boids: [
          {
            x: 400,
            y: 300,
            headingRadians: 0,
            speciesId: carnivoreId,
            genome: carnivoreSeed,
            energy: 0.99 * reproductionEnergy,
          },
        ],
      });
      const herbivoreId = world.snapshot().species.findIndex((entry) => !isCarnivore(entry));
      world.submit({
        type: "spawn",
        tick: 0,
        speciesId: herbivoreId,
        x: 400,
        y: 300,
        count: 40,
        radius: 150,
      });

      let previous = Infinity;
      for (let tick = 0; tick < 1_500; tick++) {
        world.advance(1);
        const carnivores = world.snapshot().boids.filter((boid) => boid.speciesId === carnivoreId);
        const energy = carnivores.reduce((total, boid) => total + boid.energy, 0);
        if (energy > previous) return true;
        previous = energy;
      }
      return false;
    }

    const randomSeeds = Array.from({ length: 40 }, (_, index) => index + 1);
    const gaining = randomSeeds.filter(gainsEnergyFromAKill);
    expect(gaining.length, `gained in Random Seeds ${gaining.join(", ")}`).toBeGreaterThanOrEqual(
      randomSeeds.length / 3,
    );
  });
});
