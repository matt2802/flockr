import { describe, expect, it } from "vitest";
import { landscape, livingSpecies, oncePerRandomSeed } from "../../tests/seamHelpers";
import { createWorld, landscapeConditions } from ".";

// A seeded scenario test for Archipelago. The balance harness runs it for ten minutes at normal
// speed over more Random Seeds (npm run balance -- --landscape archipelago); this is a shorter
// guard, with coarse assertions so that retuning the balance doesn't break it.
//
// Its Species assertion is the Balance Bar's: at least 2 Species alive in at least 4 of the 5
// Random Seeds. One seed's ending is chaotic, and the core is not bit-identical from arm64 to x64
// (#105), so a bar on one seed passes on one machine and fails on another: Random Seed 1 ends with
// 2 Species on arm64 and 1 on x64.

const archipelago = landscape("archipelago");
const RANDOM_SEEDS = [1, 2, 3, 4, 5];
const SEEDS_KEEPING_SPECIES = 4;

const run = oncePerRandomSeed((randomSeed) => {
  const world = createWorld(landscapeConditions(archipelago, randomSeed));
  const startingBoids = world.snapshot().boids.length;
  world.advance(5_000);
  const boidsAfterAWhile = world.snapshot().boids.length;
  world.advance(15_000);
  return { startingBoids, boidsAfterAWhile, end: world.snapshot() };
});

describe("Archipelago", () => {
  // One World a test, so that no test runs past the timeout on CI.
  it.each(RANDOM_SEEDS)(
    "holds its population and keeps a Species alive, without intervention, at Random Seed %i",
    (randomSeed) => {
      const { startingBoids, boidsAfterAWhile, end } = run(randomSeed);

      // Enough Food, near enough, for the population it starts with: it doesn't crash.
      expect(boidsAfterAWhile).toBeGreaterThan(startingBoids / 2);
      expect(livingSpecies(end)).toBeGreaterThan(0);
    },
  );

  it(
    `keeps at least 2 Species alive, without intervention, in at least ${SEEDS_KEEPING_SPECIES} of ${RANDOM_SEEDS.length} Random Seeds`,
    () => {
      const keeping = RANDOM_SEEDS.filter((randomSeed) => livingSpecies(run(randomSeed).end) >= 2);

      expect(
        keeping.length,
        `kept 2 Species in Random Seeds ${keeping.join(", ")}`,
      ).toBeGreaterThanOrEqual(SEEDS_KEEPING_SPECIES);
    },
    // Run alone, it runs every World itself.
    RANDOM_SEEDS.length * 120_000,
  );
});
