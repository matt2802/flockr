import { describe, expect, it } from "vitest";
import {
  CARCASS_ENERGY_PER_MASS,
  createWorld,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  STARVING_ENERGY_PER_HEALTH,
  SWALLOW_MASS_RATIO,
  type BoidPlacement,
  type Genome,
  type WorldSnapshot,
} from ".";

const EAST = 0;
const WHALES = 0;
const FLIES = 1;
const MIDS = 2;

// A roomy walled World where Food never regrows, with whales, flies and middling whales as three
// Species, so a Boid of one can swallow a Boid of another.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  environment: { foodRegrowthRate: 0, mutationRate: 0 },
  species: [
    { name: "Whales", colour: "#7f9fff", seed: { diet: "carnivore" } },
    { name: "Flies", colour: "#d4ff7f" },
    { name: "Mids", colour: "#ff7f7f", seed: { diet: "carnivore" } },
  ],
} as const;

// All but stands still, so Boids placed touching stay touching, and steers by no drive.
const STILL: Partial<Genome> = {
  sprintRating: 0,
  confidenceResponse: 0,
  alarmResponse: 0,
  herding: 0,
};

/** Eats meat, and Bites nothing: every Attitude towards Boids 0, Bite 0. */
const WHALE: Genome = {
  ...PLAIN_HERBIVORE_SEED,
  ...STILL,
  size: 5,
  toughnessRating: 0,
  diet: "carnivore",
  carcassAttitude: 1,
  smallerAttitude: 0,
  similarAttitude: 0,
  largerAttitude: 0,
  dietAttitude: 0,
  biteRating: 0,
};

/** A plain herbivore of size 2 and no Toughness, which chases no Boid. */
const FLY: Genome = { ...PLAIN_HERBIVORE_SEED, ...STILL, size: 2, toughnessRating: 0 };

/** The Mass of a Boid of `genome`, by the core's own laws. */
const massOf = (genome: Genome): number => massLawsOf(genome).mass;

/**
 * The size of a Boid with no Toughness whose Mass is `share` of `swallower`'s: Mass grows with the
 * square of size, so it is found from a Boid of size 1.
 */
function sizeForShareOf(swallower: Genome, share: number): number {
  const massAtSizeOne = massOf({ ...swallower, size: 1, toughnessRating: 0 });
  return Math.sqrt((share * massOf(swallower)) / massAtSizeOne);
}

function placed(speciesId: number, x: number, genome: Genome, energy = 1, y = 500): BoidPlacement {
  return { x, y, headingRadians: EAST, speciesId, genome, energy };
}

/**
 * The Boids in `snapshot`, sorted by where they are, so placement order can't show. Their exact
 * places are left out: each Boid's wander is drawn in placement order, so they shift a little.
 */
function byPosition(snapshot: WorldSnapshot) {
  return [...snapshot.boids]
    .sort((a, b) => a.x - b.x || a.y - b.y)
    .map(({ speciesId, genome, energy, gut, health }) => ({
      speciesId,
      size: genome.size,
      energy,
      gut,
      health,
    }));
}

describe("Swallowing", () => {
  it("a Boid that eats meat swallows a Boid of another Species it touches, of at most SWALLOW_MASS_RATIO its Mass", () => {
    expect(massOf(FLY)).toBeLessThanOrEqual(SWALLOW_MASS_RATIO * massOf(WHALE));
    const flyEnergy = 20;
    const world = createWorld({
      ...roomy,
      boids: [placed(WHALES, 500, WHALE), placed(FLIES, 504, FLY, flyEnergy)],
    });
    world.advance(1);
    const { boids, carcasses, tallies } = world.snapshot();
    const worth = massOf(FLY) * CARCASS_ENERGY_PER_MASS + flyEnergy;

    expect(boids.map((boid) => boid.speciesId)).toEqual([WHALES]);
    expect(tallies.swallows).toBe(1);
    expect(carcasses).toHaveLength(0);
    expect(tallies.bites).toBe(0);
    expect(tallies.swallowTaken).toBeCloseTo(worth, 9);
    expect(tallies.swallowKept).toBeCloseTo(tallies.swallowTaken * 1, 9);
    expect(boids[0]?.eating).toBe(false);
    const meat = tallies.foodWeb[WHALES]?.meat.find((entry) => entry.speciesId === FLIES);
    expect(meat?.swallowKept).toBeGreaterThan(0);
    expect(meat?.kills).toBe(1);
    expect(meat?.packKills).toBe(0);
  });

  it("a starving Boid swallowed is worth what its Carcass would have been", () => {
    const world = createWorld({
      ...roomy,
      species: [{ ...roomy.species[WHALES], seed: WHALE }, roomy.species[FLIES]],
      boids: [placed(FLIES, 500, FLY, 0)],
    });
    const { maxHealth } = massLawsOf(FLY);
    // Starving until half its Health is burnt.
    while ((world.snapshot().boids[0]?.health ?? 0) > maxHealth / 2) world.advance(1);
    const [fly] = world.snapshot().boids;
    const healthBurnt = maxHealth - (fly?.health ?? NaN);
    expect(healthBurnt).toBeGreaterThan(0);

    world.submit({
      type: "spawn",
      tick: world.snapshot().tick,
      speciesId: WHALES,
      x: fly?.x ?? NaN,
      y: fly?.y ?? NaN,
    });
    world.advance(1);
    const { tallies } = world.snapshot();
    const burnt = healthBurnt * STARVING_ENERGY_PER_HEALTH;
    expect(tallies.swallows).toBe(1);
    expect(tallies.swallowTaken).toBeCloseTo(massOf(FLY) * CARCASS_ENERGY_PER_MASS - burnt, 9);
  });

  it("a starving Boid fits a Gut by what it is worth now, less what it has burnt", () => {
    // The first fly leaves the whale's Gut too full for the second by a few Energy, which Digestion
    // and the Health the second burns then make up between them.
    const { gutCapacity } = massLawsOf(WHALE);
    const meat = massOf(FLY) * CARCASS_ENERGY_PER_MASS;
    const tooMuch = 4;
    const world = createWorld({
      ...roomy,
      boids: [
        placed(WHALES, 500, WHALE),
        placed(FLIES, 500, FLY, gutCapacity - 2 * meat + tooMuch, 497),
        placed(FLIES, 500, FLY, 0, 503),
      ],
    });

    let ticksWaited = 0;
    while (world.snapshot().tallies.swallows < 2 && ticksWaited < 200) {
      const { boids, tallies } = world.snapshot();
      const whale = boids.find((boid) => boid.speciesId === WHALES);
      const starving = boids.find((boid) => boid.speciesId === FLIES && boid.energy === 0);
      const healthBurnt = massLawsOf(FLY).maxHealth - (starving?.health ?? NaN);
      const worth = meat - healthBurnt * STARVING_ENERGY_PER_HEALTH;
      const fits = worth <= gutCapacity - (whale?.gut ?? NaN);
      world.advance(1);
      if (tallies.swallows === 0) continue;
      expect(world.snapshot().tallies.swallows).toBe(fits ? 2 : 1);
      if (!fits) ticksWaited++;
    }
    expect(world.snapshot().tallies.swallows).toBe(2);
    expect(ticksWaited).toBeGreaterThan(5);
  });

  it("shows in the Food Web snapshot a Species whose only meat is from Swallows", () => {
    const world = createWorld({
      ...roomy,
      boids: [placed(WHALES, 500, WHALE), placed(FLIES, 504, FLY)],
    });
    world.advance(1);
    const { foodWeb } = world.snapshot().tallies;
    const meat = foodWeb[WHALES]?.meat ?? [];

    expect(meat.map((entry) => entry.speciesId)).toEqual([FLIES]);
    expect(meat[0]?.swallowKept).toBeGreaterThan(0);
    expect(meat[0]?.killKept).toBe(0);
    expect(meat[0]?.carcassKept).toBe(0);
  });

  it("never swallows a Boid heavier than SWALLOW_MASS_RATIO of its Mass", () => {
    function swallowsOfShare(share: number): number {
      const prey = { ...FLY, size: sizeForShareOf(WHALE, share) };
      const world = createWorld({
        ...roomy,
        boids: [placed(WHALES, 500, WHALE), placed(FLIES, 505, prey)],
      });
      world.advance(1);
      return world.snapshot().tallies.swallows;
    }

    expect(swallowsOfShare(1.01 * SWALLOW_MASS_RATIO)).toBe(0);
    expect(swallowsOfShare(0.99 * SWALLOW_MASS_RATIO)).toBe(1);
  });

  it("swallows nothing it has no Gut room for, and the two meet as before", () => {
    // Placed with more Energy than the whale's Gut holds, the fly's worth can't fit.
    const flyEnergy = 1.1 * massLawsOf(WHALE).gutCapacity;
    function meeting(whale: Genome) {
      const world = createWorld({
        ...roomy,
        boids: [placed(WHALES, 500, whale), placed(FLIES, 504, FLY, flyEnergy)],
      });
      world.advance(1);
      return world.snapshot();
    }

    const chaser = meeting({ ...WHALE, smallerAttitude: 1, biteRating: 10 });
    expect(chaser.tallies.swallows).toBe(0);
    expect(chaser.tallies.bites).toBeGreaterThan(0);
    expect(chaser.boids.some((boid) => boid.speciesId === FLIES)).toBe(true);

    const plain = meeting(WHALE);
    expect(plain.tallies.swallows).toBe(0);
    expect(plain.tallies.bites).toBe(0);
    expect(plain.boids.some((boid) => boid.speciesId === FLIES)).toBe(true);
  });

  describe("settles Swallows heaviest swallower first, the same whatever the order Boids are placed in", () => {
    /** The World after `ticks` from `boids`, placed in that order and in reverse. */
    function bothOrders(boids: BoidPlacement[], ticks = 1) {
      return [boids, [...boids].reverse()].map((placements) => {
        const world = createWorld({ ...roomy, boids: placements });
        world.advance(ticks);
        return world.snapshot();
      });
    }

    it("two whales of different size touching one fly: the heavier's Gut takes it", () => {
      const lighter = { ...WHALE, size: 4.5 };
      const fly = { ...FLY, size: sizeForShareOf(lighter, 0.9 * SWALLOW_MASS_RATIO) };
      const [forwards, backwards] = bothOrders([
        placed(WHALES, 500 - WHALE.size, WHALE),
        placed(FLIES, 500, fly),
        placed(WHALES, 500 + lighter.size, lighter),
      ]);

      for (const snapshot of [forwards, backwards]) {
        expect(snapshot?.tallies.swallows).toBe(1);
        const heavier = snapshot?.boids.find((boid) => boid.genome.size === WHALE.size);
        const other = snapshot?.boids.find((boid) => boid.genome.size === lighter.size);
        expect(heavier?.gut).toBeGreaterThan(0);
        expect(other?.gut).toBe(0);
      }
      expect(byPosition(forwards as WorldSnapshot)).toEqual(byPosition(backwards as WorldSnapshot));
    });

    it("two whales of the same Mass touching one fly: the same one gets it, by where it is", () => {
      const [forwards, backwards] = bothOrders([
        placed(WHALES, 500 - WHALE.size, WHALE),
        placed(FLIES, 500, FLY),
        placed(WHALES, 500 + WHALE.size, WHALE),
      ]);

      expect(forwards?.tallies.swallows).toBe(1);
      expect(byPosition(forwards as WorldSnapshot)).toEqual(byPosition(backwards as WorldSnapshot));
    });

    it("in a chain, the big whale swallows the middling whale, and the fly lives", () => {
      const big = { ...WHALE, size: 12 };
      const mid = { ...WHALE, size: sizeForShareOf(big, 0.95 * SWALLOW_MASS_RATIO) };
      const fly = { ...FLY, size: sizeForShareOf(mid, 0.95 * SWALLOW_MASS_RATIO) };
      // The middling whale's worth fits the big whale's Gut, and the fly's the middling whale's.
      const midWorth = massOf(mid) * CARCASS_ENERGY_PER_MASS + 1;
      expect(midWorth).toBeLessThan(massLawsOf(big).gutCapacity);
      const midX = 500 + big.size + mid.size - 1;
      const [forwards, backwards] = bothOrders([
        placed(WHALES, 500, big),
        placed(MIDS, midX, mid),
        placed(FLIES, midX + mid.size + fly.size - 1, fly),
      ]);

      for (const snapshot of [forwards, backwards]) {
        expect(snapshot?.tallies.swallows).toBe(1);
        expect(snapshot?.boids.map((boid) => boid.speciesId).sort()).toEqual([WHALES, FLIES]);
      }
      expect(byPosition(forwards as WorldSnapshot)).toEqual(byPosition(backwards as WorldSnapshot));
    });

    it("a whale touching two flies swallows one in tick 1, the heavier", () => {
      const heavier = { ...FLY, size: sizeForShareOf(WHALE, 0.9 * SWALLOW_MASS_RATIO) };
      const lighter = { ...FLY, size: sizeForShareOf(WHALE, 0.5 * SWALLOW_MASS_RATIO) };
      const [forwards, backwards] = bothOrders([
        placed(FLIES, 500 - WHALE.size, heavier),
        placed(WHALES, 500, WHALE),
        placed(FLIES, 500 + WHALE.size, lighter),
      ]);

      for (const snapshot of [forwards, backwards]) {
        expect(snapshot?.tallies.swallows).toBe(1);
        const flies = snapshot?.boids.filter((boid) => boid.speciesId === FLIES) ?? [];
        expect(flies.map((boid) => boid.genome.size)).toEqual([lighter.size]);
      }
      expect(byPosition(forwards as WorldSnapshot)).toEqual(byPosition(backwards as WorldSnapshot));
    });
  });

  it("alarms a flockmate that saw its Boid swallowed", () => {
    const watcher: Genome = { ...PLAIN_HERBIVORE_SEED, ...STILL };
    const world = createWorld({
      ...roomy,
      boids: [
        placed(FLIES, 500, FLY),
        placed(WHALES, 504, WHALE),
        placed(FLIES, 460, watcher),
        placed(FLIES, 500, watcher, 1, 800),
      ],
    });
    world.advance(1);
    expect(world.snapshot().tallies.swallows).toBe(1);
    world.advance(1);
    const [, inSight, outOfSight] = world.snapshot().boids;

    expect(inSight?.alarm).toBeGreaterThanOrEqual(0.99);
    expect(outOfSight?.alarm).toBe(0);
  });

  it("never swallows a Boid placed with no Health, which dies of its wounds and leaves its Carcass", () => {
    const world = createWorld({
      ...roomy,
      boids: [placed(WHALES, 500, WHALE), { ...placed(FLIES, 504, FLY), health: 0 }],
    });
    world.advance(1);
    const { boids, carcasses, tallies } = world.snapshot();

    expect(tallies.swallows).toBe(0);
    expect(tallies.kills).toBe(1);
    expect(carcasses).toHaveLength(1);
    expect(boids[0]?.gut).toBe(0);
  });

  it("a Boid held by its Eating Time swallows nothing", () => {
    // A fly Spawned touching a whale that, with a Carcass beside it, eats from that on the same
    // Tick.
    function whenTheFlyArrives(withCarcass: boolean): WorldSnapshot {
      const [whales, flies, mids] = roomy.species;
      const world = createWorld({
        ...roomy,
        species: [whales, { ...flies, seed: FLY }, mids],
        boids: [
          placed(WHALES, 500, WHALE),
          // Dies of its wounds on the first Tick.
          ...(withCarcass ? [{ ...placed(MIDS, 492, WHALE), health: 0 }] : []),
        ],
      });
      world.submit({ type: "spawn", tick: 1, speciesId: FLIES, x: 504, y: 500 });
      world.advance(2);
      return world.snapshot();
    }

    const held = whenTheFlyArrives(true);
    expect(held.boids[0]?.eating).toBe(true);
    expect(held.tallies.swallows).toBe(0);
    expect(whenTheFlyArrives(false).tallies.swallows).toBe(1);
  });

  describe("on a Tick that also has a Death by wounds", () => {
    const KILLERS = 3;
    const species = [
      ...roomy.species,
      { name: "Killers", colour: "#bf7fff", seed: { diet: "carnivore" as const } },
    ];
    /**
     * Chases and Bites every Boid; it ignores Carcasses, so it swallows none. Little bigger than a
     * fly, so that its Bite hasn't faded on one.
     */
    const KILLER: Genome = {
      ...PLAIN_HERBIVORE_SEED,
      ...STILL,
      size: 2.5,
      diet: "carnivore",
      toughnessRating: 0,
      smallerAttitude: 5,
      similarAttitude: 5,
      largerAttitude: 5,
    };
    const LAST_HEALTH = 0.01;

    function after(boids: readonly BoidPlacement[]): WorldSnapshot {
      const world = createWorld({ ...roomy, species, boids });
      world.advance(1);
      return world.snapshot();
    }

    it("tallies the kill to the wounders, though a Boid placed before their victim is swallowed", () => {
      // The swallowed fly leaves the World, and the Boids after it move down: the Death by wounds
      // must be settled from the Bites as they were written down, before that.
      const snapshot = after([
        placed(FLIES, 200, FLY),
        placed(WHALES, 204, WHALE),
        { ...placed(FLIES, 500, FLY), health: LAST_HEALTH },
        placed(KILLERS, 504, KILLER),
      ]);
      const killsOf = (killer: number) =>
        snapshot.tallies.foodWeb[killer]?.meat.find((entry) => entry.speciesId === FLIES)?.kills;

      expect(snapshot.tallies.swallows).toBe(1);
      expect(snapshot.tallies.kills).toBe(1);
      expect(killsOf(KILLERS)).toBe(1);
      expect(killsOf(WHALES)).toBe(1);
    });

    it("a whale Bitten to Death on the Tick it swallows leaves a Carcass holding all it swallowed, with no Energy made or lost", () => {
      const whaleEnergy = 10;
      const flyEnergy = 20;
      const snapshot = after([
        { ...placed(WHALES, 500, WHALE, whaleEnergy), health: LAST_HEALTH },
        placed(FLIES, 504, FLY, flyEnergy),
        placed(KILLERS, 500, KILLER, 1, 494),
      ]);
      const whaleWorth = massOf(WHALE) * CARCASS_ENERGY_PER_MASS + whaleEnergy;
      const flyWorth = massOf(FLY) * CARCASS_ENERGY_PER_MASS + flyEnergy;

      expect(snapshot.tallies.swallows).toBe(1);
      expect(snapshot.tallies.kills).toBe(1);
      expect(snapshot.boids.map((boid) => boid.speciesId)).toEqual([KILLERS]);
      expect(snapshot.carcasses.map((carcass) => carcass.speciesId)).toEqual([WHALES]);
      expect(snapshot.tallies.swallowKept).toBeCloseTo(flyWorth, 9);
      expect(snapshot.carcasses[0]?.energy).toBeCloseTo(whaleWorth + flyWorth, 9);
    });
  });

  it("a swallowed Boid never Bites back", () => {
    // A carnivore, so that it chases the whale and would Bite it.
    const biting: Genome = { ...FLY, diet: "carnivore", largerAttitude: 1, biteRating: 10 };
    const [whales, flies] = roomy.species;
    const world = createWorld({
      ...roomy,
      species: [whales, { ...flies, seed: { diet: "carnivore" } }],
      boids: [placed(WHALES, 500, WHALE), placed(FLIES, 504, biting)],
    });
    world.advance(1);
    const { tallies } = world.snapshot();

    expect(tallies.swallows).toBe(1);
    expect(tallies.bites).toBe(0);
  });
});
