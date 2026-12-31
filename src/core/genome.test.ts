import { describe, expect, it } from "vitest";
import { sightOf } from "../../tests/seamHelpers";
import {
  createWorld,
  drinkShareOf,
  killShareOf,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  TRAIT_BOUNDS,
  TRAIT_NAMES,
  type BoidPlacement,
  type Genome,
  type SpeciesSnapshot,
} from ".";

const roomy = { randomSeed: 1, width: 400, height: 400 };
// No Mutation, so Boids placed without a Genome start as exact copies of their Species' Seed.
const unvaried = { ...roomy, environment: { mutationRate: 0 } };

/** How far a lone Boid grown from `seed` gets from where it started in `ticks`. */
function distanceCovered(seed: Partial<Genome>, ticks: number): number {
  const world = createWorld({
    ...unvaried,
    species: [{ name: "Blue", colour: "#7fd4ff", seed }],
    boids: [{ x: 100, y: 200, headingRadians: 0 }],
  });
  world.advance(ticks);
  const boid = world.snapshot().boids[0];
  return Math.hypot((boid?.x ?? NaN) - 100, (boid?.y ?? NaN) - 200);
}

/**
 * How far a flockmate at `other` turns a Boid grown from `seed` in one tick, compared with the
 * same Boid alone. Both draw the same wander, so the difference is what the Boid noticed.
 */
function turnFrom(seed: Partial<Genome>, other: BoidPlacement): number {
  const heading = (boids: readonly BoidPlacement[]) => {
    const world = createWorld({
      ...unvaried,
      species: [{ name: "Blue", colour: "#7fd4ff", seed }],
      boids,
    });
    world.advance(1);
    return world.snapshot().boids[0]?.headingRadians ?? NaN;
  };
  const watcher = { x: 200, y: 200, headingRadians: 0 };
  return heading([watcher, other]) - heading([watcher]);
}

describe("Genome", () => {
  it("is carried by every Boid, and with no Mutation a Spawned Boid's is its Species' Seed", () => {
    const world = createWorld({
      ...unvaried,
      species: [
        { name: "Blue", colour: "#7fd4ff" },
        { name: "Coral", colour: "#ff8a7a", seed: { sprintRating: 16, herding: 0.3 } },
      ],
    });
    world.submit({ type: "spawn", tick: 0, speciesId: 0, x: 100, y: 100 });
    world.submit({ type: "spawn", tick: 0, speciesId: 1, x: 300, y: 300, count: 3, radius: 20 });

    world.advance(1);

    const snapshot = world.snapshot();
    const [blueSeed, coralSeed] = snapshot.species.map((species) => species.seed);
    expect(coralSeed?.sprintRating).toBe(16);
    expect(coralSeed?.herding).toBe(0.3);
    // Traits a Seed leaves out come from the default Seed, which every new Species starts from.
    expect(coralSeed?.sightRating).toBe(blueSeed?.sightRating);
    expect(snapshot.boids).toHaveLength(4);
    for (const boid of snapshot.boids) {
      expect(boid.genome).toEqual(boid.speciesId === 0 ? blueSeed : coralSeed);
    }
  });

  it("lets a faster Boid travel further", () => {
    // 60 ticks keeps even the fast Boid clear of the far Wall, so both fly nearly straight.
    const slow = distanceCovered({ sprintRating: ratingOf("sprintRating", 1) }, 60);
    const fast = distanceCovered({ sprintRating: ratingOf("sprintRating", 3) }, 60);

    expect(slow).toBeGreaterThan(50);
    expect(fast).toBeGreaterThan(slow * 2.5);
  });

  it("lets a Boid with longer Sight notice a flockmate further away", () => {
    // 60 units ahead and a little to the side, heading the same way: only cohesion can turn it.
    const distant = { x: 260, y: 210, headingRadians: 0 };

    expect(turnFrom(sightOf(40, Math.PI / 2), distant)).toBe(0);
    expect(turnFrom(sightOf(80, Math.PI / 2), distant)).not.toBe(0);

    // Far beyond the default Sight range, so well beyond the Boids next to it.
    const farAway = { x: 340, y: 210, headingRadians: 0 };
    expect(turnFrom(sightOf(150, Math.PI / 6), farAway)).not.toBe(0);
  });

  it("lets a Boid with a wider Sight cone notice a flockmate further round to its side", () => {
    // 30 units away, 80 degrees off the Boid's heading.
    const angle = (80 * Math.PI) / 180;
    const beside = {
      x: 200 + 30 * Math.cos(angle),
      y: 200 + 30 * Math.sin(angle),
      headingRadians: 0,
    };

    expect(turnFrom(sightOf(45, Math.PI / 2), beside)).toBe(0);
    expect(turnFrom(sightOf(45, (Math.PI * 5) / 3), beside)).not.toBe(0);
  });

  it("sets whether a Boid herds with, ignores or avoids its Species", () => {
    // Close ahead and to the north: separation, a law, turns the Boid south whatever its Herding.
    const crowding = { x: 205, y: 195, headingRadians: 0 };
    // Ahead and heading north-east: a herding Boid aligns north and coheres towards it.
    const veering = { x: 230, y: 180, headingRadians: -Math.PI / 4 };

    expect(turnFrom({ herding: 0 }, veering)).toBe(0);
    expect(turnFrom({ herding: 0 }, crowding)).toBeGreaterThan(0);
    expect(turnFrom({ herding: 1 }, veering)).toBeLessThan(0);
    expect(turnFrom({ herding: -1 }, veering)).toBeGreaterThan(0);
  });

  it("trades Sight range off against cone width at the same Sight Rating", () => {
    const sightFrom = (sightShape: number) => {
      const boid = createWorld({
        ...unvaried,
        boids: [{ x: 200, y: 200, headingRadians: 0, genome: { sightRating: 10, sightShape } }],
      }).snapshot().boids[0];
      if (!boid) throw new Error("no Boid");
      return boid;
    };
    const narrow = sightFrom(0.2);
    const wide = sightFrom(0.8);

    // The same area of Sight, spread far and narrow or near and wide.
    expect(wide.sightRange).toBeLessThan(narrow.sightRange);
    expect(wide.sightConeWidthRadians).toBeGreaterThan(narrow.sightConeWidthRadians);
    const areaOf = ({ sightRange, sightConeWidthRadians }: typeof narrow) =>
      (sightRange * sightRange * sightConeWidthRadians) / 2;
    expect(areaOf(wide)).toBeCloseTo(areaOf(narrow), 6);

    // A flockmate ahead, between the two ranges, is noticed only by the narrow-eyed Boid.
    const between = (narrow.sightRange + wide.sightRange) / 2;
    const ahead = { x: 200 + between, y: 205, headingRadians: 0 };
    expect(turnFrom(narrow.genome, ahead)).not.toBe(0);
    expect(turnFrom(wide.genome, ahead)).toBe(0);
  });

  it("clamps a Sight Rating and Sight shape out of bounds, and Sight with them", () => {
    const boidWith = (genome: Partial<Genome>) =>
      createWorld({
        ...roomy,
        species: [{ name: "Blue", colour: "#7fd4ff", seed: genome }],
      }).snapshot().species[0]?.seed;
    const farAndNarrow = boidWith({ sightRating: 30, sightShape: -1 });
    const nearAndWide = boidWith({ sightRating: -5, sightShape: 3 });

    expect(farAndNarrow).toMatchObject({ sightRating: 20, sightShape: 0 });
    expect(nearAndWide).toMatchObject({ sightRating: 0, sightShape: 1 });

    const world = createWorld({
      ...roomy,
      boids: [
        { x: 100, y: 100, headingRadians: 0, genome: { sightRating: 30, sightShape: -1 } },
        { x: 300, y: 300, headingRadians: 0, genome: { sightRating: -5, sightShape: 3 } },
      ],
    });
    for (const boid of world.snapshot().boids) {
      expect(boid.sightRange).toBeGreaterThanOrEqual(10);
      expect(boid.sightRange).toBeLessThanOrEqual(150);
      expect(boid.sightConeWidthRadians).toBeGreaterThanOrEqual(Math.PI / 6);
      expect(boid.sightConeWidthRadians).toBeLessThanOrEqual(Math.PI * 2);
    }
  });

  it("keeps every Trait of a Seed within bounds a Boid can live with", () => {
    const seed = createWorld({
      ...roomy,
      species: [
        {
          name: "Blue",
          colour: "#7fd4ff",
          seed: { sprintRating: -2, size: 0, sightShape: 20, herding: NaN },
        },
      ],
    }).snapshot().species[0]?.seed;

    expect(seed?.sprintRating).toBeGreaterThanOrEqual(0);
    expect(seed?.size).toBeGreaterThan(0);
    expect(seed?.sightShape).toBeLessThanOrEqual(1);
    expect(Number.isFinite(seed?.herding)).toBe(true);
  });
});

describe("Species statistics", () => {
  it("average each Trait over the Species' living Boids", () => {
    const world = createWorld({
      ...unvaried,
      species: [
        { name: "Blue", colour: "#7fd4ff", seed: { sprintRating: 5, size: 4 } },
        { name: "Coral", colour: "#ff8a7a" },
      ],
      boids: [
        { x: 100, y: 100, headingRadians: 0 },
        { x: 300, y: 300, headingRadians: 0, genome: { sprintRating: 15, size: 6 } },
        { x: 100, y: 300, headingRadians: 0, genome: { sprintRating: 10 } },
      ],
    });

    const [blue, coral] = world.snapshot().species;
    expect(blue?.population).toBe(3);
    expect(blue?.averageTraits?.sprintRating).toBeCloseTo(10);
    // The third Boid's size comes from its Species' Seed.
    expect(blue?.averageTraits?.size).toBeCloseTo(14 / 3);
    expect(coral?.population).toBe(0);
    expect(coral?.averageTraits).toBeNull();
  });

  it("give every Trait a Spread of 0 for a Species whose Boids all share one Genome", () => {
    // Values that don't divide back exactly after summing, so only a careful Spread is exactly 0.
    const shared = { sprintRating: 0.1, size: 3.3, diet: 0.7, herding: 1.1 };
    const world = createWorld({
      ...unvaried,
      species: [
        { name: "Blue", colour: "#7fd4ff", seed: shared },
        { name: "Coral", colour: "#ff8a7a" },
      ],
      boids: [
        { x: 100, y: 100, headingRadians: 0 },
        { x: 200, y: 100, headingRadians: 0 },
        { x: 300, y: 100, headingRadians: 0 },
      ],
    });

    const [blue, coral] = world.snapshot().species;
    for (const name of TRAIT_NAMES) expect(blue?.traitSpread?.[name]).toBe(0);
    expect(coral?.traitSpread).toBeNull();
  });

  it("measure each Trait's Spread across the Species' living Boids", () => {
    const world = createWorld({
      ...roomy,
      species: [{ name: "Blue", colour: "#7fd4ff", seed: { sprintRating: 10, size: 4 } }],
      boids: [
        { x: 100, y: 100, headingRadians: 0, genome: { sprintRating: 5 } },
        { x: 300, y: 300, headingRadians: 0, genome: { sprintRating: 15 } },
      ],
    });

    const blue = world.snapshot().species[0];
    // Speed Ratings 5 and 15 lie 5 either side of their average of 10.
    expect(blue?.traitSpread?.sprintRating).toBeCloseTo(5);
    expect(blue?.traitSpread?.size).toBe(0);
  });

  it("show a Spread once Mutation has acted on a Species", () => {
    const world = createWorld({
      ...roomy,
      environment: { mutationRate: 0.1 },
      boids: [{ x: 200, y: 200, headingRadians: 0, energy: 5000 }],
    });
    expect(world.snapshot().species[0]?.traitSpread?.sprintRating).toBe(0);

    world.advance(3);

    const species = world.snapshot().species[0];
    expect(species?.population).toBeGreaterThan(1);
    expect(species?.traitSpread?.sprintRating).toBeGreaterThan(0);
    expect(species?.traitSpread?.size).toBeGreaterThan(0);
  });

  it("follow the population live as Boids are Spawned and removed", () => {
    const world = createWorld({
      ...roomy,
      species: [{ name: "Blue", colour: "#7fd4ff", seed: { sprintRating: 14 } }],
    });
    world.submit({ type: "spawn", tick: 0, speciesId: 0, x: 100, y: 100, count: 5, radius: 20 });
    world.submit({ type: "removeBoids", tick: 10, x: 0, y: 0, radius: 1000 });

    world.advance(1);
    expect(world.snapshot().species[0]?.population).toBe(5);
    // Near the Seed's sprint Rating, within the Boids' starting jitter of 2 Rating points.
    const average = world.snapshot().species[0]?.averageTraits?.sprintRating ?? NaN;
    expect(Math.abs(average - 14)).toBeLessThan(2);

    world.advance(10);
    expect(world.snapshot().species[0]?.population).toBe(0);
    expect(world.snapshot().species[0]?.averageTraits).toBeNull();
  });
});

describe("the Movement and Drives Traits", () => {
  it("starts a Plain Seed near the neutral value of each new Trait, never on it, the carnivore's Cruise speed slowed but not an ambusher's", () => {
    for (const seed of [PLAIN_HERBIVORE_SEED, PLAIN_CARNIVORE_SEED]) {
      expect(seed.cruiseSpeed).toBeGreaterThan(0);
      expect(seed.cruiseSpeed).toBeLessThan(1);
      expect(seed.hungerThreshold).toBeGreaterThan(0);
      expect(seed.hungerThreshold).toBeLessThan(0.25);
      expect(seed.alarmResponse).toBeGreaterThan(0);
      expect(seed.alarmResponse).toBeLessThan(0.5);
      expect(seed.confidenceResponse).toBeGreaterThan(0);
      expect(seed.confidenceResponse).toBeLessThan(0.25);
    }
    // The herbivore cruises near its sprint. The stage 3 retune slowed the plain carnivore's cruise,
    // so that a slow-cruising hunter is in reach of selection, but not below the story module's
    // ambusher cut-off of 0.5: no Species starts out an ambusher.
    expect(PLAIN_HERBIVORE_SEED.cruiseSpeed).toBeGreaterThan(0.75);
    expect(PLAIN_CARNIVORE_SEED.cruiseSpeed).toBeLessThan(PLAIN_HERBIVORE_SEED.cruiseSpeed);
    expect(PLAIN_CARNIVORE_SEED.cruiseSpeed).toBeGreaterThanOrEqual(0.5);
  });
});

describe("Feeding style", () => {
  it("starts the Plain herbivore Seed near the kill end of Feeding style, and the carnivore Seed between the ends, nearer killing", () => {
    expect(PLAIN_HERBIVORE_SEED.feedingStyle).toBeGreaterThan(0.9);
    expect(PLAIN_HERBIVORE_SEED.feedingStyle).toBeLessThan(1);
    // The stage 4 retune moved the carnivore off the kill end, so evolution can take a carnivore
    // Species towards drinking as well as killing. Its Bites still wound more than they drink.
    const carnivore = PLAIN_CARNIVORE_SEED.feedingStyle;
    expect(carnivore).toBeGreaterThan(0.5);
    expect(carnivore).toBeLessThan(PLAIN_HERBIVORE_SEED.feedingStyle);
    expect(killShareOf(carnivore)).toBeGreaterThan(drinkShareOf(carnivore));
    expect(drinkShareOf(carnivore)).toBeGreaterThan(0);
  });
});

describe("Starting Spread", () => {
  // Every Trait well inside its bounds, so that no constraint pulls the Spawned Boids' average off
  // the Seed.
  const seed: Genome = {
    sprintRating: 12,
    size: 6,
    sightRating: 8,
    sightShape: 0.5,
    biteRating: 12,
    toughnessRating: 8,
    staminaRating: 8,
    cruiseSpeed: 0.5,
    hungerThreshold: 0.5,
    alarmResponse: 1,
    confidenceResponse: 0.5,
    herding: 2,
    diet: 0.5,
    feedingStyle: 0.5,
    smallerAttitude: 0,
    similarAttitude: -1,
    largerAttitude: 1,
    dietAttitude: -2,
    smallFoodAttitude: 1,
    richFoodAttitude: 1,
    carcassAttitude: 0,
    playerAttitude: -2,
    thicketAttitude: 0,
  };
  const many = 300;
  const crowded = { ...roomy, width: 1000, height: 1000 };

  function expectSpreadAroundSeed(species: SpeciesSnapshot | undefined): void {
    expect(species?.population).toBe(many);
    for (const name of TRAIT_NAMES) {
      const range = TRAIT_BOUNDS[name].max - TRAIT_BOUNDS[name].min;
      const spread = species?.traitSpread?.[name] ?? NaN;
      const average = species?.averageTraits?.[name] ?? NaN;
      expect(spread, name).toBeGreaterThan(0);
      expect(spread, name).toBeLessThan(range / 4);
      expect(Math.abs(average - seed[name]), name).toBeLessThan(range / 50);
    }
  }

  it("starts a World's Boids with a Spread on every Trait, around their Species' Seed", () => {
    const world = createWorld({
      ...crowded,
      species: [{ name: "Blue", colour: "#7fd4ff", seed, boidCount: many }],
    });

    expectSpreadAroundSeed(world.snapshot().species[0]);
  });

  it("Spawns Boids with a Spread on every Trait, around their Species' Seed", () => {
    const world = createWorld({ ...crowded, species: [{ name: "Blue", colour: "#7fd4ff", seed }] });
    world.submit({
      type: "spawn",
      tick: 0,
      speciesId: 0,
      x: 500,
      y: 500,
      count: many,
      radius: 300,
    });

    world.advance(1);

    expectSpreadAroundSeed(world.snapshot().species[0]);
  });

  it("starts Boids placed without a Genome with a Spread on every Trait, around their Seed", () => {
    // In rows 30 apart, so that none starts on top of another.
    const boids: BoidPlacement[] = Array.from({ length: many }, (_, i) => ({
      x: 15 + (i % 30) * 30,
      y: 15 + Math.floor(i / 30) * 30,
      headingRadians: 0,
    }));
    const world = createWorld({
      ...crowded,
      species: [{ name: "Blue", colour: "#7fd4ff", seed }],
      boids,
    });

    expectSpreadAroundSeed(world.snapshot().species[0]);
  });

  it("Spawns exact copies of the Seed in an Environment with no Mutation", () => {
    const world = createWorld({
      ...roomy,
      environment: { mutationRate: 0 },
      species: [{ name: "Blue", colour: "#7fd4ff", seed, boidCount: 5 }],
    });
    world.submit({ type: "spawn", tick: 0, speciesId: 0, x: 200, y: 200, count: 5 });

    world.advance(1);

    const { boids } = world.snapshot();
    expect(boids).toHaveLength(10);
    for (const boid of boids) expect(boid.genome).toEqual(seed);
  });

  it("Spawns Boids with a wider Spread in an Environment with more Mutation", () => {
    const speedSpreadAt = (mutationRate: number) =>
      createWorld({
        ...crowded,
        environment: { mutationRate },
        species: [{ name: "Blue", colour: "#7fd4ff", seed, boidCount: many }],
      }).snapshot().species[0]?.traitSpread?.sprintRating ?? NaN;

    expect(speedSpreadAt(0.1)).toBeGreaterThan(speedSpreadAt(0.05) * 1.5);
  });

  it("draws starting Genomes from the World's Random Seed, so the same one replays them", () => {
    const startingGenomes = (randomSeed: number) => {
      const world = createWorld({
        ...roomy,
        randomSeed,
        species: [{ name: "Blue", colour: "#7fd4ff", seed, boidCount: 5 }],
      });
      world.submit({ type: "spawn", tick: 0, speciesId: 0, x: 200, y: 200, count: 5 });
      world.advance(1);
      return world.snapshot().boids.map((boid) => boid.genome);
    };

    expect(startingGenomes(7)).toEqual(startingGenomes(7));
    expect(startingGenomes(7)).not.toEqual(startingGenomes(8));
  });

  it("draws placed Boids' starting Genomes from the World's Random Seed, so the same one replays them", () => {
    const placedGenomes = (randomSeed: number) =>
      createWorld({
        ...roomy,
        randomSeed,
        species: [{ name: "Blue", colour: "#7fd4ff", seed }],
        boids: [
          { x: 100, y: 100, headingRadians: 0 },
          { x: 300, y: 300, headingRadians: 0 },
        ],
      })
        .snapshot()
        .boids.map((boid) => boid.genome);

    expect(placedGenomes(7)).toEqual(placedGenomes(7));
    expect(placedGenomes(7)).not.toEqual(placedGenomes(8));
  });

  it("keeps exactly the Genome a placed Boid is given", () => {
    const world = createWorld({
      ...roomy,
      species: [{ name: "Blue", colour: "#7fd4ff", seed }],
      boids: [
        { x: 100, y: 100, headingRadians: 0, genome: { sprintRating: 15, diet: 0.2 } },
        { x: 300, y: 300, headingRadians: 0, genome: seed },
      ],
    });

    const [given, asSeed] = world.snapshot().boids;
    expect(given?.genome).toEqual({ ...seed, sprintRating: 15, diet: 0.2 });
    expect(asSeed?.genome).toEqual(seed);
  });
});
