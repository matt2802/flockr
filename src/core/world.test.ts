import { describe, expect, it } from "vitest";
import { createWorld, type World, type WorldSnapshot } from ".";

const conditions = { width: 400, height: 300, boidCount: 50 };

function expectInside(snapshot: WorldSnapshot): void {
  const escaped = snapshot.boids.filter(
    (boid) => boid.x < 0 || boid.x > snapshot.width || boid.y < 0 || boid.y > snapshot.height,
  );
  expect(escaped, `Boids outside the World at tick ${snapshot.tick}`).toEqual([]);
}

describe("World", () => {
  it("starts at tick 0 with the requested Boids inside the World", () => {
    const snapshot = createWorld({ randomSeed: 1, ...conditions }).snapshot();

    expect(snapshot.tick).toBe(0);
    expect(snapshot.width).toBe(400);
    expect(snapshot.height).toBe(300);
    expect(snapshot.boids).toHaveLength(50);
    expectInside(snapshot);
  });

  it("advances by the requested number of ticks", () => {
    const world = createWorld({ randomSeed: 1, ...conditions });

    world.advance(10);
    world.advance(5);

    expect(world.snapshot().tick).toBe(15);
  });

  it("moves Boids as ticks advance", () => {
    const world = createWorld({ randomSeed: 1, ...conditions });
    const before = world.snapshot();

    world.advance(1);

    expect(world.snapshot().boids).not.toEqual(before.boids);
  });

  it("gives identical snapshots for the same random seed and actions", () => {
    const run = () => {
      const world = createWorld({ randomSeed: 42, ...conditions });
      world.submit({ type: "spawn", tick: 3, speciesId: 0, x: 100, y: 100 });
      world.submit({ type: "spawn", tick: 120, speciesId: 0, x: 200, y: 50 });
      world.advance(500);
      return world.snapshot();
    };

    expect(run()).toEqual(run());
  });

  it("replays every mechanic and action identically from the same random seed, and diverges for another", () => {
    // Two Species, one a carnivore that Bites the other and scavenges Carcasses, with Food,
    // Reproduction, Mutation and Speciation, and every kind of action stamped part-way through.
    function run(randomSeed: number) {
      const world = createWorld({
        randomSeed,
        width: 600,
        height: 400,
        species: [
          // Wary of carnivores, a little tough and far more numerous than the Hunters, so that
          // enough Grazers outlive Hunters catching them while they eat to breed and split into new
          // Species.
          {
            name: "Grazers",
            colour: "#7fd4ff",
            seed: { foodAttitude: 2, dietAttitude: -3, toughness: 1 },
            boidCount: 100,
          },
          {
            name: "Hunters",
            colour: "#ff8a7a",
            seed: {
              diet: 1,
              sizeAttitude: -3,
              // Not so strong that, eating what they kill, they leave too few Grazers to split.
              bite: 2,
              foodAttitude: 0,
              carcassAttitude: 2,
              size: 7,
            },
            boidCount: 20,
          },
        ],
        obstacles: [{ x: 100, y: 300, radius: 30 }],
        foodPatches: [{ x: 300, y: 200, radius: 150 }],
        environment: { mutationRate: 0.1 },
      });
      world.submit({
        type: "setEnvironment",
        tick: 50,
        environment: { foodRegrowthRate: 4, movementCost: 0.2 },
      });
      world.submit({ type: "movePlayer", tick: 60, x: 100, y: 100 });
      world.submit({
        type: "paintFoodPatch",
        tick: 70,
        x: 500,
        y: 300,
        radius: 80,
        richness: 40,
      });
      world.submit({ type: "createSpecies", tick: 80, name: "Latecomers", colour: "#ffd166" });
      world.submit({
        type: "spawn",
        tick: 90,
        speciesId: 2,
        x: 200,
        y: 200,
        count: 20,
        radius: 50,
      });
      // After the created Species takes id 2, a threshold low enough for lineages to split.
      world.submit({
        type: "setEnvironment",
        tick: 100,
        environment: { speciationThreshold: 0.04 },
      });
      world.submit({ type: "placeObstacle", tick: 300, x: 450, y: 100, radius: 25 });
      world.submit({ type: "setWraparound", tick: 700, wraparound: true });
      world.submit({ type: "eraseFoodPatches", tick: 900, x: 500, y: 300, radius: 10 });
      world.submit({ type: "removeBoids", tick: 1000, x: 300, y: 200, radius: 40 });
      world.submit({ type: "removePlayer", tick: 1100 });

      // What the run went through, so the test can show it exercised each mechanic.
      let mostCarcasses = 0;
      let deepestLineageDepth = 0;
      let deepestHunterLineageDepth = 0;
      let mostFood = 0;
      for (let tick = 0; tick < 1500; tick += 50) {
        world.advance(50);
        const { carcasses, food, species } = world.snapshot();
        mostCarcasses = Math.max(mostCarcasses, carcasses.length);
        mostFood = Math.max(mostFood, food.length);
        for (const entry of species) {
          deepestLineageDepth = Math.max(deepestLineageDepth, entry.deepestLineageDepth);
        }
        deepestHunterLineageDepth = Math.max(
          deepestHunterLineageDepth,
          species[1]?.deepestLineageDepth ?? 0,
        );
      }
      return {
        snapshot: world.snapshot(),
        mostCarcasses,
        deepestLineageDepth,
        deepestHunterLineageDepth,
        mostFood,
      };
    }

    const first = run(5);
    const replay = run(5);
    const otherSeed = run(6);

    // Deaths left Carcasses, Reproduction made Children with Mutations, Hunters (who can't eat
    // Food) fed well enough on their kills to reproduce, Food grew, the created Species lived, and
    // lineages split off as new Species.
    expect(first.mostCarcasses).toBeGreaterThan(0);
    expect(first.deepestLineageDepth).toBeGreaterThan(0);
    expect(first.deepestHunterLineageDepth).toBeGreaterThan(0);
    const { boids, species } = first.snapshot;
    expect(
      boids.some(({ genome, speciesId }) => genome.speed !== species[speciesId]?.seed.speed),
    ).toBe(true);
    expect(first.mostFood).toBeGreaterThan(0);
    expect(first.snapshot.species[2]?.name).toBe("Latecomers");
    expect(first.snapshot.species.some((entry) => entry.parentSpeciesId !== null)).toBe(true);
    expect(first.snapshot.species[2]?.populationHistory.some((population) => population > 0)).toBe(
      true,
    );

    expect(replay).toEqual(first);
    expect(otherSeed.snapshot).not.toEqual(first.snapshot);
  }, 30_000);

  it("gives the same outcome however the ticks are batched", () => {
    const inOneGo = createWorld({ randomSeed: 7, ...conditions });
    inOneGo.submit({ type: "spawn", tick: 25, speciesId: 0, x: 10, y: 10 });
    inOneGo.advance(100);

    const tickByTick = createWorld({ randomSeed: 7, ...conditions });
    tickByTick.submit({ type: "spawn", tick: 25, speciesId: 0, x: 10, y: 10 });
    for (let i = 0; i < 100; i++) tickByTick.advance(1);

    expect(tickByTick.snapshot()).toEqual(inOneGo.snapshot());
  });

  it("diverges for different random seeds", () => {
    const a = createWorld({ randomSeed: 1, ...conditions });
    const b = createWorld({ randomSeed: 2, ...conditions });

    a.advance(100);
    b.advance(100);

    expect(a.snapshot().boids).not.toEqual(b.snapshot().boids);
  });

  it("Spawns a Boid at the tick its action is stamped with", () => {
    const world = createWorld({ randomSeed: 1, ...conditions });
    world.submit({ type: "spawn", tick: 10, speciesId: 0, x: 123, y: 45 });

    world.advance(10);
    expect(world.snapshot().boids).toHaveLength(50);

    world.advance(1);
    expect(world.snapshot().boids).toHaveLength(51);
  });

  it("rejects an action stamped with a tick that has already run", () => {
    const world = createWorld({ randomSeed: 1, ...conditions });
    world.advance(5);

    expect(() => world.submit({ type: "spawn", tick: 4, speciesId: 0, x: 0, y: 0 })).toThrow(
      RangeError,
    );
  });

  it("keeps Boids inside a walled World", () => {
    // Still crowded enough to press Boids against every Wall; more Boids only slows the test
    // quadratically (every Boid sees every other in a World this small).
    const world = createWorld({ randomSeed: 99, width: 60, height: 40, boidCount: 80 });
    world.submit({ type: "spawn", tick: 0, speciesId: 0, x: 0, y: 0 });
    world.submit({ type: "spawn", tick: 0, speciesId: 0, x: 60, y: 40 });

    for (let tick = 0; tick < 2_000; tick++) {
      world.advance(1);
      expectInside(world.snapshot());
    }
  });

  it("keeps a Spawned Boid inside the World even when placed outside it", () => {
    const world = createWorld({ randomSeed: 5, width: 50, height: 50, boidCount: 0 });
    world.submit({ type: "spawn", tick: 0, speciesId: 0, x: -20, y: 80 });

    world.advance(1);

    expect(world.snapshot().boids).toHaveLength(1);
    expectInside(world.snapshot());
  });

  it("gives the same snapshot after N ticks whatever the time speed", () => {
    // Each list is the ticks run per display frame: pause is 0, slow motion mixes 0 and 1.
    const runAtSpeed = (ticksPerFrame: readonly number[]) => {
      const world = createWorld({ randomSeed: 11, ...conditions });
      world.submit({ type: "spawn", tick: 40, speciesId: 0, x: 50, y: 60 });
      world.submit({ type: "setWraparound", tick: 90, wraparound: true });
      let remaining = 300;
      for (let frame = 0; remaining > 0; frame++) {
        const ticks = Math.min(remaining, ticksPerFrame[frame % ticksPerFrame.length] ?? 0);
        world.advance(ticks);
        remaining -= ticks;
      }
      return world.snapshot();
    };

    const normal = runAtSpeed([1]);
    expect(runAtSpeed([0, 0, 1])).toEqual(normal);
    expect(runAtSpeed([0, 1, 0, 0])).toEqual(normal);
    expect(runAtSpeed([8])).toEqual(normal);
    expect(runAtSpeed([0, 3, 5, 0, 2])).toEqual(normal);
  });
});

describe("World edges", () => {
  const small = { width: 30, height: 30, boidCount: 20 };

  // A Boid crossed an edge if it jumped from within one tick's travel of one edge to the other.
  function crossedAnEdge(before: WorldSnapshot, after: WorldSnapshot): boolean {
    const nearEdge = 3;
    return before.boids.some((boid, i) => {
      const next = after.boids[i];
      if (!next) return false;
      const wrappedX =
        (boid.x > before.width - nearEdge && next.x < nearEdge) ||
        (boid.x < nearEdge && next.x > before.width - nearEdge);
      const wrappedY =
        (boid.y > before.height - nearEdge && next.y < nearEdge) ||
        (boid.y < nearEdge && next.y > before.height - nearEdge);
      return wrappedX || wrappedY;
    });
  }

  function countEdgeCrossings(world: World, ticks: number): number {
    let crossings = 0;
    let before = world.snapshot();
    for (let i = 0; i < ticks; i++) {
      world.advance(1);
      const after = world.snapshot();
      expectInside(after);
      if (crossedAnEdge(before, after)) crossings++;
      before = after;
    }
    return crossings;
  }

  it("are Walls by default", () => {
    const world = createWorld({ randomSeed: 3, ...small });

    expect(world.snapshot().wraparound).toBe(false);
    expect(countEdgeCrossings(world, 1_000)).toBe(0);
  });

  it("wrap a Boid leaving one edge round to the opposite edge when wraparound is on", () => {
    const world = createWorld({ randomSeed: 3, ...small, wraparound: true });

    expect(world.snapshot().wraparound).toBe(true);
    expect(countEdgeCrossings(world, 1_000)).toBeGreaterThan(0);
  });

  it("switch to wraparound from the tick the toggle is stamped with", () => {
    const world = createWorld({ randomSeed: 3, ...small });
    world.submit({ type: "setWraparound", tick: 500, wraparound: true });

    expect(countEdgeCrossings(world, 500)).toBe(0);
    expect(world.snapshot().wraparound).toBe(false);

    world.advance(1);
    expect(world.snapshot().wraparound).toBe(true);
    expect(countEdgeCrossings(world, 1_000)).toBeGreaterThan(0);
  });

  it("switch back to Walls from the tick the toggle is stamped with", () => {
    const world = createWorld({ randomSeed: 3, ...small, wraparound: true });
    world.submit({ type: "setWraparound", tick: 200, wraparound: false });

    world.advance(200);
    expect(world.snapshot().wraparound).toBe(true);

    world.advance(1);
    expect(world.snapshot().wraparound).toBe(false);
    expect(countEdgeCrossings(world, 1_000)).toBe(0);
  });

  it("leave every tick before a toggle unchanged", () => {
    const plain = createWorld({ randomSeed: 8, ...conditions });
    const toggled = createWorld({ randomSeed: 8, ...conditions });
    toggled.submit({ type: "setWraparound", tick: 150, wraparound: true });

    plain.advance(150);
    toggled.advance(150);

    expect(toggled.snapshot()).toEqual(plain.snapshot());
  });
});
