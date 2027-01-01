import { describe, expect, it } from "vitest";
import { LAST_GASP } from "../../tests/seamHelpers";
import {
  CARCASS_ENERGY_PER_MASS,
  createWorld,
  ENVIRONMENT_BOUNDS,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  STARVING_ENERGY_PER_HEALTH,
  TRAIT_BOUNDS,
  type BoidPlacement,
  type Diet,
  type Genome,
} from ".";

const EAST = 0;
const DEAD = 0;
const EATERS = 1;
// A roomy walled World with two Species, so a Boid of one can eat a Carcass of the other.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  species: [
    { name: "Doomed", colour: "#7fd4ff" },
    { name: "Scavengers", colour: "#ff7f7f", seed: { diet: "carnivore" } },
  ],
} as const;

/** The two Species, with Species `id` of Diet `diet`. */
function speciesWith(id: number, diet: Diet) {
  return roomy.species.map((definition, i) =>
    i === id ? { ...definition, seed: { diet } } : definition,
  );
}

function placed(
  speciesId: number,
  x: number,
  y: number,
  genome: Partial<Genome> = {},
  energy?: number,
  health?: number,
): BoidPlacement {
  return {
    x,
    y,
    headingRadians: EAST,
    speciesId,
    // No Toughness unless a test gives some, so a Boid's Mass is set by its size alone.
    genome: { toughnessRating: 0, ...genome },
    ...(energy !== undefined && { energy }),
    ...(health !== undefined && { health }),
  };
}

// Eats Carcasses it touches; slow, so it stays touching the one beside it for the whole run. Of
// Mass 1, like a default Seed's Boid.
const SCAVENGER: Partial<Genome> = {
  diet: "carnivore",
  carcassAttitude: 1,
  sprintRating: 0,
  size: 4,
};

interface Feast {
  /**
   * Energy the eater gained from the Carcass, counting what is still in its Gut: its Energy against
   * a run where it ignores Carcasses.
   */
  readonly eaterGain: number;
  /** Energy the Carcass lost to Mouthfuls: its Energy against a run with no eater beside it. */
  readonly carcassLoss: number;
}

/**
 * A Boid of `eaterSpecies` and `eater` Traits beside a Boid of DEAD that dies on the first tick,
 * run for `ticks` ticks of eating its Carcass. Moving is free, so that standing still to eat saves
 * nothing, and spending never depends on where a Boid goes: the comparison runs isolate what eating
 * did.
 */
function feast(eater: Partial<Genome>, ticks: number, eaterSpecies = EATERS): Feast {
  function run(eaterGenome: Partial<Genome>, withEater: boolean) {
    const world = createWorld({
      ...roomy,
      species: speciesWith(eaterSpecies, eater.diet ?? "carnivore"),
      environment: { movementCost: 0 },
      boids: [
        { ...placed(DEAD, 500, 500, {}), ...LAST_GASP },
        ...(withEater ? [placed(eaterSpecies, 497, 500, eaterGenome)] : []),
      ],
    });
    // The first tick kills the Boid and leaves its Carcass; eating starts on the next.
    world.advance(1 + ticks);
    const { boids, carcasses } = world.snapshot();
    const survivor = boids[0];
    return {
      eaterEnergy: (survivor?.energy ?? NaN) + (survivor?.gut ?? NaN),
      carcassEnergy: carcasses[0]?.energy ?? 0,
    };
  }
  const eating = run(eater, true);
  const ignoring = run({ ...eater, carcassAttitude: 0 }, true);
  const alone = run(eater, false);
  return {
    eaterGain: eating.eaterEnergy - ignoring.eaterEnergy,
    carcassLoss: alone.carcassEnergy - eating.carcassEnergy,
  };
}

describe("Carcasses", () => {
  it("every Death leaves a Carcass where the Boid died, holding Energy in proportion to its Mass", () => {
    const world = createWorld({
      ...roomy,
      boids: [
        { ...placed(DEAD, 200, 500, { size: 4 }), ...LAST_GASP },
        { ...placed(DEAD, 800, 500, { size: 8 }), ...LAST_GASP },
      ],
    });
    world.advance(1);

    const { boids, carcasses } = world.snapshot();
    expect(boids).toHaveLength(0);
    expect(carcasses).toHaveLength(2);
    const [small, big] = carcasses;
    // Where it got to on its last tick of moving, within a tick's travel of where it started.
    expect(Math.abs((small?.x ?? NaN) - 200)).toBeLessThanOrEqual(2);
    expect(Math.abs((big?.x ?? NaN) - 800)).toBeLessThanOrEqual(2);
    expect(small?.size).toBe(4);
    expect(small?.speciesId).toBe(DEAD);
    expect(small?.energy).toBeGreaterThan(0);
    // Twice the size is four times the Mass.
    expect(big?.energy).toBeCloseTo(4 * (small?.energy ?? NaN), 9);
  });

  // A Carcass also holds whatever Energy its Boid had left, but a Boid starves only once its Energy
  // has run out, so after starvation that part is always nothing. This pins down that it adds
  // nothing, and that nothing comes off for a Boid placed owing Energy.
  it("a Boid starves with no Energy left over, so its Carcass holds its Mass's worth alone", () => {
    const world = createWorld({
      ...roomy,
      boids: [
        { ...placed(DEAD, 200, 500, { size: 4 }), ...LAST_GASP },
        { ...placed(DEAD, 500, 500, { size: 4 }, 0), health: LAST_GASP.health },
        { ...placed(DEAD, 800, 500, { size: 4 }, -50), health: LAST_GASP.health },
      ],
    });
    world.advance(1);

    const [barelyAlive, empty, owing] = world.snapshot().carcasses;
    expect(barelyAlive?.energy).toBeGreaterThan(0);
    expect(empty?.energy).toBeCloseTo(barelyAlive?.energy ?? NaN, 9);
    expect(owing?.energy).toBeCloseTo(barelyAlive?.energy ?? NaN, 9);
  });

  it("a Boid that dies with a meal in its Gut leaves that in its Carcass too", () => {
    /** The Energy of the Carcass a Boid leaves, dying on its first tick, and the Food it ate. */
    function deathOnFood(withFood: boolean) {
      const world = createWorld({
        ...roomy,
        // So fast, with moving so dear, that a tick of Digestion can't save it.
        environment: { foodRegrowthRate: 0, movementCost: ENVIRONMENT_BOUNDS.movementCost.max },
        ...(withFood && { foodPatches: [{ x: 500, y: 500, radius: 0.01 }] }),
        boids: [
          { ...placed(DEAD, 500, 500, { diet: "herbivore", sprintRating: 20 }), ...LAST_GASP },
        ],
      });
      const foodAtStart = world.snapshot().food[0]?.energy ?? 0;
      world.advance(1);
      const { boids, carcasses, food } = world.snapshot();
      expect(boids).toHaveLength(0);
      return {
        carcassEnergy: carcasses[0]?.energy ?? NaN,
        eaten: foodAtStart - (food[0]?.energy ?? 0),
      };
    }

    const fed = deathOnFood(true);
    const unfed = deathOnFood(false);
    expect(fed.eaten).toBeGreaterThan(0);
    const fromGut = fed.carcassEnergy - unfed.carcassEnergy;
    // What it ate, less the little it digested before it died.
    expect(fromGut).toBeGreaterThan(0);
    expect(fromGut).toBeLessThan(fed.eaten);
    expect(fromGut).toBeGreaterThan(fed.eaten / 2);
  });

  // Health grows faster than Mass and meat only with it, so the most burnt is by the heaviest Boid.
  // Were that ever more than its meat, its Carcass would be floored at nothing.
  it("the heaviest Boid the bounds allow, starved from whole, still leaves a Carcass", () => {
    const heaviest: Genome = {
      ...PLAIN_HERBIVORE_SEED,
      size: TRAIT_BOUNDS.size.max,
      toughnessRating: TRAIT_BOUNDS.toughnessRating.max,
    };
    const { mass, maxHealth } = massLawsOf(heaviest);
    const world = createWorld({
      ...roomy,
      // No Food grows, so it never eats.
      environment: { foodRegrowthRate: 0 },
      boids: [{ ...placed(DEAD, 500, 500, heaviest), energy: 0 }],
    });
    expect(world.snapshot().boids[0]?.health).toBe(maxHealth);
    for (let ticks = 0; ticks < 20_000 && world.snapshot().boids.length > 0; ticks++) {
      world.advance(1);
    }

    const { carcasses, tallies } = world.snapshot();
    expect(tallies.starvations).toBe(1);
    const meatLeft = mass * CARCASS_ENERGY_PER_MASS - maxHealth * STARVING_ENERGY_PER_HEALTH;
    expect(carcasses[0]?.energyAtDeath).toBeGreaterThan(0);
    expect(carcasses[0]?.energyAtDeath).toBeCloseTo(meatLeft, 6);
  });

  it("Carcasses fade within 30 to 60 seconds by default", () => {
    const { carcassFadeTicks } = createWorld(roomy).snapshot().environment;

    expect(carcassFadeTicks).toBeGreaterThanOrEqual(30 * 60);
    expect(carcassFadeTicks).toBeLessThanOrEqual(60 * 60);
  });

  it("a Carcass fades steadily to nothing over the Environment's Carcass fade time", () => {
    const carcassFadeTicks = 600;
    const world = createWorld({
      ...roomy,
      environment: { carcassFadeTicks },
      boids: [{ ...placed(DEAD, 500, 500, {}), ...LAST_GASP }],
    });
    world.advance(1);
    const left = world.snapshot().carcasses[0]?.energy ?? NaN;

    world.advance(carcassFadeTicks / 2);
    expect(world.snapshot().carcasses[0]?.energy).toBeCloseTo(left / 2, 9);
    world.advance(carcassFadeTicks / 2 - 1);
    expect(world.snapshot().carcasses).toHaveLength(1);
    world.advance(1);
    expect(world.snapshot().carcasses).toHaveLength(0);
  });

  it("fades by default over its Environment's Carcass fade time, lasting a while", () => {
    const world = createWorld({
      ...roomy,
      boids: [{ ...placed(DEAD, 500, 500, {}), ...LAST_GASP }],
    });
    world.advance(1);
    const { carcassFadeTicks } = world.snapshot().environment;
    // Coarse, so that tuning the default doesn't break it: long enough for scavengers to find.
    expect(carcassFadeTicks).toBeGreaterThanOrEqual(10 * 60);

    world.advance(carcassFadeTicks / 2);
    expect(world.snapshot().carcasses).toHaveLength(1);
    world.advance(carcassFadeTicks);
    expect(world.snapshot().carcasses).toHaveLength(0);
  });

  it("fades at a new rate from the tick a setEnvironment action is stamped with", () => {
    const world = createWorld({
      ...roomy,
      environment: { carcassFadeTicks: 1000 },
      boids: [{ ...placed(DEAD, 500, 500, {}), ...LAST_GASP }],
    });
    world.submit({ type: "setEnvironment", tick: 101, environment: { carcassFadeTicks: 2000 } });
    world.advance(1);
    const left = world.snapshot().carcasses[0]?.energy ?? NaN;

    // 100 ticks at a tenth of the Carcass per 100 ticks, then 200 at half that.
    world.advance(300);
    expect(world.snapshot().carcasses[0]?.energy).toBeCloseTo(left * 0.8, 9);
  });

  it("a carnivore whose Attitude towards Carcasses is to chase eats one it touches in Mouthfuls, keeping all the Energy eaten, and a herbivore leaves it", () => {
    const carnivore = feast(SCAVENGER, 20);
    const herbivore = feast({ ...SCAVENGER, diet: "herbivore" }, 20);

    expect(carnivore.carcassLoss).toBeGreaterThan(0);
    expect(carnivore.eaterGain).toBeCloseTo(carnivore.carcassLoss, 9);
    expect(herbivore.carcassLoss).toBe(0);
    expect(herbivore.eaterGain).toBe(0);
  });

  it("sets how fast a Carcass is eaten by the eater's Mass, not its Bite", () => {
    const plain = feast(SCAVENGER, 20);
    expect(feast({ ...SCAVENGER, biteRating: 20 }, 20).carcassLoss).toBeCloseTo(
      plain.carcassLoss,
      9,
    );
    expect(feast({ ...SCAVENGER, size: 8 }, 20).carcassLoss).toBeGreaterThan(plain.carcassLoss);
  });

  it("a Boid eating a Carcass reports a Carcass, with no Food Richness", () => {
    const world = createWorld({
      ...roomy,
      environment: { movementCost: 0 },
      boids: [{ ...placed(DEAD, 500, 500, {}), ...LAST_GASP }, placed(EATERS, 497, 500, SCAVENGER)],
    });
    // The first tick kills the Boid and leaves its Carcass; the eater takes a Mouthful on the next.
    world.advance(1);
    expect(world.snapshot().boids[0]?.eatingWhat).toBeNull();
    world.advance(1);
    const [eater] = world.snapshot().boids;
    expect(eater?.eating).toBe(true);
    expect(eater?.eatingWhat).toEqual({ type: "carcass" });
  });

  it("a Boid that ignores or flees Carcasses never eats one", () => {
    expect(feast({ ...SCAVENGER, carcassAttitude: 0 }, 20).carcassLoss).toBe(0);
    expect(feast({ ...SCAVENGER, carcassAttitude: -1 }, 20).carcassLoss).toBe(0);
  });

  it("a Boid never eats the Carcass of its own Species", () => {
    const sameSpecies = feast(SCAVENGER, 20, DEAD);
    expect(sameSpecies.carcassLoss).toBe(0);
    expect(sameSpecies.eaterGain).toBe(0);
  });

  it("Boids eating one Carcass share what is left in proportion to their Mouthfuls, and leave nothing behind", () => {
    // Mass 0.25, whose Mouthful is less than a size-2 Carcass holds, and Mass 4, whose Mouthful is
    // more, so capped at all there is. The Boid that leaves it is placed with no Health, so it dies
    // of its wounds rather than being swallowed by the big eater.
    const small = placed(EATERS, 499, 500, { ...SCAVENGER, size: 2 });
    const big = placed(EATERS, 503, 500, { ...SCAVENGER, size: 8 });
    /**
     * What the Carcass held once it was left, and what each eater gained in the next tick from
     * eating it, counting what is in its Gut, where eating puts Energy before Digestion does.
     */
    function eatOneCarcass(eaters: BoidPlacement[]) {
      const world = createWorld({
        ...roomy,
        environment: { movementCost: 0 },
        boids: [placed(DEAD, 500, 500, { size: 2 }, 0, 0), ...eaters],
      });
      world.advance(1);
      const held = world.snapshot().carcasses[0]?.energy ?? NaN;
      const before = world.snapshot().boids.map((boid) => boid.energy + boid.gut);
      world.advance(1);
      const { boids, carcasses } = world.snapshot();
      const gains = boids.map((boid, i) => boid.energy + boid.gut - (before[i] ?? NaN));
      return { held, gains, carcassesLeft: carcasses.length };
    }

    // Alone, the small Boid takes a whole Mouthful and leaves some behind.
    const alone = eatOneCarcass([small]);
    expect(alone.carcassesLeft).toBe(1);
    const mouthful = alone.gains[0] ?? NaN;
    expect(mouthful).toBeGreaterThan(0);
    expect(mouthful).toBeLessThan(alone.held / 2);

    const together = eatOneCarcass([small, big]);
    expect(together.held).toBeLessThan(25);
    expect(together.carcassesLeft).toBe(0);
    const [fromSmall = NaN, fromBig = NaN] = together.gains;
    // Each gained its share of what the Carcass held, less one tick of living, which costs far less
    // than one Energy.
    const { held } = together;
    const asked = mouthful + held;
    expect(fromSmall).toBeGreaterThan((held * mouthful) / asked - 0.5);
    expect(fromSmall).toBeLessThan((held * mouthful) / asked + 0.05);
    expect(fromBig).toBeGreaterThan((held * held) / asked - 0.5);
    expect(fromBig).toBeLessThan((held * held) / asked);
  });
});

describe("Attitude towards Carcasses", () => {
  // A Boid at (500, 500) heading east, and a Boid that dies on the first tick at (x, y).
  function boidNearOneCarcass(
    carcassX: number,
    carcassY: number,
    carcassAttitude: number,
    observerSpecies = EATERS,
    ticks = 25,
  ) {
    const world = createWorld({
      ...roomy,
      species: speciesWith(observerSpecies, "carnivore"),
      boids: [
        { ...placed(DEAD, carcassX, carcassY, {}), ...LAST_GASP },
        placed(observerSpecies, 500, 500, { carcassAttitude }),
      ],
    });
    world.advance(ticks);
    const { boids, carcasses } = world.snapshot();
    expect(carcasses).toHaveLength(1);
    const boid = boids[0];
    const carcass = carcasses[0];
    return {
      x: boid?.x ?? NaN,
      y: boid?.y ?? NaN,
      distance: Math.hypot(
        (boid?.x ?? NaN) - (carcass?.x ?? NaN),
        (boid?.y ?? NaN) - (carcass?.y ?? NaN),
      ),
    };
  }

  it("a Boid with a positive Attitude towards Carcasses steers towards a Carcass in its Sight", () => {
    // Ahead and off to one side, inside the default Sight range and cone.
    const ignoring = boidNearOneCarcass(530, 470, 0);
    const chasing = boidNearOneCarcass(530, 470, 2);
    expect(chasing.distance).toBeLessThan(ignoring.distance - 5);
  });

  it("a Boid with a negative Attitude towards Carcasses steers away from a Carcass in its Sight", () => {
    const ignoring = boidNearOneCarcass(530, 470, 0);
    const fleeing = boidNearOneCarcass(530, 470, -2);
    expect(fleeing.distance).toBeGreaterThan(ignoring.distance + 5);
  });

  it("a Boid doesn't react to a Carcass outside its Sight", () => {
    // Straight behind it, outside the default Sight cone.
    const ignoring = boidNearOneCarcass(460, 500, 0);
    const chasing = boidNearOneCarcass(460, 500, 2);
    expect(chasing).toEqual(ignoring);
  });

  it("a Boid doesn't react to a Carcass of its own Species, which it never eats", () => {
    const ignoring = boidNearOneCarcass(530, 470, 0, DEAD);
    const chasing = boidNearOneCarcass(530, 470, 2, DEAD);
    expect(chasing).toEqual(ignoring);
  });
});
