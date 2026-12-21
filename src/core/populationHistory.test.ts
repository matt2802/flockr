import { describe, expect, it } from "vitest";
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
        { x: 300, y: 300, headingRadians: 0, speciesId: 0, energy: 0.001 },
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

  it("gives a Species created later zeros for the samples before it existed", () => {
    const world = createWorld({ ...roomy, species: [blue] });
    const interval = world.snapshot().populationSampleIntervalTicks;
    world.submit({ type: "createSpecies", tick: interval + 1, ...coral });
    world.submit({ type: "spawn", tick: interval + 1, speciesId: 1, x: 500, y: 500 });

    world.advance(3 * interval);

    expect(world.snapshot().species[1]?.populationHistory).toEqual([0, 0, 1, 1]);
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
