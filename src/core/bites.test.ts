import { describe, expect, it } from "vitest";
import {
  BITE_BACK_SHARE,
  BITE_SIZE_FADE,
  createWorld,
  CRUISE_SPEED,
  massLawsOf,
  physiqueOf,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  ratingOf,
  type BoidPlacement,
  type BoidSnapshot,
  type Genome,
  type InitialConditions,
} from ".";

const EAST = 0;
const PREY = 0;
const BITER = 1;

// A roomy walled World with two Species, so a Boid of one can Bite a Boid of the other.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  species: [
    { name: "Prey", colour: "#7fd4ff" },
    { name: "Biters", colour: "#ff7f7f", seed: { diet: "carnivore" } },
  ],
} as const;

// Chases any Boid, whatever its size.
const HUNTER: Partial<Genome> = {
  diet: "carnivore",
  smallerAttitude: 5,
  similarAttitude: 5,
  largerAttitude: 5,
};
// Slow, so a biter just behind its prey stays touching it for the whole run.
const SLOW: Partial<Genome> = { sprintRating: 0 };
// Bites nothing back, so the prey's Health changes only through what is done to it.
const HARMLESS: Partial<Genome> = { biteRating: 0 };

/** A Bite Rating that takes `health` per tick from a Boid of no Toughness. */
function bite(health: number): Partial<Genome> {
  return { biteRating: ratingOf("biteRating", health) };
}

/** A Toughness Rating that gives Toughness `toughness`. */
function toughness(amount: number): Partial<Genome> {
  return { toughnessRating: ratingOf("toughnessRating", amount) };
}
// Biters that don't push each other apart, so a pack stays on its prey.
const PACK: Partial<Genome> = { ...HUNTER, herding: 0 };

function placed(
  speciesId: number,
  x: number,
  y: number,
  genome: Partial<Genome>,
  energy?: number,
  health?: number,
): BoidPlacement {
  return {
    x,
    y,
    headingRadians: EAST,
    speciesId,
    // No Toughness unless a test gives some, so a Bite takes its full strength.
    genome: { ...SLOW, toughnessRating: 0, ...genome },
    ...(energy !== undefined && { energy }),
    ...(health !== undefined && { health }),
  };
}

/** The most Energy a Boid of `genome` can have without reproducing. */
function justShortOfReproducing(genome: Partial<Genome>): number {
  const { size = 4, toughnessRating = 0 } = genome;
  return 0.99 * massLawsOf({ ...PLAIN_HERBIVORE_SEED, size, toughnessRating }).reproductionEnergy;
}

/** The Health `boid` has when whole; NaN if there is no such Boid. */
function maxHealthOf(boid: BoidSnapshot | undefined): number {
  return boid ? massLawsOf(boid.genome).maxHealth : NaN;
}

/** Each Boid after `ticks` ticks, in placement order while none has died. */
function boidsAfter(conditions: InitialConditions, ticks: number): readonly BoidSnapshot[] {
  const world = createWorld(conditions);
  world.advance(ticks);
  return world.snapshot().boids;
}

/**
 * The Health Bites took from each Boid over `ticks` ticks, in placement order: how far it is below
 * whole, plus what it healed meanwhile. A Boid below whole was Bitten from the first tick on, harder
 * than it heals, so it healed as much as it can on every tick.
 */
function woundsOver(boids: readonly BoidPlacement[], ticks = 5): number[] {
  return boidsAfter({ ...roomy, boids }, ticks).map(({ genome, health }) => {
    const { maxHealth, healthHealedPerTick } = massLawsOf(genome);
    return health === maxHealth ? 0 : maxHealth - health + ticks * healthHealedPerTick;
  });
}

/**
 * Energy each Boid gained over `ticks` ticks from being beside the others, in placement order
 * (negative for Energy it lost), counting what is still in its Gut: against a run with the same
 * Boids spread far apart. Living costs the same in both, and moving is free, because a Boid that
 * sprints beside the others and cruises apart from them would spend more on moving beside them.
 */
function energyFromBites(boids: readonly BoidPlacement[], ticks = 5): number[] {
  const energies = (conditions: InitialConditions) =>
    boidsAfter(conditions, ticks).map((boid) => boid.energy + boid.gut);
  const freeToMove = { ...roomy, environment: { movementCost: 0 } };
  const together = energies({ ...freeToMove, boids });
  const apart = energies({
    ...freeToMove,
    boids: boids.map((boid, i) => ({ ...boid, x: 100 + 200 * i, y: 100 })),
  });
  return together.map((energy, i) => energy - (apart[i] ?? NaN));
}

describe("Bites", () => {
  it("a Boid that chases a Boid it touches Bites it, taking Health and moving no Energy", () => {
    const boids = [
      placed(PREY, 500, 500, { ...HARMLESS, hungerThreshold: 0 }),
      placed(BITER, 494, 500, {
        ...HUNTER,
        ...bite(1),
        hungerThreshold: 0,
      }),
    ];
    const [preyWound, biterWound] = woundsOver(boids);
    const [preyEnergy, biterEnergy] = energyFromBites(boids);
    const { healingEnergyPerTick } = massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 });

    // One Bite a tick for 5 ticks, at a Bite of 1 Health per tick on a Boid with no Toughness.
    expect(preyWound).toBeCloseTo(5, 9);
    expect(biterWound).toBe(0);
    // The prey's only Energy lost is what it spent healing, and the carnivore gains none.
    expect(preyEnergy).toBeCloseTo(-5 * healingEnergyPerTick, 9);
    expect(biterEnergy).toBe(0);
  });

  it("a Bite takes Health and no Energy, and puts nothing in the biter's Gut", () => {
    const victim = placed(PREY, 500, 500, HARMLESS);
    const carnivore = { ...PLAIN_CARNIVORE_SEED, ...SLOW };
    const [prey, biter] = boidsAfter(
      { ...roomy, boids: [victim, placed(BITER, 494, 500, carnivore)] },
      1,
    );
    // The same prey with its biter out of reach.
    const [twin] = boidsAfter({ ...roomy, boids: [victim, placed(BITER, 100, 100, carnivore)] }, 1);
    const { maxHealth, healthHealedPerTick, healingEnergyPerTick } = massLawsOf({
      ...PLAIN_HERBIVORE_SEED,
      toughnessRating: 0,
    });
    // Into no Toughness, a Bite wounds by the whole of the biter's Bite.
    const wound = physiqueOf(PLAIN_CARNIVORE_SEED).bite;

    expect(prey?.health).toBeCloseTo(maxHealth - wound + healthHealedPerTick, 9);
    // The only Energy it is short of its twin is what it spent healing the wound.
    expect(prey?.energy).toBeCloseTo((twin?.energy ?? NaN) - healingEnergyPerTick, 9);
    expect(biter?.gut).toBe(0);
  });

  it("two Boids Biting one target wound it twice as fast as one", () => {
    const biter = { ...PACK, ...bite(1) };
    const [preyAgainstOne] = woundsOver([
      placed(PREY, 500, 500, HARMLESS),
      placed(BITER, 494, 500, biter),
    ]);
    const [preyAgainstTwo] = woundsOver([
      placed(PREY, 500, 500, HARMLESS),
      placed(BITER, 494, 500, biter),
      placed(BITER, 496, 504, biter),
    ]);

    expect(preyAgainstOne).toBeCloseTo(5, 9);
    expect(preyAgainstTwo).toBeCloseTo(10, 9);
  });

  it("a tougher Boid loses less Health to the same Bite, with diminishing returns", () => {
    const biter = placed(BITER, 494, 500, { ...HUNTER, ...bite(3) });
    const woundAt = (amount: number) =>
      woundsOver([placed(PREY, 500, 500, { ...HARMLESS, ...toughness(amount) }), biter])[0] ?? NaN;
    const [soft, tough, tougher] = [woundAt(0), woundAt(1), woundAt(2)];

    expect(soft).toBeCloseTo(15, 9);
    expect(tough).toBeLessThan(soft);
    expect(tougher).toBeLessThan(tough);
    expect(tougher).toBeGreaterThan(0);
    // The first unit of Toughness saves more than the second.
    expect(soft - tough).toBeGreaterThan(tough - tougher);
  });

  it("Toughness cuts every Bite by the same fraction, however strong", () => {
    const tough = { ...HARMLESS, ...toughness(2) };
    const [againstWeak] = woundsOver([
      placed(PREY, 500, 500, tough),
      placed(BITER, 494, 500, { ...HUNTER, ...bite(1) }),
    ]);
    const [againstStrong] = woundsOver([
      placed(PREY, 500, 500, tough),
      placed(BITER, 494, 500, { ...HUNTER, ...bite(3) }),
    ]);

    expect((againstStrong ?? NaN) / (againstWeak ?? NaN)).toBeCloseTo(3, 9);
  });

  it("a very tough grazer: Toughness never makes a Boid immune, even to a Bite weaker than it", () => {
    const [veryTough] = woundsOver([
      placed(PREY, 500, 500, { ...HARMLESS, ...toughness(5) }),
      placed(BITER, 494, 500, { ...HUNTER, ...bite(4) }),
    ]);

    expect(veryTough).toBeGreaterThan(0);
  });

  it("pack hunters: Bites that each fall short of the target's Toughness add up", () => {
    const hunter = { ...PACK, ...bite(1.5) };
    const tough = { ...HARMLESS, ...toughness(2) };
    const [preyAgainstOne] = woundsOver([
      placed(PREY, 500, 500, tough),
      placed(BITER, 494, 500, hunter),
    ]);
    const [preyAgainstPack] = woundsOver([
      placed(PREY, 500, 500, tough),
      placed(BITER, 494, 500, hunter),
      placed(BITER, 496, 504, hunter),
    ]);

    expect(preyAgainstOne).toBeGreaterThan(0);
    expect(preyAgainstPack).toBeCloseTo(2 * (preyAgainstOne ?? NaN), 9);
  });

  it("several biters overwhelm a tough Boid that a single biter cannot kill", () => {
    // Tough and big, so it heals faster than a lone weak Bite wounds it, and too slow to get away.
    const fortress = { ...HARMLESS, ...SLOW, ...toughness(5), size: 6 };
    // Each cruises as fast as the prey does, so it stays with it once its Stamina runs dry.
    const preyCruise =
      CRUISE_SPEED.herbivore * physiqueOf({ ...PLAIN_HERBIVORE_SEED, ...SLOW }).sprintSpeed;
    const keepingUp = {
      sprintRating: ratingOf("sprintRating", preyCruise / CRUISE_SPEED.carnivore),
    };
    const hunter = { ...PACK, ...bite(0.5), ...keepingUp };
    const survivorsOf = (biters: number) => {
      const world = createWorld({
        ...roomy,
        boids: [
          // Fed well enough to keep paying for its healing all run, but not to reproduce.
          placed(PREY, 500, 500, fortress, justShortOfReproducing(fortress)),
          ...[
            [492, 500],
            [492, 506],
            [492, 494],
            [496, 510],
            [496, 490],
            [500, 510],
          ]
            .slice(0, biters)
            .map(([x, y]) => placed(BITER, x ?? 0, y ?? 0, hunter)),
        ],
      });
      world.advance(600);
      return world.snapshot().boids.filter((boid) => boid.speciesId === PREY);
    };
    const [unbitten] = survivorsOf(0);
    const [alone] = survivorsOf(1);

    // Bitten all along, as the Energy it spent healing shows, but it heals faster than one weak
    // Bite wounds it.
    expect(alone?.energy).toBeLessThan((unbitten?.energy ?? NaN) - 1);
    expect(survivorsOf(6)).toEqual([]);
  });

  it("a Bitten Boid Bites its biter back, even when it doesn't chase it", () => {
    // The prey ignores its biter, which it can't even see behind it, and is a herbivore.
    const boids = [
      placed(PREY, 500, 500, { ...bite(2), diet: "herbivore" }),
      placed(BITER, 494, 500, { ...HUNTER, ...bite(1) }),
    ];
    const [prey, biter] = woundsOver(boids);

    expect(prey).toBeCloseTo(5, 9);
    expect(biter).toBeCloseTo(10 * BITE_BACK_SHARE, 9);
  });

  it("Boids never Bite their own Species", () => {
    const boids = [placed(BITER, 500, 500, {}), placed(BITER, 494, 500, { ...HUNTER, ...bite(4) })];

    expect(woundsOver(boids)).toEqual([0, 0]);
    expect(energyFromBites(boids)).toEqual([0, 0]);
  });

  it("Boids Bite only what they touch", () => {
    // Close behind its prey and chasing it, but a gap away from touching it.
    const [prey, biter] = woundsOver([
      placed(PREY, 500, 500, HARMLESS),
      placed(BITER, 490, 500, { ...HUNTER, ...bite(1) }),
    ]);

    expect(prey).toBe(0);
    expect(biter).toBe(0);
  });

  it("Boids touching across a wrapping edge Bite", () => {
    const boids = [
      placed(PREY, 2, 500, HARMLESS),
      placed(BITER, 996, 500, { ...HUNTER, ...bite(1) }),
    ];
    const [walled] = woundsOver(boids);
    const [wrapped] = boidsAfter({ ...roomy, wraparound: true, boids }, 20);
    const maxHealth = maxHealthOf(wrapped);

    expect(walled).toBe(0);
    expect(wrapped?.health).toBeLessThan(maxHealth);
  });
});

describe("How hard a Bite lands", () => {
  // The two Species again, both carnivores, so that each Boid of a pair can hunt the other.
  const bothCarnivores = [
    { name: "Prey", colour: "#7fd4ff", seed: { diet: "carnivore" } },
    { name: "Biters", colour: "#ff7f7f", seed: { diet: "carnivore" } },
  ] as const;

  // Swallows nothing, and Bites hard enough to measure.
  const BITES: Partial<Genome> = { ...bite(2), carcassAttitude: 0 };
  // A carnivore that hunts nothing.
  const IGNORES: Partial<Genome> = {
    diet: "carnivore",
    smallerAttitude: 0,
    similarAttitude: 0,
    largerAttitude: 0,
  };
  const LIGHT_SIZE = 3;

  /** A Boid of `size`, hungry: well short of the Energy it needs to reproduce. */
  function sized(
    speciesId: number,
    x: number,
    genome: Partial<Genome>,
    size = LIGHT_SIZE,
  ): BoidPlacement {
    const energy = justShortOfReproducing({ size }) / 4;
    return placed(speciesId, x, 500, { ...BITES, ...genome, size }, energy);
  }

  /** The size whose Mass is `ratio` times that of `LIGHT_SIZE`, with no Toughness on either. */
  const heavierBy = (ratio: number) => LIGHT_SIZE * Math.sqrt(ratio);

  /** The Health Bites took in one tick, from all of `boids`, before any healing. */
  function woundsIn(
    boids: readonly BoidPlacement[],
    species: InitialConditions["species"] = roomy.species,
  ): number {
    const world = createWorld({ ...roomy, species, boids });
    world.advance(1);
    return world.snapshot().tallies.wounds;
  }

  /** A hunter Biting a harmless herbivore, the hunter's Mass `ratio` times its prey's. */
  const hunterHeavierBy = (ratio: number) => [
    sized(PREY, 500, HARMLESS),
    sized(BITER, 496, HUNTER, heavierBy(ratio)),
  ];
  /** A herbivore Biting back at a harmless hunter, the herbivore's Mass `ratio` times its hunter's. */
  const preyHeavierBy = (ratio: number) => [
    sized(PREY, 500, {}, heavierBy(ratio)),
    sized(BITER, 496, { ...HUNTER, ...HARMLESS }),
  ];

  it("a Bite back lands at BITE_BACK_SHARE of a hunting Bite", () => {
    const hunting = woundsIn(hunterHeavierBy(1));

    expect(hunting).toBeGreaterThan(0);
    // A herbivore's, and that of a carnivore that isn't hunting, whichever of the two comes first.
    expect(woundsIn(preyHeavierBy(1)) / hunting).toBeCloseTo(BITE_BACK_SHARE);
    for (const pair of [
      [sized(PREY, 500, IGNORES), sized(BITER, 496, { ...HUNTER, ...HARMLESS })],
      [sized(PREY, 500, { ...HUNTER, ...HARMLESS }), sized(BITER, 496, IGNORES)],
    ]) {
      expect(woundsIn(pair, bothCarnivores) / hunting).toBeCloseTo(BITE_BACK_SHARE);
    }
  });

  it("two carnivores hunting each other both Bite in full", () => {
    const both = woundsIn([sized(PREY, 500, HUNTER), sized(BITER, 496, HUNTER)], bothCarnivores);
    const one = woundsIn(
      [sized(PREY, 500, { ...IGNORES, ...HARMLESS }), sized(BITER, 496, HUNTER)],
      bothCarnivores,
    );

    expect(one).toBeGreaterThan(0);
    expect(both).toBeCloseTo(2 * one);
  });

  it("a Bite fades on a Boid far smaller than the biter, hunting or Biting back", () => {
    const { fullTo, noneFrom } = BITE_SIZE_FADE;
    for (const biterHeavierBy of [hunterHeavierBy, preyHeavierBy]) {
      const share = (ratio: number) =>
        woundsIn(biterHeavierBy(ratio)) / woundsIn(biterHeavierBy(1));

      expect(share(fullTo)).toBeCloseTo(1);
      expect(share(Math.sqrt(fullTo * noneFrom))).toBeCloseTo(0.5);
      expect(share(noneFrom)).toBeCloseTo(0);
    }
  });

  it("a Boid far heavier than its biter is still Bitten in full", () => {
    const hunting = (ratio: number) =>
      woundsIn([sized(PREY, 500, HARMLESS, heavierBy(ratio)), sized(BITER, 496, HUNTER)]);
    const back = (ratio: number) =>
      woundsIn([
        sized(PREY, 500, {}),
        sized(BITER, 496, { ...HUNTER, ...HARMLESS }, heavierBy(ratio)),
      ]);

    for (const targetHeavierBy of [hunting, back]) {
      expect(targetHeavierBy(1)).toBeGreaterThan(0);
      expect(targetHeavierBy(4)).toBeCloseTo(targetHeavierBy(1));
    }
  });

  it("a Bite faded to nothing is not made: no Alarm, and no Eating Time ended, though the other's is", () => {
    const pile = { x: 500, y: 500, radius: 0.01 };
    // A hunter Biting a grazer on Food that Bites back, with a flockmate of the grazer's in Sight.
    const oneTickAt = (hunterHeavierBy: number) => {
      const world = createWorld({
        ...roomy,
        foodPatches: [pile],
        boids: [
          sized(PREY, 500, {}),
          sized(BITER, 496, HUNTER, heavierBy(hunterHeavierBy)),
          sized(PREY, 470, {}),
        ],
      });
      world.advance(1);
      const { tallies, boids } = world.snapshot();
      const eating = boids[0]?.eating;
      world.advance(1);
      return { tallies, eating, flockmateAlarm: world.snapshot().boids[2]?.alarm };
    };

    const near = oneTickAt(1);
    expect(near.tallies.bites).toBe(2);
    expect(near.eating).toBe(false);
    expect(near.flockmateAlarm).toBeGreaterThan(0.9);

    const far = oneTickAt(2 * BITE_SIZE_FADE.noneFrom);
    // Only the grazer's Bite back, on a hunter far heavier than it, which it takes in full.
    expect(far.tallies.bites).toBe(1);
    expect(far.tallies.mealsInterrupted).toBe(0);
    expect(far.eating).toBe(true);
    expect(far.flockmateAlarm).toBe(0);
  });
});

describe("Death by Bites", () => {
  it("a Boid whose Health Bites bring to zero dies of its wounds, however much Energy it has", () => {
    const world = createWorld({
      ...roomy,
      boids: [
        placed(PREY, 500, 500, HARMLESS, justShortOfReproducing(HARMLESS), 3),
        placed(BITER, 494, 500, { ...HUNTER, ...bite(1) }),
      ],
    });
    world.advance(2);
    expect(world.snapshot().species[PREY]?.population).toBe(1);

    world.advance(3);
    const { boids, species } = world.snapshot();
    expect(boids.map((boid) => boid.speciesId)).toEqual([BITER]);
    expect(species[PREY]?.extinct).toBe(true);
  });

  it("a Boid killed by Bites leaves a whole Carcass, which its killer eats from the next Tick", () => {
    const carcassFadeTicks = 1000;
    const world = createWorld({
      ...roomy,
      environment: { carcassFadeTicks },
      boids: [
        placed(PREY, 500, 500, HARMLESS, undefined, 1),
        placed(BITER, 494, 500, { ...HUNTER, ...bite(2), carcassAttitude: 1 }),
      ],
    });
    world.advance(1);
    const killed = world.snapshot();
    expect(killed.boids.map((boid) => boid.speciesId)).toEqual([BITER]);
    // Nothing of it is eaten on the killing Tick.
    expect(killed.boids[0]?.gut).toBe(0);
    expect(killed.boids[0]?.eating).toBe(false);
    expect(killed.carcasses).toHaveLength(1);
    const { energy: left = NaN, energyAtDeath = NaN } = killed.carcasses[0] ?? {};
    expect(left).toBe(energyAtDeath);

    // From the next Tick, it takes Mouthfuls of the Carcass, which loses more than fading.
    world.advance(1);
    expect(world.snapshot().boids[0]?.eating).toBe(true);
    expect(world.snapshot().boids[0]?.gut).toBeGreaterThan(0);
    world.advance(29);
    const fadedOnly = left - (30 * energyAtDeath) / carcassFadeTicks;
    expect(world.snapshot().carcasses[0]?.energy ?? 0).toBeLessThan(fadedOnly);
  });
});

describe("Healing", () => {
  // A lone Boid, so nothing Bites it while it heals.
  function aloneAfter(ticks: number, genome: Partial<Genome>, energy?: number, health?: number) {
    const [boid] = boidsAfter(
      { ...roomy, boids: [placed(PREY, 500, 500, genome, energy, health)] },
      ticks,
    );
    return boid;
  }

  it("a Boid's Health fraction says how whole it is, from a wounded Boid's part of its maximum Health to 1 when whole", () => {
    const heavy = { size: 8 };
    const maxHealth = massLawsOf({
      ...PLAIN_HERBIVORE_SEED,
      size: 8,
      toughnessRating: 0,
    }).maxHealth;
    const [whole, wounded] = boidsAfter(
      {
        ...roomy,
        boids: [
          placed(PREY, 300, 500, heavy, 400),
          placed(PREY, 700, 500, heavy, 400, maxHealth / 4),
        ],
      },
      0,
    );

    expect(whole?.healthFraction).toBe(1);
    expect(wounded?.healthFraction).toBeCloseTo(1 / 4, 12);
  });

  it("a wounded Boid heals over time and spends Energy to do so", () => {
    const whole = aloneAfter(100, {}, 100);
    const wounded = aloneAfter(100, {}, 100, 5);
    const maxHealth = maxHealthOf(whole);

    expect(whole?.health).toBe(maxHealth);
    expect(wounded?.health).toBeGreaterThan(5);
    expect(wounded?.health).toBeLessThan(maxHealth);
    expect(wounded?.energy).toBeLessThan(whole?.energy ?? NaN);
  });

  it("a heavier Boid heals more Health per tick, but more slowly for its size", () => {
    const heavy = { size: 8 };
    const light = aloneAfter(50, {}, 100, 1);
    const big = aloneAfter(50, heavy, 400, 1);
    const lightHealed = (light?.health ?? NaN) - 1;
    const bigHealed = (big?.health ?? NaN) - 1;

    expect(bigHealed).toBeGreaterThan(lightHealed);
    expect(bigHealed / maxHealthOf(big)).toBeLessThan(lightHealed / maxHealthOf(light));
  });

  it("a Boid with no Energy to spare doesn't heal", () => {
    // Enough to live through a tick, but not to pay for a tick's healing as well.
    const starving = aloneAfter(1, {}, 0.04, 5);

    expect(starving).toBeDefined();
    expect(starving?.health).toBe(5);
  });

  it("a Child is born at full Health, and its parent stays as wounded as it was", () => {
    const { reproductionEnergy } = massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 });
    const world = createWorld({
      ...roomy,
      environment: { mutationRate: 0 },
      boids: [placed(PREY, 500, 500, {}, reproductionEnergy * 1.05, 2)],
    });
    world.advance(1);
    const [parent, child] = world.snapshot().boids;
    const maxHealth = maxHealthOf(child);

    expect(child?.health).toBe(maxHealth);
    expect(parent?.health).toBeLessThan(3);
  });
});
