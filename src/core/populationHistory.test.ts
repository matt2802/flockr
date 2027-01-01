import { describe, expect, it } from "vitest";
import { LAST_GASP } from "../../tests/seamHelpers";
import { createWorld } from ".";

const roomy = { randomSeed: 1, width: 1000, height: 1000 } as const;
const blue = { name: "Blue", colour: "#7fd4ff" };
const coral = { name: "Coral", colour: "#ff8a7a" };

describe("the population history", () => {
  it("samples each Species' population every interval, from tick 0", () => {
    const world = createWorld({
      ...roomy,
      species: [blue, coral],
      boids: [
        { x: 200, y: 200, headingRadians: 0, speciesId: 0 },
        // Starves on the first tick.
        { x: 300, y: 300, headingRadians: 0, speciesId: 0, ...LAST_GASP },
      ],
    });
    const interval = world.snapshot().populationSampleIntervalTicks;
    world.submit({
      type: "spawn",
      tick: interval + 1,
      speciesId: 1,
      x: 600,
      y: 600,
      count: 4,
      radius: 50,
    });

    expect(interval).toBeGreaterThan(0);
    world.advance(2 * interval);

    expect(world.snapshot().species.map((entry) => entry.populationHistory)).toEqual([
      [2, 1, 1],
      [0, 0, 4],
    ]);
  });

  it("starts a Species created later at the first sample after it was created", () => {
    const world = createWorld({ ...roomy, species: [blue] });
    const interval = world.snapshot().populationSampleIntervalTicks;
    world.submit({ type: "createSpecies", tick: interval + 1, ...coral });
    world.submit({ type: "spawn", tick: interval + 1, speciesId: 1, x: 500, y: 500 });

    world.advance(3 * interval);

    // Samples at 2I and 3I; none from before it existed.
    expect(world.snapshot().species[1]?.populationHistory).toEqual([1, 1]);
  });

  it("keeps a Species created later in step with the others as the samples thin out", () => {
    // No Mutation, so Spawned Boids start with no Spread and twins stay twins.
    const world = createWorld({ ...roomy, species: [blue], environment: { mutationRate: 0 } });
    const interval = world.snapshot().populationSampleIntervalTicks;
    // One sample in: an odd place in the run, so thinning the samples must keep the right ones.
    const createdTick = interval + 1;
    world.submit({ type: "createSpecies", tick: createdTick, ...coral });
    // Twin Boids of both Species, with no Food, so both populations rise and fall together. They
    // are removed before they can starve, so that no Carcass leaves Fertile Ground whose Food
    // could tell them apart.
    for (let tick = createdTick; tick < 45_000; tick += 1_300) {
      for (const speciesId of [0, 1]) {
        world.submit({ type: "spawn", tick, speciesId, x: 500, y: 500 });
      }
      world.submit({ type: "removeBoids", tick: tick + 500, x: 500, y: 500, radius: 1_000 });
    }

    world.advance(45_000);

    const snapshot = world.snapshot();
    expect(snapshot.tallies.starvations).toBe(0);
    const now = snapshot.populationSampleIntervalTicks;
    expect(now).toBeGreaterThan(interval);
    const [blueHistory = [], coralHistory = []] = snapshot.species.map(
      (entry) => entry.populationHistory,
    );
    expect(coralHistory).toEqual(blueHistory.slice(-coralHistory.length));
    // Its history starts at the first sample after it was created.
    const latestSampleTick = Math.floor(snapshot.tick / now) * now;
    const firstSampleTick = latestSampleTick - (coralHistory.length - 1) * now;
    expect(firstSampleTick).toBeGreaterThan(createdTick);
    expect(firstSampleTick - createdTick).toBeLessThanOrEqual(now);
  });

  it("keeps covering the whole run in a bounded number of samples", () => {
    const world = createWorld({ ...roomy, species: [blue], boidCount: 1 });
    const lengthAfter = (ticks: number) => {
      world.advance(ticks);
      const snapshot = world.snapshot();
      const history = snapshot.species[0]?.populationHistory ?? [];
      // The samples still reach from tick 0 to within one interval of now.
      const lastSampleTick = (history.length - 1) * snapshot.populationSampleIntervalTicks;
      expect(lastSampleTick).toBeLessThanOrEqual(snapshot.tick);
      expect(snapshot.tick - lastSampleTick).toBeLessThan(snapshot.populationSampleIntervalTicks);
      expect(history[0]).toBe(1);
      return history.length;
    };

    const early = lengthAfter(20_000);
    const late = lengthAfter(180_000);

    expect(late).toBeLessThanOrEqual(2 * early);
  });
});
