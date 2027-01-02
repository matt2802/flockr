import { describe, expect, it } from "vitest";
import { LAST_GASP } from "../../tests/seamHelpers";
import {
  createWorld,
  FOUNDING_MINIMUM,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  SPECIATION_CHECK_TICKS,
  type Genome,
  type World,
  type WorldSnapshot,
} from ".";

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
    // Each mechanic the test asserts on is set off by a Boid placed for it on the first tick, not
    // left to the World's balance, so retuning Bites, Mass or thresholds can't break the test:
    // - a group of Grazers whose Genome is far from their Species' Seed, in size and sprint speed
    //   most of all, with Energy to reproduce at once. Their Divergence from the rest is many times
    //   the low Speciation threshold, with a gap far wider than the starting Spread, so they split
    //   off as a new Species at the first split check.
    // - a Grazer with almost no Energy or Health, which starves on tick 0 and leaves a Carcass.
    // - a Hunter touching a smaller Grazer: its size Attitude makes it chase, so it Bites on tick 0.
    // The low threshold also lets Species split again later, which the replay covers but the test
    // doesn't count on.
    const GRAZERS = 0;
    const HUNTERS = 1;
    const divergentGrazer = {
      sprintRating: 20,
      size: 12,
      toughnessRating: ratingOf("toughnessRating", 1),
      herding: 5,
    };
    const { reproductionEnergy } = massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...divergentGrazer });
    const hunter: Partial<Genome> = {
      diet: "carnivore",
      smallerAttitude: 3,
      biteRating: ratingOf("biteRating", 2),
      smallFoodAttitude: 0,
      richFoodAttitude: 0,
      carcassAttitude: 2,
      size: 7,
    };

    function run(randomSeed: number) {
      const world = createWorld({
        randomSeed,
        width: 600,
        height: 400,
        species: [
          {
            name: "Grazers",
            colour: "#7fd4ff",
            seed: {
              smallFoodAttitude: 2,
              richFoodAttitude: 2,
              dietAttitude: -3,
              toughnessRating: ratingOf("toughnessRating", 1),
            },
            boidCount: 100,
          },
          {
            name: "Hunters",
            colour: "#ff8a7a",
            seed: hunter,
            boidCount: 20,
          },
        ],
        boids: [
          ...Array.from({ length: 2 * FOUNDING_MINIMUM.boids }, (_, k) => ({
            x: 300 + 10 * (k % 10),
            y: 60 + 10 * Math.floor(k / 10),
            headingRadians: 0,
            speciesId: GRAZERS,
            genome: divergentGrazer,
            energy: 2 * reproductionEnergy,
          })),
          { x: 550, y: 50, headingRadians: 0, speciesId: GRAZERS, ...LAST_GASP },
          { x: 200, y: 360, headingRadians: 0, speciesId: GRAZERS, genome: { size: 4 } },
          // Given its Seed as its Genome, so that no starting Spread moves it out of reach.
          { x: 195, y: 360, headingRadians: 0, speciesId: HUNTERS, genome: hunter },
        ],
        obstacles: [{ x: 100, y: 300, radius: 30 }],
        foodPatches: [
          { x: 300, y: 200, radius: 150 },
          {
            x: 470,
            y: 200,
            radius: 40,
            moreDiscs: [
              { x: 520, y: 210, radius: 35 },
              { x: 500, y: 240, radius: 25 },
            ],
            richness: 0,
          },
        ],
        environment: { mutationRate: 0.1, speciationThreshold: 0.04 },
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
      world.submit({
        type: "createSpecies",
        tick: 80,
        name: "Latecomers",
        colour: "#ffd166",
        kind: "herbivore",
      });
      world.submit({ type: "placeObstacle", tick: 300, x: 450, y: 100, radius: 25 });
      world.submit({ type: "setWraparound", tick: 700, wraparound: true });
      world.submit({ type: "eraseFoodPatches", tick: 900, x: 500, y: 300, radius: 10 });
      world.submit({ type: "removeBoids", tick: 1000, x: 300, y: 200, radius: 40 });
      world.submit({ type: "removePlayer", tick: 1100 });
      world.submit({ type: "removeObstacles", tick: 1200, x: 100, y: 300, radius: 1 });

      // The first tick, when the placed Boids set off each mechanic, and how many Latecomers lived.
      world.advance(1);
      const firstTick = world.snapshot();
      let mostLatecomers = 0;
      const advance = (ticks: number) => {
        world.advance(ticks);
        const latecomers = world.snapshot().species.find(({ name }) => name === "Latecomers");
        mostLatecomers = Math.max(mostLatecomers, latecomers?.population ?? 0);
      };

      advance(89);
      // Speciation may have taken any number of ids by now, so the created Species is found by name.
      const latecomersId = world.snapshot().species.findIndex(({ name }) => name === "Latecomers");
      world.submit({
        type: "spawn",
        tick: 90,
        speciesId: latecomersId,
        x: 200,
        y: 200,
        count: 20,
        radius: 50,
      });
      // A tick after their Spawn, before the World's balance has had time to starve them.
      advance(1);
      advance(9);
      while (world.snapshot().tick < 1500) advance(50);

      return { snapshot: world.snapshot(), firstTick, mostLatecomers };
    }

    const first = run(5);
    const replay = run(5);
    const otherSeed = run(6);

    // On the first tick the starved Grazer left a Carcass, the placed Hunter Bit the Grazer it was
    // touching, there was Food and the divergent Grazers reproduced. At the first split check they
    // and their Children split off as a new Species.
    const { boids, carcasses, food, tallies } = first.firstTick;
    expect(carcasses.length).toBeGreaterThan(0);
    const bitten = boids.find(
      ({ speciesId, x, y }) => speciesId === GRAZERS && Math.hypot(x - 200, y - 360) < 10,
    );
    const wholeHealth = bitten ? massLawsOf(bitten.genome).maxHealth : 0;
    expect(bitten?.health).toBeLessThan(wholeHealth);
    expect(food.length).toBeGreaterThan(0);
    expect(tallies.reproductions).toBeGreaterThan(0);
    const founded = first.snapshot.species.find(
      ({ foundedTick }) => foundedTick === SPECIATION_CHECK_TICKS - 1,
    );
    expect(founded?.parentSpeciesId).toBe(GRAZERS);
    expect(founded?.seed.size).toBeGreaterThan(PLAIN_HERBIVORE_SEED.size);
    // The Species created part-way through lived once Spawned.
    expect(first.mostLatecomers).toBeGreaterThan(0);
    // The starting Obstacle was removed and the placed one stayed.
    expect(first.snapshot.obstacles).toEqual([{ x: 450, y: 100, radius: 25 }]);
    // The Food Patch of several discs outlived the eraser.
    expect(first.snapshot.foodPatches.some(({ moreDiscs }) => moreDiscs.length === 2)).toBe(true);

    expect(replay).toEqual(first);
    expect(otherSeed.snapshot).not.toEqual(first.snapshot);
  });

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
      for (let displayFrame = 0; remaining > 0; displayFrame++) {
        const ticks = Math.min(remaining, ticksPerFrame[displayFrame % ticksPerFrame.length] ?? 0);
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
  // Boids are matched by their place in the snapshot, which a Death shifts, so a tick with a Death
  // is skipped: with their starting Spread, Boids starve at different ticks.
  function crossedAnEdge(before: WorldSnapshot, after: WorldSnapshot): boolean {
    const nearEdge = 3;
    if (after.boids.length !== before.boids.length) return false;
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
