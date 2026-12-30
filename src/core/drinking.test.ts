import { describe, expect, it } from "vitest";
import {
  createWorld,
  DRINK_PER_DIGESTION,
  drinkShareOf,
  killShareOf,
  massLawsOf,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  type BoidPlacement,
  type Genome,
  type WorldSnapshot,
} from ".";

const EAST = 0;
const VICTIMS = 0;
const DRINKERS = 1;
const OTHER_DRINKERS = 2;
const KILLERS = 3;

// A roomy walled World where Food never regrows, with victims and three Species that Bite them.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  environment: { foodRegrowthRate: 0, mutationRate: 0 },
  species: [
    { name: "Victims", colour: "#7fd4ff" },
    { name: "Drinkers", colour: "#ff7f7f" },
    { name: "Other drinkers", colour: "#ffbf7f" },
    { name: "Killers", colour: "#bf7fff" },
  ],
} as const;

const DEFAULT_SEED_STYLE = PLAIN_HERBIVORE_SEED.feedingStyle;

// Stands still, never flees nor is drawn to Boids, and never sprints for Alarm or Confidence, so a
// victim spends the same on living whether or not it is drunk from.
const INERT: Partial<Genome> = {
  sprintRating: 0,
  cruiseSpeed: 0,
  hungerThreshold: 0,
  confidenceResponse: 0,
  alarmResponse: 0,
  herding: 0,
  smallerAttitude: 0,
  similarAttitude: 0,
  largerAttitude: 0,
  dietAttitude: 0,
};

/** A Mass-1 Boid, whose Digestion the drink rate is counted in. */
const MASS_1: Genome = { ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 };
/** What a drink-end Bite of Bite Rating 10 drinks from a Boid of no Toughness. */
const DRINK = DRINK_PER_DIGESTION * massLawsOf(MASS_1).digestionEnergyPerTick;

/** Eats meat alone, at the drink end, and chases smaller and similar Boids; Bite Rating 10. */
const DRINKER: Genome = {
  ...PLAIN_HERBIVORE_SEED,
  ...INERT,
  diet: 1,
  feedingStyle: 0,
  biteRating: 10,
  smallerAttitude: 5,
  similarAttitude: 5,
};

/** A drinker whose Bite drinks twice what DRINKER's does: a Bite of twice the strength. */
const STRONG_DRINKER: Genome = { ...DRINKER, biteRating: ratingOf("biteRating", 2) };

/** Of no Toughness and no Bite, so it never Bites back, and inert. */
const VICTIM: Genome = { ...PLAIN_HERBIVORE_SEED, ...INERT, toughnessRating: 0, biteRating: 0 };

function placed(
  speciesId: number,
  x: number,
  y: number,
  genome: Genome,
  energy: number,
  health?: number,
): BoidPlacement {
  return {
    x,
    y,
    headingRadians: EAST,
    speciesId,
    genome,
    energy,
    ...(health !== undefined && { health }),
  };
}

// A victim in the middle, with room for a Boid touching it on each side that touches no other.
const VICTIM_AT = { x: 500, y: 500 };
const WEST = { x: 493, y: 500 };
const EAST_SIDE = { x: 507, y: 500 };
const NORTH = { x: 500, y: 493 };

const victimEnergy = 0.5 * massLawsOf(VICTIM).reproductionEnergy;
const drinkerEnergy = 0.5 * massLawsOf(DRINKER).reproductionEnergy;

function victim(energy = victimEnergy, health?: number): BoidPlacement {
  return placed(VICTIMS, VICTIM_AT.x, VICTIM_AT.y, VICTIM, energy, health);
}

function after(boids: readonly BoidPlacement[], ticks = 1): WorldSnapshot {
  const world = createWorld({ ...roomy, boids });
  world.advance(ticks);
  return world.snapshot();
}

/** What Species `eater` drank of Species `eaten`, by the Food Web. */
function drinkKeptBy(snapshot: WorldSnapshot, eater: number, eaten: number): number {
  const meat = snapshot.tallies.foodWeb[eater]?.meat.find((entry) => entry.speciesId === eaten);
  return meat?.drinkKept ?? 0;
}

/** The kills Species `killer` took part in of Species `victim`, by the Food Web. */
function killsBy(snapshot: WorldSnapshot, killer: number, victim: number): number {
  const meat = snapshot.tallies.foodWeb[killer]?.meat.find((entry) => entry.speciesId === victim);
  return meat?.kills ?? 0;
}

describe("Drinking", () => {
  it("Feeding style's curve: whole at each end, weak at both in the middle, with a slope throughout", () => {
    expect(killShareOf(1)).toBe(1);
    expect(drinkShareOf(1)).toBe(0);
    expect(killShareOf(DEFAULT_SEED_STYLE)).toBeGreaterThanOrEqual(0.9);
    let previousKill = killShareOf(0);
    let previousDrink = drinkShareOf(0);
    for (let k = 1; k <= 19; k++) {
      const style = k * 0.05;
      const kill = killShareOf(style);
      const drink = drinkShareOf(style);
      expect(kill + drink).toBeLessThan(1);
      expect(Math.max(kill, drink)).toBeGreaterThanOrEqual(0.3);
      expect(kill).toBeGreaterThan(previousKill);
      expect(drink).toBeLessThan(previousDrink);
      previousKill = kill;
      previousDrink = drink;
    }
  });

  it("at the drink end, a Bite of Bite Rating 10 into a Boid of no Toughness drinks DRINK_PER_DIGESTION times a Mass-1 Boid's Digestion, taking Energy, not Health", () => {
    const drunk = after([victim(), placed(DRINKERS, WEST.x, WEST.y, DRINKER, drinkerEnergy)]);
    const control = after([victim()]);
    const [drunkVictim, drinker] = drunk.boids;
    const [controlVictim] = control.boids;

    expect(drunk.tallies.bites).toBe(1);
    expect(drunk.tallies.drinks).toBe(1);
    expect((controlVictim?.energy ?? NaN) - (drunkVictim?.energy ?? NaN)).toBeCloseTo(DRINK, 9);
    expect(drunkVictim?.health).toBe(controlVictim?.health);
    expect(drunk.tallies.drinkTaken).toBeCloseTo(DRINK, 9);
    expect(drunk.tallies.drinkKept).toBeCloseTo(DRINK * 1, 9);
    expect(drinkKeptBy(drunk, DRINKERS, VICTIMS)).toBeCloseTo(DRINK, 9);
    expect(drinker?.eating).toBe(false);
  });

  it("at the kill end a Bite drinks nothing", () => {
    const killer = { ...DRINKER, feedingStyle: 1 };
    // Placed wounded, so it heals as much as it can in both Worlds and spends the same on it.
    const health = 0.5 * massLawsOf(VICTIM).maxHealth;
    const bitten = after([
      victim(victimEnergy, health),
      placed(DRINKERS, WEST.x, WEST.y, killer, 20),
    ]);
    const control = after([victim(victimEnergy, health)]);

    expect(bitten.tallies.bites).toBe(1);
    expect(bitten.tallies.wounds).toBeGreaterThan(0);
    expect(bitten.tallies.drinks).toBe(0);
    expect(bitten.tallies.drinkTaken).toBe(0);
    expect(bitten.boids[0]?.energy).toBe(control.boids[0]?.energy);
  });

  describe("drinkers share a victim's Energy by what they asked, whatever their order", () => {
    // One drinker asks DRINK and the other twice it, of a victim with 1.5 × DRINK.
    const placements = (weak: { x: number; y: number }, strong: { x: number; y: number }) => [
      placed(DRINKERS, weak.x, weak.y, DRINKER, drinkerEnergy),
      victim(1.5 * DRINK),
      placed(OTHER_DRINKERS, strong.x, strong.y, STRONG_DRINKER, drinkerEnergy),
    ];

    it.each([
      ["placed weak first, to the west", placements(WEST, EAST_SIDE)],
      ["placed weak first, to the east", placements(EAST_SIDE, WEST)],
      ["placed strong first", [...placements(WEST, EAST_SIDE)].reverse()],
    ])("%s", (_order, boids) => {
      const snapshot = after(boids);

      expect(snapshot.tallies.drinks).toBe(2);
      expect(drinkKeptBy(snapshot, DRINKERS, VICTIMS)).toBeCloseTo(0.5 * DRINK, 9);
      expect(drinkKeptBy(snapshot, OTHER_DRINKERS, VICTIMS)).toBeCloseTo(DRINK, 9);
    });
  });

  describe("a Boid drunk below a drink's worth gives what it has, starves that Tick, and its Carcass names the drinker that took the most", () => {
    const little = 0.01 * DRINK;
    const drunkDry = [
      victim(little),
      placed(DRINKERS, WEST.x, WEST.y, DRINKER, drinkerEnergy),
      placed(OTHER_DRINKERS, EAST_SIDE.x, EAST_SIDE.y, STRONG_DRINKER, drinkerEnergy),
    ];

    it("starves, drunk dry, and counts as killed by the stronger drinker", () => {
      const snapshot = after(drunkDry);
      const { tallies } = snapshot;

      expect(tallies.drinks).toBe(2);
      expect(tallies.drinkTaken).toBeCloseTo(little, 12);
      expect(tallies.drinkTaken).toBeLessThanOrEqual(little);
      expect(tallies.starvations).toBe(1);
      expect(tallies.drunkDry).toBe(1);
      expect(tallies.kills).toBe(0);
      expect(snapshot.carcasses.map((carcass) => carcass.speciesId)).toEqual([VICTIMS]);
      expect(killsBy(snapshot, OTHER_DRINKERS, VICTIMS)).toBe(1);
      expect(killsBy(snapshot, DRINKERS, VICTIMS)).toBe(0);
      expect(drinkKeptBy(snapshot, DRINKERS, VICTIMS)).toBeGreaterThan(0);
    });

    it("dies of its wounds instead when a kill-end Bite also takes its last Health", () => {
      const killer = { ...DRINKER, feedingStyle: 1 };
      const [, ...drinkers] = drunkDry;
      const snapshot = after([
        victim(little, 0.5),
        ...drinkers,
        placed(KILLERS, NORTH.x, NORTH.y, killer, drinkerEnergy),
      ]);
      const { tallies } = snapshot;

      expect(tallies.drinks).toBe(2);
      expect(tallies.kills).toBe(1);
      expect(tallies.starvations).toBe(0);
      expect(tallies.drunkDry).toBe(0);
      // Only a Bite that wounds takes part in a kill by wounds.
      expect(killsBy(snapshot, KILLERS, VICTIMS)).toBe(1);
      expect(killsBy(snapshot, OTHER_DRINKERS, VICTIMS)).toBe(0);
      expect(killsBy(snapshot, DRINKERS, VICTIMS)).toBe(0);
    });

    it("its drinker's Species eats its Carcass as its kill, not as a Carcass", () => {
      const eatsCarcasses: Genome = { ...DRINKER, carcassAttitude: 1 };
      // Two ticks: the drinker eats the Carcass from the Tick after the kill.
      const snapshot = after(
        [victim(little), placed(DRINKERS, WEST.x, WEST.y, eatsCarcasses, drinkerEnergy)],
        2,
      );
      const meat = snapshot.tallies.foodWeb[DRINKERS]?.meat.find(
        (entry) => entry.speciesId === VICTIMS,
      );

      expect(snapshot.tallies.drunkDry).toBe(1);
      expect(meat?.killKept).toBeGreaterThan(0);
      expect(meat?.carcassKept).toBe(0);
    });

    describe("still a kill by its drinker's Species when a Boid placed before it leaves the World that Tick", () => {
      const WHALES = 4;
      const FLIES = 5;
      const species = [
        ...roomy.species,
        { name: "Whales", colour: "#7f9fff" },
        { name: "Flies", colour: "#d4ff7f" },
      ];
      // Eats meat, so it swallows the fly it touches, and Bites nothing.
      const WHALE: Genome = {
        ...VICTIM,
        size: 5,
        diet: 1,
        carcassAttitude: 1,
        smallFoodAttitude: 0,
        richFoodAttitude: 0,
      };
      const FLY: Genome = { ...VICTIM, size: 2 };

      // Each Boid placed before the victim leaves the World before starvation is settled, so the
      // victim and its drinker move down the Boids.
      it.each([
        ["a fly placed with no Health dies of its wounds", [placed(FLIES, 200, 500, FLY, 1, 0)]],
        [
          "a fly is swallowed",
          [placed(FLIES, 200, 500, FLY, 1), placed(WHALES, 205, 500, WHALE, drinkerEnergy)],
        ],
      ])("%s", (_how, before) => {
        const world = createWorld({
          ...roomy,
          species,
          boids: [
            ...before,
            victim(little),
            placed(DRINKERS, WEST.x, WEST.y, DRINKER, drinkerEnergy),
          ],
        });
        world.advance(1);
        const snapshot = world.snapshot();
        const { tallies } = snapshot;

        expect(tallies.kills + tallies.swallows).toBe(1);
        expect(snapshot.boids.some((boid) => boid.speciesId === FLIES)).toBe(false);
        expect(tallies.drunkDry).toBe(1);
        expect(killsBy(snapshot, DRINKERS, VICTIMS)).toBe(1);
      });
    });

    it("drunk dry by two drinkers of one Species, it is that Species' pack kill", () => {
      const snapshot = after([
        victim(little),
        placed(DRINKERS, WEST.x, WEST.y, DRINKER, drinkerEnergy),
        placed(DRINKERS, EAST_SIDE.x, EAST_SIDE.y, DRINKER, drinkerEnergy),
      ]);
      const meat = snapshot.tallies.foodWeb[DRINKERS]?.meat[0];

      expect(snapshot.tallies.drunkDry).toBe(1);
      expect(meat).toMatchObject({ speciesId: VICTIMS, kills: 1, packKills: 1 });
    });
  });

  describe("a drinker whose Gut has no room for all it asks in a Tick drinks nothing", () => {
    // The smallest drinker, with the strongest Bite, so a few victims ask more than its Gut holds.
    const small: Genome = {
      ...DRINKER,
      size: 1,
      biteRating: ratingOf("biteRating", 4),
      largerAttitude: 5,
    };
    const asked = 4 * DRINK;
    const fits = Math.floor(massLawsOf(small).gutCapacity / asked);

    /** The small drinker, touching `count` victims around it, which touch no other Boid. */
    function ringOf(count: number): BoidPlacement[] {
      const victims = Array.from({ length: count }, (_, k) => {
        const angle = (2 * Math.PI * k) / count;
        return placed(
          VICTIMS,
          VICTIM_AT.x + 4.5 * Math.cos(angle),
          VICTIM_AT.y + 4.5 * Math.sin(angle),
          VICTIM,
          victimEnergy,
        );
      });
      return [placed(DRINKERS, VICTIM_AT.x, VICTIM_AT.y, small, drinkerEnergy), ...victims];
    }

    it("drinks from every victim when its Gut holds all it asks", () => {
      // Its Gut holds at least one victim's ask, or this test would ask nothing of it.
      expect(fits).toBeGreaterThanOrEqual(1);
      const { tallies } = after(ringOf(fits));

      expect(tallies.bites).toBe(fits);
      expect(tallies.drinks).toBe(fits);
      expect(tallies.drinkTaken).toBeCloseTo(fits * asked, 9);
    });

    it("drinks from none when one more victim asks more than its Gut holds", () => {
      const { tallies } = after(ringOf(fits + 1));

      expect(tallies.bites).toBe(fits + 1);
      expect(tallies.drinks).toBe(0);
      expect(tallies.drinkTaken).toBe(0);
    });
  });

  it("shows in the Food Web snapshot a Species whose only meat is from drinks", () => {
    const snapshot = after([victim(), placed(DRINKERS, WEST.x, WEST.y, DRINKER, drinkerEnergy)]);
    const meat = snapshot.tallies.foodWeb[DRINKERS]?.meat ?? [];

    expect(snapshot.tallies.kills + snapshot.tallies.starvations).toBe(0);
    expect(meat.map((entry) => entry.speciesId)).toEqual([VICTIMS]);
    expect(meat[0]?.kills).toBe(0);
    expect(meat[0]?.drinkKept).toBeGreaterThan(0);
  });

  it("a drinking Bite flags its victim Bitten and ends its Eating Time", () => {
    const grazing: Genome = { ...VICTIM, smallFoodAttitude: 1, richFoodAttitude: 1 };
    const watcher: Genome = { ...VICTIM };
    const world = createWorld({
      ...roomy,
      foodPatches: [{ x: VICTIM_AT.x, y: VICTIM_AT.y, radius: 0.01 }],
      boids: [
        placed(VICTIMS, VICTIM_AT.x, VICTIM_AT.y, grazing, victimEnergy),
        placed(DRINKERS, EAST_SIDE.x, EAST_SIDE.y, DRINKER, drinkerEnergy),
        placed(VICTIMS, 460, 500, watcher, victimEnergy),
      ],
    });
    world.advance(1);
    const { tallies } = world.snapshot();

    expect(tallies.drinks).toBe(1);
    expect(tallies.wounds).toBe(0);
    expect(tallies.mealsInterrupted).toBeGreaterThanOrEqual(1);
    world.advance(1);
    expect(world.snapshot().boids[2]?.alarm).toBeGreaterThanOrEqual(0.99);
  });
});
