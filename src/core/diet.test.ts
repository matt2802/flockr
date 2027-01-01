import { describe, expect, it } from "vitest";
import {
  createWorld,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  SPECIATION_CHECK_TICKS,
  type BoidPlacement,
  type Genome,
  type InitialConditions,
  type WorldSnapshot,
} from ".";

const EAST = 0;
const GRAZERS = 0;
const HUNTERS = 1;
const OTHERS = 2;

// A roomy walled World where no Food grows and nothing mutates: a herbivore Species, a carnivore
// one and a second herbivore one.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  environment: { foodRegrowthRate: 0, mutationRate: 0 },
  species: [
    { name: "Grazers", colour: "#7f9fff", seed: PLAIN_HERBIVORE_SEED },
    { name: "Hunters", colour: "#ff7f7f", seed: PLAIN_CARNIVORE_SEED },
    { name: "Others", colour: "#d4ff7f", seed: PLAIN_HERBIVORE_SEED },
  ],
} as const satisfies InitialConditions;

/** Chases every Boid it sees as hard as the bounds allow, if its Diet lets it. */
const CHASES_ALL: Partial<Genome> = {
  smallerAttitude: 5,
  similarAttitude: 5,
  largerAttitude: 5,
  dietAttitude: 5,
};

/** So little Energy and Health that the Boid starves on its first Tick. */
const LAST_GASP = { energy: 0, health: 1e-12 } as const;

function placed(
  speciesId: number,
  x: number,
  y: number,
  genome: Partial<Genome> = {},
  energy?: number,
): BoidPlacement {
  return {
    x,
    y,
    headingRadians: EAST,
    speciesId,
    genome,
    ...(energy !== undefined && { energy }),
  };
}

function after(
  boids: readonly BoidPlacement[],
  ticks: number,
  conditions: Partial<InitialConditions> = {},
): WorldSnapshot {
  const world = createWorld({ ...roomy, boids, ...conditions });
  world.advance(ticks);
  return world.snapshot();
}

describe("a Boid's Diet", () => {
  describe("whom it chases", () => {
    /**
     * The first Boid's heading with `other` ahead of it and to the north, or far out of its Sight.
     */
    function heading(watcher: BoidPlacement, other: number, inSight: boolean, ticks: number) {
      const at = inSight ? { x: 530, y: 480 } : { x: 100, y: 900 };
      return after([watcher, placed(other, at.x, at.y)], ticks).boids[0]?.headingRadians;
    }

    it("a herbivore never chases a Boid, whatever its Attitudes", () => {
      const grazer = placed(GRAZERS, 500, 500, CHASES_ALL);
      for (const other of [HUNTERS, OTHERS]) {
        const headingWithPreyInSight = heading(grazer, other, true, 60);
        const headingAlone = heading(grazer, other, false, 60);
        expect(headingWithPreyInSight).toBe(headingAlone);
      }

      const hunter = placed(HUNTERS, 500, 500, CHASES_ALL);
      expect(heading(hunter, OTHERS, true, 60)).not.toBe(heading(hunter, OTHERS, false, 60));
    });

    it("a herbivore's pull towards one Cue still weakens its flight from another", () => {
      // Light and slow, and its Attitudes weak, so its Turning Circle doesn't cut either turn
      // short.
      const nimble = { size: 2, sprintRating: 0 };
      /** How far the grazer turns from a carnivore its size, in a tick. */
      function turnAway(similarAttitude: number): number {
        const grazer = placed(GRAZERS, 500, 500, {
          ...nimble,
          similarAttitude,
          dietAttitude: -0.15,
        });
        const headingWith = (x: number, y: number) =>
          after([grazer, placed(HUNTERS, x, y, nimble)], 1).boids[0]?.headingRadians ?? NaN;
        return headingWith(530, 480) - headingWith(100, 900);
      }

      expect(turnAway(0.1)).toBeGreaterThan(0);
      expect(turnAway(0.1)).toBeLessThan(turnAway(0));
    });
  });

  it("a herbivore touching a much smaller Boid doesn't swallow it, and never starts a fight", () => {
    const giant = { ...CHASES_ALL, size: 12, biteRating: 20, carcassAttitude: 5 };
    const tiny = placed(OTHERS, 505, 500, { size: 1 });
    const { tallies } = after([placed(GRAZERS, 500, 500, giant), tiny], 1);
    expect(tallies.swallows).toBe(0);
    expect(tallies.bites).toBe(0);

    // A carnivore of the same build swallows it, or fights a Boid too big to swallow.
    expect(after([placed(HUNTERS, 500, 500, giant), tiny], 1).tallies.swallows).toBe(1);
    const medium = placed(OTHERS, 505, 500, { size: 10 });
    expect(after([placed(GRAZERS, 500, 500, giant), medium], 1).tallies.bites).toBe(0);
    expect(after([placed(HUNTERS, 500, 500, giant), medium], 1).tallies.bites).toBeGreaterThan(0);
  });

  it("a Seed's Attitudes its Diet can't use are held at 0, and stay there through Mutation", () => {
    const world = createWorld({
      ...roomy,
      environment: { foodRegrowthRate: 0, mutationRate: 0.5 },
      species: [
        { ...roomy.species[GRAZERS], seed: { ...PLAIN_HERBIVORE_SEED, carcassAttitude: 5 } },
        {
          ...roomy.species[HUNTERS],
          seed: { ...PLAIN_CARNIVORE_SEED, smallFoodAttitude: 5, richFoodAttitude: 5 },
        },
      ],
      // Spawned, so jittered from their Seeds, with the Energy for a long line of Children.
      boids: [GRAZERS, HUNTERS].map((speciesId) => ({
        x: 200 + 600 * speciesId,
        y: 500,
        headingRadians: EAST,
        speciesId,
        energy: 1e6,
      })),
    });
    expect(world.snapshot().species[GRAZERS]?.seed.carcassAttitude).toBe(0);
    for (const speciesId of [GRAZERS, HUNTERS]) {
      const reproduced = () =>
        world
          .snapshot()
          .boids.filter((boid) => boid.speciesId === speciesId && boid.lineageDepth > 0).length;
      for (let waits = 0; waits < 100 && reproduced() < 20; waits++) world.advance(100);
      expect(reproduced()).toBeGreaterThanOrEqual(20);
    }

    const after20Reproductions = world.snapshot();
    for (const { genome } of after20Reproductions.boids) {
      if (genome.diet === "herbivore") expect(genome.carcassAttitude).toBe(0);
      else expect([genome.smallFoodAttitude, genome.richFoodAttitude]).toEqual([0, 0]);
    }
  });

  describe("what it eats", () => {
    // Standing where a Boid of another Species starves on the first Tick.
    const overACarcass = (speciesId: number, genome: Partial<Genome> = {}) =>
      after(
        [placed(speciesId, 500, 500, genome), { ...placed(OTHERS, 500, 500), ...LAST_GASP }],
        5,
      );

    it("a herbivore given a Carcass Attitude leaves a Carcass it stands on", () => {
      const grazer = overACarcass(GRAZERS, { carcassAttitude: 5 });
      expect(grazer.carcasses).toHaveLength(1);
      expect(grazer.tallies.carcassMouthfuls).toBe(0);
    });

    it("a carnivore given Food Attitudes leaves Food it stands on", () => {
      const overFood = (speciesId: number) =>
        after([placed(speciesId, 500, 500, { smallFoodAttitude: 5, richFoodAttitude: 5 })], 5, {
          foodPatches: [{ x: 500, y: 500, radius: 0.01 }],
        });
      expect(overFood(GRAZERS).tallies.foodMouthfuls).toBeGreaterThan(0);
      expect(overFood(HUNTERS).tallies.foodMouthfuls).toBe(0);
    });

    it("each Diet keeps all the Energy of what it eats", () => {
      const grazer = after([placed(GRAZERS, 500, 500)], 200, {
        foodPatches: [{ x: 500, y: 500, radius: 60 }],
      });
      expect(grazer.tallies.foodTaken).toBeGreaterThan(0);
      expect(grazer.tallies.foodKept).toBe(grazer.tallies.foodTaken);

      const scavenger = overACarcass(HUNTERS);
      expect(scavenger.tallies.carcassTaken).toBeGreaterThan(0);
      expect(scavenger.tallies.carcassKept).toBe(scavenger.tallies.carcassTaken);
    });
  });

  it("a Child and a founded Species have their parent's Diet", () => {
    // Two groups far apart in size in each of two Species, fed enough to reproduce at once.
    const groups = [GRAZERS, HUNTERS].flatMap((speciesId) =>
      Array.from({ length: 40 }, (_, n) =>
        placed(
          speciesId,
          50 + 45 * (n % 20),
          100 + 600 * speciesId + 50 * Math.floor(n / 20),
          {
            size: n % 2 === 0 ? 3 : 11,
            smallerAttitude: 0,
            similarAttitude: 0,
            carcassAttitude: 0,
          },
          1000,
        ),
      ),
    );
    const { species, boids } = after(groups, SPECIATION_CHECK_TICKS);
    const dietOf = (speciesId: number | null) => species[speciesId ?? -1]?.seed.diet;

    const founded = species.filter(({ parentSpeciesId }) => parentSpeciesId !== null);
    expect(founded.map(({ parentSpeciesId }) => parentSpeciesId)).toEqual([GRAZERS, HUNTERS]);
    for (const { seed, parentSpeciesId } of founded)
      expect(seed.diet).toBe(dietOf(parentSpeciesId));
    expect(founded.map(({ seed }) => seed.diet)).toEqual(["herbivore", "carnivore"]);

    const children = boids.filter(({ lineageDepth }) => lineageDepth > 0);
    expect(new Set(children.map(({ genome }) => genome.diet)).size).toBe(2);
    for (const { genome, speciesId } of children) expect(genome.diet).toBe(dietOf(speciesId));
  });

  it("a carnivore stays one when a Boid before it is removed, and so does its Child", () => {
    const doomed = placed(GRAZERS, 100, 100);
    const hunter = placed(HUNTERS, 500, 500, CHASES_ALL);
    const hunt = createWorld({ ...roomy, boids: [doomed, hunter, placed(OTHERS, 505, 500)] });
    hunt.submit({ type: "removeBoids", tick: 0, x: 100, y: 100, radius: 20 });
    hunt.advance(2);
    const afterwards = hunt.snapshot();
    expect(afterwards.boids.map(({ speciesId }) => speciesId)).toEqual([HUNTERS, OTHERS]);
    expect(afterwards.tallies.bites).toBeGreaterThan(0);

    const parent = placed(HUNTERS, 500, 500, {}, 1000);
    const reproducing = createWorld({ ...roomy, boids: [doomed, parent] });
    reproducing.submit({ type: "removeBoids", tick: 0, x: 100, y: 100, radius: 20 });
    reproducing.advance(2);
    const family = reproducing.snapshot().boids;
    expect(family.map(({ lineageDepth }) => lineageDepth)).toContain(1);
    for (const { genome } of family) expect(genome.diet).toBe("carnivore");
  });

  it("a placed Boid can't have another Diet than its Species'", () => {
    const carnivorePlacedInAHerbivoreSpecies = {
      ...roomy,
      boids: [placed(GRAZERS, 500, 500, PLAIN_CARNIVORE_SEED)],
    };
    expect(() => createWorld(carnivorePlacedInAHerbivoreSpecies)).toThrow("Diet is its Species'");
  });

  it("a Species created without a kind is a herbivore, and one of each kind is that kind", () => {
    const world = createWorld({ ...roomy, species: [] });
    world.submit({ type: "createSpecies", tick: 0, name: "Plain", colour: "#ffffff" });
    for (const kind of ["herbivore", "carnivore"] as const) {
      world.submit({ type: "createSpecies", tick: 0, name: kind, colour: "#ffffff", kind });
    }
    world.advance(1);
    const diets = world.snapshot().species.map(({ seed }) => seed.diet);
    expect(diets).toEqual(["herbivore", "herbivore", "carnivore"]);
  });

  it("an Extinct carnivore Species Spawned again has carnivore Boids", () => {
    const world = createWorld({
      ...roomy,
      boids: [{ ...placed(HUNTERS, 500, 500), ...LAST_GASP }],
    });
    world.advance(1);
    expect(world.snapshot().species[HUNTERS]?.extinct).toBe(true);
    world.submit({ type: "spawn", tick: 1, speciesId: HUNTERS, x: 500, y: 500, count: 3 });
    world.advance(1);
    const diets = world.snapshot().boids.map(({ genome }) => genome.diet);
    expect(diets).toEqual(["carnivore", "carnivore", "carnivore"]);
  });
});
