import { describe, expect, it } from "vitest";
import {
  deathsOf,
  deepestFallOf,
  familiesAlive,
  familyEndings,
  judgeBalanceBar,
  judgeSuccessCriteria,
  killsOf,
  nichesAtEnd,
  populationAfter,
  sizeEndingsOf,
  SUCCESS_CRITERIA,
  type BarRun,
  type EndingAverages,
  type FoundingRecord,
  type SpeciesEnding,
} from "../scripts/balanceBar";
import { createWorld, landscapeConditions, type Diet } from "../src/core";
import { landscape } from "./seamHelpers";
import type { Bars, Niche, NicheMovement, NicheRole } from "../src/story";
import type { Runaway } from "../scripts/runaways";

// The default Environment's Food regrowth rate, which the bar's conditions are judged at.
const DEFAULT_RATE = 1;
const AVERAGES: EndingAverages = {
  sprintRating: 10,
  mass: 1,
  diet: "herbivore",
  thicketAttitude: 0,
  power: 100,
  cruiseSpeed: 0.9,
  staminaRating: 10,
};
/** A plain Boid's bars. */
const PLAIN_BARS: Bars = { speed: 10, bite: 10, sight: 10, stamina: 10, toughness: 10, size: 10 };

/** A Species created with the World, alive with `population` Boids. */
function created(id: number, name: string, population: number): SpeciesEnding {
  return {
    id,
    name,
    parentSpeciesId: null,
    population,
    averages: population > 0 ? AVERAGES : null,
    niche: null,
    bars: population > 0 ? PLAIN_BARS : null,
    foodShares: null,
  };
}

/** A Species founded by Speciation from `parentSpeciesId`. */
function founded(
  id: number,
  name: string,
  parentSpeciesId: number,
  population: number,
): SpeciesEnding {
  return { ...created(id, name, population), parentSpeciesId };
}

/** Coral (herbivores) and Blue (carnivores), both alive. */
const BOTH_ALIVE = [created(0, "Coral", 200), created(1, "Blue", 30)];
/** Coral alone: Blue is Extinct. */
const CORAL_ALONE = [created(0, "Coral", 200), created(1, "Blue", 0)];

function run(
  seed: number,
  species: readonly SpeciesEnding[],
  rate = 1,
  foundings: readonly FoundingRecord[] = [],
): BarRun {
  const boidCount = species.reduce((total, entry) => total + entry.population, 0);
  return {
    seed,
    rate,
    boidCounts: [340, boidCount],
    checkpointTicks: [0, 3000],
    species,
    foundings,
    deaths: { wounds: 0, starvation: 0, swallowed: 0 },
    kills: { all: 0, pack: 0 },
  };
}

/** A Niche of no size word that doesn't herd, labelled as the story module labels it. */
function nicheAs(role: NicheRole, movement: NicheMovement | null = null): Niche {
  return {
    role,
    size: null,
    herding: false,
    closeness: 0,
    movement,
    swallowedShare: role === "swallower" ? 1 : 0,
    label: movement === null ? role : `${movement} ${role}`,
  };
}

/** A living Species with the given Diet and Niche. */
function living(id: number, name: string, diet: Diet, niche: Niche): SpeciesEnding {
  return { ...created(id, name, 50), averages: { ...AVERAGES, diet }, niche };
}

const GRAZER = living(0, "Coral", "herbivore", nicheAs("grazer"));
const HUNTER = living(1, "Blue", "carnivore", nicheAs("hunter"));
const SCAVENGER = living(2, "Green", "carnivore", nicheAs("scavenger"));
const SWALLOWER = living(4, "Lime", "carnivore", nicheAs("swallower"));
const THREE_NICHES = [GRAZER, HUNTER, SCAVENGER];
/** Another set of 3 Niches with a carnivore. */
const OTHER_THREE = [GRAZER, HUNTER, SWALLOWER];
/** 3 Niches, none of them a carnivore. */
const THREE_WITHOUT_CARNIVORES = [
  GRAZER,
  living(5, "Green II", "herbivore", nicheAs("grazer", "ambush")),
  living(6, "Lime II", "herbivore", nicheAs("grazer", "endurance")),
];
const GRAZERS_ONLY = [GRAZER, living(3, "Coral II", "herbivore", nicheAs("grazer"))];

/** A living Species named "Species <id>" whose Boids average `power`. */
function poweredSpecies(id: number, power: number): SpeciesEnding {
  return { ...created(id, `Species ${id}`, 50), averages: { ...AVERAGES, power } };
}

/** One run per seed, ending with the given line-up of Species. */
function seedsEnding(...lineUps: readonly (readonly SpeciesEnding[])[]): BarRun[] {
  return lineUps.map((species, k) => run(k + 1, species));
}

/** Five seeds at 1× that pass the gate's carnivore and Niche conditions: two sets of 3 Niches, each a carnivore. */
const VARIED = (): BarRun[] =>
  seedsEnding(THREE_NICHES, THREE_NICHES, THREE_NICHES, OTHER_THREE, OTHER_THREE);

describe("the Balance Bar's carnivore and Niche conditions, the gate", () => {
  it("passes carnivores alive in 4 of 5 seeds", () => {
    const four = seedsEnding(THREE_NICHES, THREE_NICHES, OTHER_THREE, OTHER_THREE, GRAZERS_ONLY);

    expect(judgeBalanceBar(four, DEFAULT_RATE).carnivores.verdict).toBe("pass");
  });

  it("fails the bar when carnivores live in only 3 of 5 seeds at 1×, though the rest passes", () => {
    const lineUps = [THREE_NICHES, THREE_NICHES, OTHER_THREE];
    const runs = [
      ...fiveSeeds([created(0, "Coral", 100)], 0.5),
      ...seedsEnding(...lineUps, THREE_WITHOUT_CARNIVORES, THREE_WITHOUT_CARNIVORES),
      ...fiveSeeds([created(0, "Coral", 400)], 2),
    ];

    const bar = judgeBalanceBar(runs, DEFAULT_RATE);

    expect(bar.carnivores.verdict).toBe("fail");
    expect(bar.carnivores.finding).toBe("in 3 of 5 seeds");
    expect(
      [bar.collapse, bar.dial, bar.crowding, bar.niches, bar.differentEndings].map(
        (c) => c.verdict,
      ),
    ).toEqual(["pass", "pass", "pass", "pass", "pass"]);
    expect(bar.overall).toBe("fail");
  });

  it("passes Species in 3 different Niches in 4 of 5 seeds", () => {
    const four = seedsEnding(THREE_NICHES, THREE_NICHES, OTHER_THREE, OTHER_THREE, GRAZERS_ONLY);

    expect(judgeBalanceBar(four, DEFAULT_RATE).niches.verdict).toBe("pass");
  });

  it("fails it when no 3 Species in different Niches live in 4 of 5", () => {
    const two = [GRAZER, HUNTER];
    const runs = [
      ...fiveSeeds([created(0, "Coral", 50)], 0.5),
      ...seedsEnding(THREE_NICHES, THREE_NICHES, OTHER_THREE, two, two),
      ...fiveSeeds([created(0, "Coral", 400)], 2),
    ];

    const bar = judgeBalanceBar(runs, DEFAULT_RATE);

    expect(bar.niches.verdict).toBe("fail");
    expect(bar.niches.finding).toBe("in 3 of 5 seeds");
    expect(bar.carnivores.verdict).toBe("pass");
    expect(bar.overall).toBe("fail");
  });

  it("the same set of Niches ending 4 of 5 seeds fails the different-endings condition, and 3 of 5 passes", () => {
    const four = seedsEnding(THREE_NICHES, THREE_NICHES, THREE_NICHES, THREE_NICHES, OTHER_THREE);

    expect(judgeBalanceBar(four, DEFAULT_RATE).differentEndings.verdict).toBe("fail");
    expect(judgeBalanceBar(VARIED(), DEFAULT_RATE).differentEndings.verdict).toBe("pass");
  });

  it("leaves the different-endings condition unchecked with too few seeds to judge", () => {
    // At 3 of 5, a single seed allows no seed at all to share its set of Niches.
    expect(judgeBalanceBar(seedsEnding(THREE_NICHES), DEFAULT_RATE).differentEndings.verdict).toBe(
      "not checked",
    );
  });

  it("scales the different-endings condition to fewer than 5 seeds", () => {
    const other = [GRAZER, HUNTER];
    const judge = (runs: BarRun[]) => judgeBalanceBar(runs, DEFAULT_RATE).differentEndings.verdict;

    // 2 or 3 seeds allow one seed a set; 4 seeds allow two.
    expect(judge(seedsEnding(THREE_NICHES, other))).toBe("pass");
    expect(judge(seedsEnding(THREE_NICHES, THREE_NICHES))).toBe("fail");
    expect(judge(seedsEnding(THREE_NICHES, other, GRAZERS_ONLY))).toBe("pass");
    expect(judge(seedsEnding(THREE_NICHES, THREE_NICHES, other))).toBe("fail");
    expect(judge(seedsEnding(THREE_NICHES, THREE_NICHES, other, other))).toBe("pass");
    expect(judge(seedsEnding(THREE_NICHES, THREE_NICHES, THREE_NICHES, other))).toBe("fail");
  });
});

describe("the Balance Bar's Species Families", () => {
  it("counts a Species founded by Speciation towards its Family, not on its own", () => {
    // Coral II split from Coral: with Blue Extinct, one Species Family is alive, not two.
    const species = [...CORAL_ALONE, founded(2, "Coral II", 0, 40)];

    expect(familiesAlive(species)).toEqual(["Coral"]);
  });

  it("keeps a Family alive through a founded Species after its root Species is Extinct", () => {
    // Blue is Extinct, but Blue III, founded from Blue II, founded from Blue, lives on.
    const species = [
      created(0, "Coral", 200),
      created(1, "Blue", 0),
      founded(2, "Blue II", 1, 0),
      founded(3, "Blue III", 2, 12),
    ];

    expect(familiesAlive(species)).toEqual(["Coral", "Blue"]);
  });
});

/** Five seeds at `rate`, every one ending with `species`. */
function fiveSeeds(species: readonly SpeciesEnding[], rate = 1): BarRun[] {
  return [1, 2, 3, 4, 5].map((seed) => run(seed, species, rate));
}

describe("the Balance Bar's conditions at the default Environment", () => {
  it("judges carnivores and Niches at Food regrowth 1×, whatever the other rates do", () => {
    const runs = [...fiveSeeds(GRAZERS_ONLY, 0.5), ...VARIED(), ...fiveSeeds(GRAZERS_ONLY, 2)];
    const bar = judgeBalanceBar(runs, DEFAULT_RATE);

    expect(bar.carnivores.verdict).toBe("pass");
    expect(bar.niches.verdict).toBe("pass");
  });

  it("leaves carnivores, Niches and endings unchecked without runs at Food regrowth 1×", () => {
    const bar = judgeBalanceBar(fiveSeeds(THREE_NICHES, 2), DEFAULT_RATE);

    expect(bar.carnivores.verdict).toBe("not checked");
    expect(bar.niches.verdict).toBe("not checked");
    expect(bar.differentEndings.verdict).toBe("not checked");
  });
});

describe("the Balance Bar's no-collapse condition", () => {
  it("fails when any seed falls to 0 Boids, even if it ends with Boids", () => {
    // Without Spawning a World can't come back from 0 Boids, but the bar doesn't rely on it.
    const collapsed = {
      ...run(3, BOTH_ALIVE),
      boidCounts: [340, 0, 230],
      checkpointTicks: [0, 3000, 6000],
    };
    const runs = [run(1, BOTH_ALIVE), run(2, BOTH_ALIVE), collapsed, run(4, BOTH_ALIVE)];

    expect(judgeBalanceBar(runs, DEFAULT_RATE).collapse.verdict).toBe("fail");
  });

  it("passes when every seed keeps Boids at every checkpoint", () => {
    expect(judgeBalanceBar(fiveSeeds(CORAL_ALONE), DEFAULT_RATE).collapse.verdict).toBe("pass");
  });

  it("ignores a collapse at Food regrowth 0.5×", () => {
    const starved = { ...run(1, [created(0, "Coral", 0)], 0.5), boidCounts: [340, 0] };

    expect(
      judgeBalanceBar([starved, ...fiveSeeds(BOTH_ALIVE)], DEFAULT_RATE).collapse.verdict,
    ).toBe("pass");
  });
});

describe("the Balance Bar's Food regrowth dial", () => {
  /** Seeds at `rate` ending with these Boids, one count per seed. */
  function ending(rate: number, ...boidCounts: number[]): BarRun[] {
    return boidCounts.map((end, k) => ({
      ...run(k + 1, BOTH_ALIVE, rate),
      boidCounts: [340, end],
      checkpointTicks: [0, 3000],
    }));
  }

  it("passes when the mean Boids at the end rise from 0.5× to 1× to 2× regrowth", () => {
    // One seed at 2× ends below one at 1×; the means over the seeds still rise.
    const runs = [...ending(0.5, 150, 170), ...ending(1, 300, 260), ...ending(2, 250, 500)];

    expect(judgeBalanceBar(runs, DEFAULT_RATE).dial.verdict).toBe("pass");
  });

  it("fails when 2× regrowth holds no more Boids than 1×", () => {
    const runs = [...ending(0.5, 150, 170), ...ending(1, 300, 260), ...ending(2, 290, 270)];

    expect(judgeBalanceBar(runs, DEFAULT_RATE).dial.verdict).toBe("fail");
  });

  it("fails when 0.5× regrowth holds more Boids than 1×", () => {
    const runs = [...ending(0.5, 330, 300), ...ending(1, 300, 260), ...ending(2, 450, 500)];

    expect(judgeBalanceBar(runs, DEFAULT_RATE).dial.verdict).toBe("fail");
  });

  it("is left unchecked without runs at all three of 0.5×, 1× and 2×", () => {
    const runs = [...ending(1, 300, 260), ...ending(2, 450, 500), ...ending(3, 600, 640)];

    expect(judgeBalanceBar(runs, DEFAULT_RATE).dial.verdict).toBe("not checked");
  });

  it("dials the rates as multiples of the default rate", () => {
    // With a default rate of 2, the dial is 1, 2 and 4.
    const runs = [...ending(1, 150, 170), ...ending(2, 300, 260), ...ending(4, 450, 500)];

    expect(judgeBalanceBar(runs, 2).dial.verdict).toBe("pass");
  });
});

describe("the Balance Bar's overall verdict", () => {
  const dialRising = (atDefault: readonly BarRun[]): BarRun[] => [
    ...fiveSeeds([created(0, "Coral", 100), created(1, "Blue", 10)], 0.5),
    ...atDefault,
    ...fiveSeeds([created(0, "Coral", 400), created(1, "Blue", 50)], 2),
  ];

  it("passes when every condition passes", () => {
    expect(judgeBalanceBar(dialRising(VARIED()), DEFAULT_RATE).overall).toBe("pass");
  });

  it("fails when any condition fails", () => {
    expect(judgeBalanceBar(dialRising(fiveSeeds(CORAL_ALONE)), DEFAULT_RATE).overall).toBe("fail");
  });

  it("is not checked when a condition is unchecked and none fails", () => {
    expect(judgeBalanceBar(VARIED(), DEFAULT_RATE).overall).toBe("not checked");
  });
});

describe("the Balance Bar's conditions", () => {
  it("each say what they ask, at the default Food regrowth rate given", () => {
    const { collapse, dial, carnivores, niches, differentEndings } = judgeBalanceBar(
      fiveSeeds(BOTH_ALIVE),
      2,
    );

    expect(carnivores.label).toBe("carnivores alive in 4 of 5 seeds, at 2×");
    expect(niches.label).toBe("3 Species in different Niches in 4 of 5 seeds, at 2×");
    expect(differentEndings.label).toBe(
      "no one set of Niches ending more than 3 of 5 seeds, at 2×",
    );
    expect(collapse.label).toBe("no collapse to 0 Boids in any seed, at 2×");
    expect(dial.label).toBe("Food regrowth dial, Boids at 0.5× < 1× < 2×");
  });
});

describe("the balance harness's report of how a seed ended", () => {
  it("lists each surviving Species Family with the averages of each of its surviving Species", () => {
    const coral: EndingAverages = {
      sprintRating: 10.5,
      mass: 0.9,
      diet: "herbivore",
      thicketAttitude: 0.4,
      power: 100,
      cruiseSpeed: 0.9,
      staminaRating: 10,
    };
    const coralII: EndingAverages = {
      sprintRating: 14.2,
      mass: 0.6,
      diet: "herbivore",
      thicketAttitude: 1.2,
      power: 100,
      cruiseSpeed: 0.9,
      staminaRating: 10,
    };
    const blueII: EndingAverages = {
      sprintRating: 12.8,
      mass: 1.6,
      diet: "carnivore",
      thicketAttitude: -0.7,
      power: 100,
      cruiseSpeed: 0.9,
      staminaRating: 10,
    };
    const species: SpeciesEnding[] = [
      {
        id: 0,
        name: "Coral",
        parentSpeciesId: null,
        population: 150,
        averages: coral,
        niche: null,
        bars: PLAIN_BARS,
        foodShares: null,
      },
      {
        id: 1,
        name: "Blue",
        parentSpeciesId: null,
        population: 0,
        averages: null,
        niche: null,
        bars: null,
        foodShares: null,
      },
      {
        id: 2,
        name: "Coral II",
        parentSpeciesId: 0,
        population: 60,
        averages: coralII,
        niche: null,
        bars: PLAIN_BARS,
        foodShares: null,
      },
      {
        id: 3,
        name: "Blue II",
        parentSpeciesId: 1,
        population: 20,
        averages: blueII,
        niche: null,
        bars: PLAIN_BARS,
        foodShares: null,
      },
      {
        id: 4,
        name: "Coral III",
        parentSpeciesId: 2,
        population: 0,
        averages: null,
        niche: null,
        bars: null,
        foodShares: null,
      },
    ];

    expect(familyEndings(species)).toEqual([
      {
        family: "Coral",
        species: [
          { name: "Coral", averages: coral },
          { name: "Coral II", averages: coralII },
        ],
      },
      { family: "Blue", species: [{ name: "Blue II", averages: blueII }] },
    ]);
  });
});

describe("the success criteria, reported", () => {
  it("leaves the Runaway criterion unchecked without runs at the default rate", () => {
    const report = judgeSuccessCriteria(fiveSeeds(THREE_NICHES, 2), DEFAULT_RATE, []);

    expect(report.runaways.verdict).toBe("not checked");
  });

  it("reports Power in balance in a seed when three-quarters of its Species are within 90–110", () => {
    const powered = [95, 100, 108, 130].map((power, k) => poweredSpecies(k, power));
    const { power } = judgeSuccessCriteria(seedsEnding(powered), DEFAULT_RATE, []);

    expect(power.verdict).toBe("reported");
    expect(power.finding).toBe("in balance in 1 of 1 seeds; seed 1 Species 3 outside the band");
  });

  it("reports Power out of balance, naming the Species outside the band", () => {
    const powered = [100, 130].map((power, k) => poweredSpecies(k, power));
    const { power } = judgeSuccessCriteria(seedsEnding(powered), DEFAULT_RATE, []);

    expect(power.verdict).toBe("reported");
    expect(power.finding).toBe("in balance in 0 of 1 seeds; seed 1 Species 1 outside the band");
  });

  it("skips a seed with no Species alive when judging Power, and is not checked if all are skipped", () => {
    const dead = [created(0, "Coral", 0)];
    const powered = [poweredSpecies(0, 100)];

    expect(judgeSuccessCriteria(seedsEnding(dead, powered), DEFAULT_RATE, []).power.finding).toBe(
      "in balance in 1 of 1 seeds; every Species within the band",
    );
    expect(judgeSuccessCriteria(seedsEnding(dead), DEFAULT_RATE, []).power.verdict).toBe(
      "not checked",
    );
  });

  const runaway = (trait: Runaway["trait"]): Runaway => ({
    seed: 1,
    species: "Coral",
    trait,
    bound: "max",
    boundValue: 1,
    start: 0.2,
    mid: 0.6,
    end: 0.9,
  });

  it("reports a size or speed Runaway Trait at the default rate, and no other", () => {
    const runs = fiveSeeds(THREE_NICHES);
    const runaways = (trait: Runaway["trait"]) =>
      judgeSuccessCriteria(runs, DEFAULT_RATE, [runaway(trait)]).runaways;

    expect(runaways("size")).toMatchObject({ verdict: "reported", finding: "seed 1 Coral size" });
    expect(runaways("sprintRating").finding).toBe("seed 1 Coral sprintRating");
    expect(runaways("biteRating")).toMatchObject({ verdict: "reported", finding: "none flagged" });
  });

  it("passes it with Power out of the band and a Runaway size Trait, both reported", () => {
    const strong = (lineUp: readonly SpeciesEnding[]) =>
      lineUp.map((entry) => ({
        ...entry,
        averages: { ...AVERAGES, ...entry.averages, power: 130 },
      }));
    const atDefault = seedsEnding(
      strong(THREE_NICHES),
      strong(THREE_NICHES),
      strong(THREE_NICHES),
      strong(OTHER_THREE),
      strong(OTHER_THREE),
    );
    const runs = [
      ...fiveSeeds([created(0, "Coral", 100)], 0.5),
      ...atDefault,
      ...fiveSeeds([created(0, "Coral", 400)], 2),
    ];

    const report = judgeSuccessCriteria(runs, DEFAULT_RATE, [runaway("size")]);

    expect(report.power.verdict).toBe("reported");
    expect(report.power.finding).toContain("in balance in 0 of 5 seeds");
    expect(report.runaways).toMatchObject({ verdict: "reported", finding: "seed 1 Coral size" });
    expect(judgeBalanceBar(runs, DEFAULT_RATE).overall).toBe("pass");
  });

  it("reports carnivores and Niches at the other rates, naming 0.5× and 2×", () => {
    const runs = [
      ...seedsEnding(THREE_NICHES, GRAZERS_ONLY).map((entry) => ({ ...entry, rate: 0.5 })),
      ...VARIED(),
      ...seedsEnding(THREE_NICHES, OTHER_THREE, [GRAZER, HUNTER]).map((entry) => ({
        ...entry,
        rate: 2,
      })),
    ];

    const { otherRates } = judgeSuccessCriteria(runs, DEFAULT_RATE, []);

    expect(otherRates.verdict).toBe("reported");
    expect(otherRates.finding).toBe(
      "at 0.5×, carnivores alive in 1 of 2 seeds and 3 Niches in 1 of 2; " +
        "at 2×, carnivores alive in 3 of 3 seeds and 3 Niches in 2 of 3",
    );
  });

  it("leaves the other rates unchecked with runs at the default rate only", () => {
    expect(judgeSuccessCriteria(VARIED(), DEFAULT_RATE, []).otherRates.verdict).toBe("not checked");
  });

  it("lists the Niches of the living Species by name, leaving out Species with none", () => {
    const silent = created(4, "Quiet", 20);

    expect(
      nichesAtEnd([GRAZER, silent, HUNTER]).map(({ name, niche }) => [name, niche.label]),
    ).toEqual([
      ["Coral", "grazer"],
      ["Blue", "hunter"],
    ]);
  });
});

describe("the swallowers criterion", () => {
  const grey = living(5, "Grey", "carnivore", nicheAs("swallower"));
  const pink = living(6, "Pink", "carnivore", nicheAs("swallower"));

  it("names the swallower Species at the default rate, seed by seed", () => {
    const runs = [
      run(1, [GRAZER, grey, pink]),
      run(2, THREE_NICHES),
      run(3, [GRAZER, pink]),
      // Not at the default rate, so not counted.
      run(1, [GRAZER, grey], 2),
    ];

    const { swallowers } = judgeSuccessCriteria(runs, DEFAULT_RATE, []);

    expect(swallowers.verdict).toBe("reported");
    expect(swallowers.finding).toBe(
      "3 swallower Species, in 2 of 3 seeds: " +
        "seed 1 Grey (swallower), Pink (swallower); seed 3 Pink (swallower)",
    );
  });

  it("says none when no Species lives by Swallowing", () => {
    const { swallowers } = judgeSuccessCriteria(seedsEnding(THREE_NICHES), DEFAULT_RATE, []);

    expect(swallowers.finding).toBe("0 swallower Species, in 0 of 1 seeds");
  });
});

/** A living Species whose Boids average `mass`, of the given Diet. */
function sized(
  id: number,
  mass: number,
  population: number,
  diet: Diet = "herbivore",
): SpeciesEnding {
  return { ...created(id, `Species ${id}`, population), averages: { ...AVERAGES, mass, diet } };
}

describe("the size endings", () => {
  const endingOf = (...species: SpeciesEnding[]) =>
    sizeEndingsOf([run(1, species)], DEFAULT_RATE)[0];

  it("call a seed with a small and a big herbivore Species a split", () => {
    expect(endingOf(sized(0, 0.3, 40), sized(1, 1, 30))?.ending).toBe("split");
  });

  it("don't count a herbivore Species that isn't established", () => {
    // 3 of 300 herbivores is under both 10 Boids and 5%.
    const ending = endingOf(sized(0, 0.3, 3), sized(1, 1, 297));

    expect(ending?.ending).toBe("medium");
    expect(ending?.herbivoreMasses).toEqual([1]);
  });

  it("call a seed with one herbivore Species of Mass 1 medium", () => {
    expect(endingOf(sized(0, 1, 50))?.ending).toBe("medium");
  });

  it("call a seed with herbivore Masses 0.8 and 1.1 medium", () => {
    expect(endingOf(sized(0, 0.8, 50), sized(1, 1.1, 50))?.ending).toBe("medium");
  });

  it("call a seed whose only herbivore Species has Mass 0.3 other", () => {
    expect(endingOf(sized(0, 0.3, 50))?.ending).toBe("other");
  });

  it("never count a carnivore Species", () => {
    const ending = endingOf(sized(0, 1, 50), sized(1, 0.2, 50, "carnivore"));

    expect(ending?.herbivoreMasses).toEqual([1]);
    expect(ending?.ending).toBe("medium");
  });

  it("are judged at the default Food regrowth rate only", () => {
    const runs = [run(1, [sized(0, 1, 50)], 2), run(2, [sized(0, 1, 50)], 1)];

    expect(sizeEndingsOf(runs, DEFAULT_RATE).map(({ seed }) => seed)).toEqual([2]);
  });

  it("are reported, naming the split and medium seeds and the median herbivore Mass", () => {
    const runs = [
      run(1, [sized(0, 1, 50)]),
      run(2, [sized(0, 0.3, 40), sized(1, 1, 30)]),
      run(3, [sized(0, 0.9, 50)]),
      run(4, [sized(0, 0.3, 40), sized(1, 1, 30)]),
    ];
    const { sizeEndings } = judgeSuccessCriteria(runs, DEFAULT_RATE, []);

    expect(sizeEndings.verdict).toBe("reported");
    expect(sizeEndings.finding).toBe(
      "splits in seeds 2, 4; medium in 1, 3; median herbivore Mass 0.95",
    );
  });

  it("report no median herbivore Mass when no herbivore is established", () => {
    const { sizeEndings } = judgeSuccessCriteria([run(1, [sized(0, 0.9, 50, "carnivore")])], 1, []);

    expect(sizeEndings.finding).toContain("median herbivore Mass none");
  });
});

describe("the deepest fall", () => {
  it("is the largest drop from any checkpoint to a later one, as a share of the earlier", () => {
    const counts = [100, 200, 120, 150, 60];
    const ticks = [0, 3000, 6000, 9000, 12000];

    expect(deepestFallOf(counts, ticks, 3000)).toBeCloseTo(0.7);
    expect(deepestFallOf(counts, ticks, 6000)).toBeCloseTo(0.6);
    expect(deepestFallOf([1, 2, 3], [0, 3000, 6000], 0)).toBe(0);
    expect(deepestFallOf([0, 5, 2], [0, 3000, 6000], 0)).toBeCloseTo(0.6);
  });

  it("is reported with its median and worst at each rate", () => {
    const falling = (seed: number, fall: number): BarRun => ({
      ...run(seed, BOTH_ALIVE),
      boidCounts: [100, 100, 100 * (1 - fall)],
      checkpointTicks: [
        0,
        SUCCESS_CRITERIA.deepestFall.fromTick,
        2 * SUCCESS_CRITERIA.deepestFall.fromTick,
      ],
    });
    const { deepestFall } = judgeSuccessCriteria(
      [falling(1, 0.2), falling(2, 0.6)],
      DEFAULT_RATE,
      [],
    );

    expect(deepestFall.verdict).toBe("reported");
    expect(deepestFall.finding).toContain("median 40%, worst 60% at 1×");
  });
});

describe("the Balance Bar's crowding condition", () => {
  const withTwoTimesEnding = (coral: number): BarRun[] => [
    ...fiveSeeds([created(0, "Coral", 100), created(1, "Blue", 10)], 0.5),
    ...VARIED(),
    ...fiveSeeds([created(0, "Coral", coral), created(1, "Blue", 100)], 2),
  ];

  it("fails when the 2× runs average 2,100 Boids at the end, and so does the overall verdict", () => {
    const bar = judgeBalanceBar(withTwoTimesEnding(2000), DEFAULT_RATE);

    expect(bar.crowding.verdict).toBe("fail");
    expect(bar.crowding.finding).toContain("2×");
    expect(bar.crowding.finding).toContain("2100");
    expect(bar.overall).toBe("fail");
  });

  it("passes when the 2× runs average 1,900 Boids at the end", () => {
    const bar = judgeBalanceBar(withTwoTimesEnding(1800), DEFAULT_RATE);

    expect(bar.crowding.verdict).toBe("pass");
    expect(bar.overall).toBe("pass");
  });
});

describe("the crowding finding's rates", () => {
  it("names the rate as a multiple of the default rate", () => {
    const runs = [
      ...fiveSeeds([created(0, "Coral", 100)], 0.02),
      ...fiveSeeds([created(0, "Coral", 150)], 0.04),
      ...fiveSeeds([created(0, "Coral", 2100)], 0.08),
    ];

    expect(judgeBalanceBar(runs, 0.04).crowding.finding).toBe("2× averaged 2100");
  });
});

describe("the size endings finding when a kind is empty", () => {
  it("says no splits and no medium endings", () => {
    const { sizeEndings } = judgeSuccessCriteria([run(1, [sized(0, 0.3, 50)])], 1, []);

    expect(sizeEndings.finding).toBe("no splits; no medium endings; median herbivore Mass 0.30");
  });
});

describe("a founded Species' population later", () => {
  // Samples at ticks 0, 60, 120 and 180: the last at ⌊200 / 60⌋ × 60.
  const history = [5, 6, 7, 8];

  it("reads the first sample at or after the founding tick plus the ticks later", () => {
    expect(populationAfter(history, 0, 60, 200, 120)).toBe(7);
  });

  it("reads the next sample when none falls exactly then", () => {
    expect(populationAfter(history, 10, 60, 200, 100)).toBe(7);
  });

  it("is null when the run ended first", () => {
    expect(populationAfter(history, 100, 60, 200, 120)).toBeNull();
  });

  it("reads a history that starts after tick 0 from its end", () => {
    // Founded at tick 70: samples at 120 and 180 only.
    expect(populationAfter([3, 9], 70, 60, 200, 100)).toBe(9);
  });
});

describe("the foundings criterion", () => {
  const later = SUCCESS_CRITERIA.foundings.laterTicks;
  const founding = (
    foundingPopulation: number,
    populationLater: number | null,
  ): FoundingRecord => ({
    foundedTick: 1_000,
    foundingPopulation,
    populationLater,
  });

  it("is reported, giving Speciations a run, the founding groups and the share alive, counting only judged foundings", () => {
    const runs = [
      run(1, BOTH_ALIVE, 1, [founding(10, 12), founding(30, 0)]),
      run(2, BOTH_ALIVE, 1, [founding(20, null), founding(24, 5)]),
      run(3, BOTH_ALIVE, 1, []),
      run(4, BOTH_ALIVE, 1, [founding(40, 0)]),
      run(5, BOTH_ALIVE, 1, []),
      // Not at the default rate, so not counted.
      run(1, BOTH_ALIVE, 2, [founding(11, 50)]),
    ];

    const { foundings } = judgeSuccessCriteria(runs, DEFAULT_RATE, []);

    expect(foundings.verdict).toBe("reported");
    expect(foundings.finding).toBe(
      `1.0 Speciations a run; founding groups median 24, smallest 10; ` +
        `2 of 4 alive ${later / 3_600} minutes later (50%)`,
    );
  });

  it("says so when no Species was founded", () => {
    const { foundings } = judgeSuccessCriteria(fiveSeeds(BOTH_ALIVE), DEFAULT_RATE, []);

    expect(foundings.verdict).toBe("reported");
    expect(foundings.finding).toBe("0.0 Speciations a run; no foundings");
  });

  it("says so when every founding came too late to judge", () => {
    const runs = [run(1, BOTH_ALIVE, 1, [founding(12, null)])];

    expect(judgeSuccessCriteria(runs, DEFAULT_RATE, []).foundings.finding).toBe(
      "1.0 Speciations a run; founding groups median 12, smallest 12; none judged, every founding too late in the run",
    );
  });

  it("is not checked without runs at the default rate", () => {
    const runs = [run(1, BOTH_ALIVE, 2, [founding(12, 3)])];

    expect(judgeSuccessCriteria(runs, DEFAULT_RATE, []).foundings.verdict).toBe("not checked");
  });
});

describe("the movement words criterion", () => {
  const ambusher = (id: number, name: string): SpeciesEnding =>
    living(id, name, "carnivore", nicheAs("hunter", "ambush"));
  const endurance = (id: number, name: string): SpeciesEnding =>
    living(id, name, "carnivore", nicheAs("hunter", "endurance"));

  it("counts the ambush and endurance Species at the default rate, naming them", () => {
    const runs = [
      run(1, [GRAZER, ambusher(1, "Blue")]),
      run(2, [GRAZER, HUNTER]),
      run(3, [
        GRAZER,
        living(1, "Blue", "carnivore", nicheAs("swallower", "ambush")),
        endurance(2, "Blue II"),
      ]),
      // Not at the default rate, so not counted.
      run(1, [GRAZER, endurance(1, "Blue")], 2),
    ];

    const { movement } = judgeSuccessCriteria(runs, DEFAULT_RATE, []);

    expect(movement.verdict).toBe("reported");
    expect(movement.finding).toBe(
      "2 ambush and 1 endurance Species, 3 in all, in 2 of 3 seeds: " +
        "seed 1 Blue (ambush hunter); seed 3 Blue (ambush swallower), Blue II (endurance hunter)",
    );
  });

  it("says none when no Species living on live Boids has a movement word", () => {
    const { movement } = judgeSuccessCriteria(seedsEnding(THREE_NICHES), DEFAULT_RATE, []);

    expect(movement.finding).toBe("0 ambush and 0 endurance Species, 0 in all, in 0 of 1 seeds");
  });
});

describe("the size endings count", () => {
  it("is reported beside the split seeds", () => {
    const runs = [
      run(1, [sized(0, 1, 50)]),
      run(2, [sized(0, 0.3, 40), sized(1, 1, 30)]),
      run(3, [sized(0, 0.3, 40), sized(1, 1, 30)]),
    ];

    expect(judgeSuccessCriteria(runs, DEFAULT_RATE, []).sizeSplits).toEqual({
      label: `seeds split by size, at ${DEFAULT_RATE}×`,
      verdict: "reported",
      finding: "2 of 3 seeds",
    });
  });
});

describe("the roles report", () => {
  const packHunter = living(5, "Grey", "carnivore", nicheAs("pack hunter"));
  const extinctSwallower: SpeciesEnding = {
    ...SWALLOWER,
    population: 0,
    averages: null,
    bars: null,
  };

  it("counts the living Species in each role", () => {
    const runs = [run(1, [...GRAZERS_ONLY, packHunter, extinctSwallower])];

    const { roles } = judgeSuccessCriteria(runs, DEFAULT_RATE, []);

    expect(roles).toEqual({
      label: "living Species in each role, at 1×",
      verdict: "reported",
      finding: "2 grazer, 0 hunter, 1 pack hunter, 0 scavenger, 0 swallower",
    });
  });

  it("counts them at every rate that was run, over its seeds", () => {
    const runs = [run(1, THREE_NICHES, 2), run(1, GRAZERS_ONLY, 0.5), run(2, [GRAZER], 0.5)];

    const { roles } = judgeSuccessCriteria(runs, DEFAULT_RATE, []);

    expect(roles.label).toBe("living Species in each role, at 0.5×, 2×");
    expect(roles.finding).toBe(
      "at 0.5×, 3 grazer, 0 hunter, 0 pack hunter, 0 scavenger, 0 swallower; " +
        "at 2×, 1 grazer, 1 hunter, 0 pack hunter, 1 scavenger, 0 swallower",
    );
  });

  it("is not checked without runs", () => {
    expect(judgeSuccessCriteria([], DEFAULT_RATE, []).roles.verdict).toBe("not checked");
  });
});

describe("the shared labels report", () => {
  const withSpeed = (id: number, speed: number, role: NicheRole = "grazer"): SpeciesEnding => ({
    ...living(id, `Species ${id}`, "herbivore", nicheAs(role)),
    bars: { ...PLAIN_BARS, speed },
  });
  const sharedLabelsOf = (runs: readonly BarRun[]) =>
    judgeSuccessCriteria(runs, DEFAULT_RATE, []).sharedLabels;

  it("counts pairs that share a label though a bar is 5 points apart", () => {
    // 5 and 10 are exactly 5 apart, 5 and 10.1 further, and 10 and 10.1 alike.
    const runs = [run(1, [withSpeed(0, 5), withSpeed(1, 10), withSpeed(2, 10.1)])];

    const sharedLabels = sharedLabelsOf(runs);

    expect(sharedLabels.verdict).toBe("reported");
    expect(sharedLabels.finding).toBe(
      "2 pairs in 1 of 1 seeds; the most different: " +
        "seed 1 Species 0 and Species 2 (grazer), speed 5.0 and 10.1",
    );
  });

  it("counts one pair as a pair, of living Species", () => {
    const { label, finding } = sharedLabelsOf([run(1, [withSpeed(0, 5), withSpeed(1, 10)])]);

    expect(label).toBe(
      "pairs of living Species sharing a label though a bar is 5 points apart, at 1×",
    );
    expect(finding).toMatch(/^1 pair in 1 of 1 seeds;/);
  });

  it("names the most different pair of all the seeds, by the bar furthest apart", () => {
    const tough: SpeciesEnding = {
      ...withSpeed(1, 16),
      bars: { ...PLAIN_BARS, speed: 16, toughness: 18 },
    };
    const runs = [
      run(1, [withSpeed(0, 5), withSpeed(1, 10)]),
      run(2, [withSpeed(0, 10), tough]),
      run(3, [withSpeed(0, 4), withSpeed(1, 10)]),
    ];

    expect(sharedLabelsOf(runs).finding).toBe(
      "3 pairs in 3 of 3 seeds; the most different: " +
        "seed 2 Species 0 and Species 1 (grazer), toughness 10.0 and 18.0",
    );
  });

  it("doesn't count two such Species in different runs, with different labels, or Extinct", () => {
    const extinct: SpeciesEnding = { ...withSpeed(2, 5), population: 0, averages: null };
    const runs = [
      run(1, [withSpeed(0, 5), withSpeed(1, 15, "scavenger")]),
      run(2, [withSpeed(0, 15), extinct]),
      // Not at the default rate, so not counted.
      run(1, [withSpeed(0, 5), withSpeed(1, 15)], 2),
    ];

    expect(sharedLabelsOf(runs).finding).toBe("0 pairs in 0 of 2 seeds");
  });

  it("is not checked without runs at the default rate", () => {
    expect(sharedLabelsOf([run(1, THREE_NICHES, 2)]).verdict).toBe("not checked");
  });
});

describe("how specialised carnivores are, and how Boids die, reported", () => {
  /** A Species of the given Diet whose largest food share is `largest`, the rest Food or kills. */
  const eating = (id: number, diet: Diet, largest: number, population = 50): SpeciesEnding => ({
    ...created(id, `Species ${id}`, population),
    averages: population > 0 ? { ...AVERAGES, diet } : null,
    foodShares: {
      food: 1 - largest,
      kills: largest,
      carcasses: 0,
      swallows: 0,
    },
  });

  it("specialism is the mean largest food share of living carnivore Species", () => {
    const lineUp = [
      eating(0, "carnivore", 0.9),
      eating(1, "carnivore", 0.5),
      eating(2, "herbivore", 1),
      eating(3, "carnivore", 1, 0),
    ];

    const { specialism } = judgeSuccessCriteria(seedsEnding(lineUp), DEFAULT_RATE, []);

    expect(specialism.verdict).toBe("reported");
    expect(specialism.finding).toBe("70% over 2 carnivore Species");
  });

  it("starvation and pack kills are shares of all Deaths and all kills", () => {
    const runs = [
      {
        ...run(1, BOTH_ALIVE),
        deaths: { wounds: 20, starvation: 50, swallowed: 10 },
        kills: { all: 30, pack: 10 },
      },
      {
        ...run(2, BOTH_ALIVE),
        deaths: { wounds: 10, starvation: 10, swallowed: 0 },
        kills: { all: 10, pack: 0 },
      },
    ];

    const report = judgeSuccessCriteria(runs, DEFAULT_RATE, []);

    expect(report.starvation.finding).toBe("60% of 100 Deaths");
    expect(report.packKills.finding).toBe("25% of 40 kills");
  });

  it("with no carnivores, Deaths or kills there is nothing to report a share of", () => {
    const report = judgeSuccessCriteria(seedsEnding(CORAL_ALONE), DEFAULT_RATE, []);

    expect([report.specialism, report.starvation, report.packKills].map((c) => c.verdict)).toEqual([
      "not checked",
      "not checked",
      "not checked",
    ]);
  });

  it("a World's Deaths are counted by cause, and its kills summed over every Species' Food Web", () => {
    const meat = (speciesId: number, kills: number, packKills: number) => ({
      speciesId,
      kills,
      packKills,
      killKept: 0,
      carcassKept: 0,
      swallowKept: 0,
    });
    const tallies = {
      ...createWorld(landscapeConditions(landscape("classic"), 1)).snapshot().tallies,
      kills: 3,
      starvations: 4,
      swallows: 5,
      foodWeb: [
        { speciesId: 0, foodKept: 0, meat: [meat(1, 2, 1)] },
        { speciesId: 1, foodKept: 0, meat: [meat(0, 6, 3), meat(1, 1, 0)] },
      ],
    };

    expect(deathsOf(tallies)).toEqual({ wounds: 3, starvation: 4, swallowed: 5 });
    expect(killsOf(tallies)).toEqual({ all: 9, pack: 4 });
  });
});
