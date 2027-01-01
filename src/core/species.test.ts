import { describe, expect, it } from "vitest";
import { LAST_GASP } from "../../tests/seamHelpers";
import {
  createWorld,
  massLawsOf,
  physiqueOf,
  PLAIN_HERBIVORE_SEED,
  type BoidSnapshot,
  type Genome,
  type WorldSnapshot,
} from ".";

const blue = { name: "Blue", colour: "#7fd4ff" };
const coral = { name: "Coral", colour: "#ff8a7a" };
const roomy = { randomSeed: 1, width: 400, height: 400 };

// One tick of movement is small next to these slack margins, so the asserts stay coarse.
const MOVEMENT_SLACK = 5;

function boidsOf(snapshot: WorldSnapshot, speciesId: number): readonly BoidSnapshot[] {
  return snapshot.boids.filter((boid) => boid.speciesId === speciesId);
}

describe("Species", () => {
  it("are listed in the snapshot with their name, colour and population", () => {
    const world = createWorld({
      ...roomy,
      species: [blue, coral],
      boids: [
        { x: 10, y: 10, headingRadians: 0, speciesId: 0 },
        { x: 20, y: 20, headingRadians: 0, speciesId: 1 },
        { x: 30, y: 30, headingRadians: 0, speciesId: 1 },
      ],
    });

    expect(world.snapshot().species).toMatchObject([
      { id: 0, ...blue, population: 1 },
      { id: 1, ...coral, population: 2 },
    ]);
  });

  it("start as one default Species when none are given", () => {
    const snapshot = createWorld({ ...roomy, boidCount: 5 }).snapshot();

    expect(snapshot.species).toHaveLength(1);
    expect(snapshot.species[0]?.population).toBe(5);
    expect(snapshot.boids.every((boid) => boid.speciesId === 0)).toBe(true);
  });

  it("share the scattered Boids between them", () => {
    const snapshot = createWorld({ ...roomy, species: [blue, coral], boidCount: 10 }).snapshot();

    expect(snapshot.species.map((species) => species.population)).toEqual([5, 5]);
  });

  it("can each start with a population of their own, on top of the shared Boids", () => {
    const snapshot = createWorld({
      ...roomy,
      species: [
        { ...blue, boidCount: 7 },
        { ...coral, boidCount: 2 },
      ],
      boidCount: 4,
    }).snapshot();

    expect(snapshot.species.map((species) => species.population)).toEqual([9, 4]);
  });

  it("are created from the tick their action is stamped with", () => {
    const world = createWorld({ ...roomy, species: [blue] });
    world.submit({ type: "createSpecies", tick: 3, ...coral });

    world.advance(3);
    expect(world.snapshot().species).toHaveLength(1);

    world.advance(1);
    expect(world.snapshot().species).toMatchObject([
      { id: 0, ...blue, population: 0 },
      { id: 1, ...coral, population: 0 },
    ]);
  });

  it("reject a placed Boid of a Species the World does not have", () => {
    expect(() =>
      createWorld({
        ...roomy,
        species: [blue],
        boids: [{ x: 1, y: 1, headingRadians: 0, speciesId: 4 }],
      }),
    ).toThrow(RangeError);
  });
});

describe("Spawn", () => {
  it("places a single Boid of the chosen Species at a clicked point", () => {
    const world = createWorld({ ...roomy, species: [blue, coral] });
    world.submit({ type: "spawn", tick: 0, speciesId: 1, x: 150, y: 250 });

    world.advance(1);

    const spawned = boidsOf(world.snapshot(), 1);
    expect(world.snapshot().boids).toHaveLength(1);
    expect(spawned).toHaveLength(1);
    expect(Math.hypot((spawned[0]?.x ?? 0) - 150, (spawned[0]?.y ?? 0) - 250)).toBeLessThan(
      MOVEMENT_SLACK,
    );
  });

  it("places a brushful of Boids of the chosen Species within the brush", () => {
    const world = createWorld({ ...roomy, species: [blue, coral] });
    world.submit({ type: "spawn", tick: 0, speciesId: 0, x: 200, y: 200, count: 12, radius: 30 });

    world.advance(1);

    const spawned = boidsOf(world.snapshot(), 0);
    expect(spawned).toHaveLength(12);
    for (const boid of spawned) {
      expect(Math.hypot(boid.x - 200, boid.y - 200)).toBeLessThan(30 + MOVEMENT_SLACK);
    }
    // A brush scatters Boids rather than stacking them on one point.
    expect(new Set(spawned.map((boid) => boid.x)).size).toBe(12);
  });

  it("places Boids of a Species created earlier in the same tick", () => {
    const world = createWorld({ ...roomy, species: [blue] });
    world.submit({ type: "createSpecies", tick: 0, ...coral });
    world.submit({ type: "spawn", tick: 0, speciesId: 1, x: 100, y: 100, count: 3, radius: 10 });

    world.advance(1);

    expect(world.snapshot().species[1]?.population).toBe(3);
  });

  it("places nothing for a Species the World does not have", () => {
    const world = createWorld({ ...roomy, species: [blue] });
    world.submit({ type: "spawn", tick: 0, speciesId: 7, x: 100, y: 100 });

    world.advance(1);

    expect(world.snapshot().boids).toHaveLength(0);
  });
});

describe("Removing Boids", () => {
  it("deletes every Boid under the brush, of any Species, and leaves the rest", () => {
    const world = createWorld({
      ...roomy,
      species: [blue, coral],
      boids: [
        { x: 100, y: 100, headingRadians: 0, speciesId: 0 },
        { x: 110, y: 100, headingRadians: 0, speciesId: 1 },
        { x: 300, y: 300, headingRadians: 0, speciesId: 0 },
        { x: 300, y: 100, headingRadians: 0, speciesId: 1 },
      ],
    });
    world.submit({ type: "removeBoids", tick: 2, x: 105, y: 100, radius: 20 });

    world.advance(2);
    expect(world.snapshot().boids).toHaveLength(4);

    world.advance(1);
    const snapshot = world.snapshot();
    expect(snapshot.boids).toHaveLength(2);
    expect(snapshot.boids.every((boid) => Math.hypot(boid.x - 105, boid.y - 100) > 20)).toBe(true);
    expect(snapshot.species.map((species) => species.population)).toEqual([1, 1]);
  });

  it("replays exactly alongside Spawns and new Species", () => {
    const run = () => {
      const world = createWorld({ randomSeed: 9, width: 400, height: 300, boidCount: 60 });
      world.submit({ type: "createSpecies", tick: 10, ...coral });
      world.submit({ type: "spawn", tick: 20, speciesId: 1, x: 50, y: 50, count: 20, radius: 40 });
      world.submit({ type: "removeBoids", tick: 80, x: 200, y: 150, radius: 60 });
      world.advance(300);
      return world.snapshot();
    };

    expect(run()).toEqual(run());
  });
});

describe("Species averages", () => {
  const SMALL = { size: 2, toughnessRating: 0 };
  const BIG = { size: 8, toughnessRating: 0 };

  it("a Species' average Mass is the average of its Boids' Masses, not the Mass of their average size", () => {
    const world = createWorld({
      ...roomy,
      species: [blue],
      boids: [
        { x: 100, y: 100, headingRadians: 0, genome: SMALL },
        { x: 300, y: 300, headingRadians: 0, genome: BIG },
      ],
    });
    // Mass depends on size and Toughness alone; the query asks for every Rating too.
    const massOf = (genome: Pick<Genome, "size" | "toughnessRating">) =>
      massLawsOf({ ...PLAIN_HERBIVORE_SEED, ...genome }).mass;
    const averageMass = world.snapshot().species[0]?.averages?.mass;

    expect(averageMass).toBeCloseTo((massOf(SMALL) + massOf(BIG)) / 2, 12);
    // Mass grows with the square of size, so the Mass of the average size is far lighter.
    expect(averageMass).toBeGreaterThan(1.2 * massOf({ size: 5, toughnessRating: 0 }));
  });

  it("are each Species' Health, Health fraction, Energy Capacity and Gut fill averaged over its living Boids, and an Extinct Species has none", () => {
    const world = createWorld({
      ...roomy,
      species: [blue, coral],
      foodPatches: [{ x: 200, y: 200, radius: 60, richness: 30 }],
      boids: [
        { x: 190, y: 200, headingRadians: 0, genome: SMALL, health: 1 },
        { x: 210, y: 200, headingRadians: 0, genome: BIG },
        { x: 200, y: 210, headingRadians: 0, genome: BIG, energy: 30 },
        { x: 350, y: 350, headingRadians: 0, speciesId: 1, ...LAST_GASP },
      ],
    });
    world.advance(20);
    const snapshot = world.snapshot();
    const boids = boidsOf(snapshot, 0);
    const averageOf = (measure: (boid: BoidSnapshot) => number) =>
      boids.reduce((total, boid) => total + measure(boid), 0) / boids.length;
    const capacityOf = ({ genome }: BoidSnapshot) => massLawsOf(genome).energyCapacity;

    expect(boids).toHaveLength(3);
    expect(averageOf(({ gutFill }) => gutFill)).toBeGreaterThan(0);
    expect(averageOf(({ healthFraction }) => healthFraction)).toBeLessThan(1);
    const averages = snapshot.species[0]?.averages;
    expect(averages?.health).toBeCloseTo(
      averageOf(({ health }) => health),
      12,
    );
    expect(averages?.healthFraction).toBeCloseTo(
      averageOf(({ healthFraction }) => healthFraction),
      12,
    );
    expect(averages?.energyCapacity).toBeCloseTo(averageOf(capacityOf), 12);
    expect(averages?.gutFill).toBeCloseTo(
      averageOf(({ gutFill }) => gutFill),
      12,
    );
    expect(snapshot.species[1]).toMatchObject({ extinct: true, averages: null });
  });

  it("a Species' average Power is the average of its Boids' Powers, not the Power of their average Ratings", () => {
    const WEAK = { sprintRating: 2, sightRating: 2 };
    const STRONG = { sprintRating: 18, sightRating: 18 };
    const world = createWorld({
      ...roomy,
      species: [blue],
      boids: [
        { x: 100, y: 100, headingRadians: 0, genome: WEAK },
        { x: 300, y: 300, headingRadians: 0, genome: STRONG },
      ],
    });
    const snapshot = world.snapshot();
    const powers = snapshot.boids.map((boid) => boid.power);
    const averageRatings = { ...PLAIN_HERBIVORE_SEED, sprintRating: 10, sightRating: 10 };
    const averagePower = snapshot.species[0]?.averages?.power;

    expect(averagePower).toBeCloseTo(((powers[0] ?? NaN) + (powers[1] ?? NaN)) / 2, 12);
    // A Rating's price grows faster than the Rating, so the Boids' average Power is the higher.
    expect(averagePower).toBeGreaterThan(physiqueOf(averageRatings).power + 1);
  });
});
