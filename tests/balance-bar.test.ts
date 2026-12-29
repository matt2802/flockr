import { describe, expect, it } from "vitest";
import {
  deepestFallOf,
  familiesAlive,
  familyEndings,
  judgeBalanceBar,
  judgeSuccessCriteria,
  nichesAtEnd,
  populationAfter,
  sizeEndingsOf,
  SUCCESS_CRITERIA,
  type BarRun,
  type FoundingRecord,
  type SpeciesEnding,
} from "../scripts/balanceBar";
import { NICHE_RULES, type RecentFoodWeb } from "../scripts/niches";
import type { Runaway } from "../scripts/runaways";

// The default Environment's Food regrowth rate, which the bar's conditions are judged at.
const DEFAULT_RATE = 1;
const AVERAGES = {
  sprintRating: 10,
  mass: 1,
  diet: 0.1,
  thicketAttitude: 0,
  closeness: 0,
  power: 100,
  cruiseSpeed: 0.9,
  staminaRating: 10,
};

/** A Species created with the World, alive with `population` Boids. */
function created(id: number, name: string, population: number): SpeciesEnding {
  return {
    id,
    name,
    parentSpeciesId: null,
    population,
    averages: population > 0 ? AVERAGES : null,
    recentFoodWeb: null,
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
  };
}

describe("the Balance Bar's Species condition", () => {
  it("passes when at least 2 Species are alive in 4 of 5 seeds", () => {
    const runs = [
      run(1, BOTH_ALIVE),
      run(2, BOTH_ALIVE),
      run(3, CORAL_ALONE),
      run(4, BOTH_ALIVE),
      run(5, BOTH_ALIVE),
    ];

    expect(judgeBalanceBar(runs, DEFAULT_RATE).species.verdict).toBe("pass");
  });

  it("counts Species, not Species Families: one Family speciated into 2 living Species passes", () => {
    // Blue is Extinct; Coral II, founded from Coral, lives beside it, so one Family has 2 Species.
    const runs = [1, 2, 3, 4, 5].map((seed) =>
      run(seed, [...CORAL_ALONE, founded(2, "Coral II", 0, 40)]),
    );

    expect(judgeBalanceBar(runs, DEFAULT_RATE).species.verdict).toBe("pass");
  });

  it("fails when only 3 of 5 seeds keep 2 Species alive", () => {
    const runs = [
      run(1, BOTH_ALIVE),
      run(2, CORAL_ALONE),
      run(3, CORAL_ALONE),
      run(4, BOTH_ALIVE),
      run(5, BOTH_ALIVE),
    ];

    expect(judgeBalanceBar(runs, DEFAULT_RATE).species.verdict).toBe("fail");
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
  it("judges the Species at Food regrowth 1×, whatever the other rates do", () => {
    const runs = [...fiveSeeds(CORAL_ALONE, 0.5), ...fiveSeeds(BOTH_ALIVE, 1)];

    expect(judgeBalanceBar(runs, DEFAULT_RATE).species.verdict).toBe("pass");
  });

  it("leaves the Species unchecked without runs at Food regrowth 1×", () => {
    expect(judgeBalanceBar(fiveSeeds(BOTH_ALIVE, 2), DEFAULT_RATE).species.verdict).toBe(
      "not checked",
    );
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
  const dialRising = (species: readonly SpeciesEnding[]): BarRun[] => [
    ...fiveSeeds([created(0, "Coral", 100), created(1, "Blue", 10)], 0.5),
    ...fiveSeeds(species),
    ...fiveSeeds([created(0, "Coral", 400), created(1, "Blue", 50)], 2),
  ];

  it("passes when every condition passes", () => {
    expect(judgeBalanceBar(dialRising(BOTH_ALIVE), DEFAULT_RATE).overall).toBe("pass");
  });

  it("fails when any condition fails", () => {
    expect(judgeBalanceBar(dialRising(CORAL_ALONE), DEFAULT_RATE).overall).toBe("fail");
  });

  it("is not checked when a condition is unchecked and none fails", () => {
    expect(judgeBalanceBar(fiveSeeds(BOTH_ALIVE), DEFAULT_RATE).overall).toBe("not checked");
  });
});

describe("the Balance Bar's conditions", () => {
  it("each say what they ask, at the default Food regrowth rate given", () => {
    const { species, collapse, dial } = judgeBalanceBar(fiveSeeds(BOTH_ALIVE), 2);

    expect(species.label).toBe("2 Species alive in 4 of 5 seeds, at 2×");
    expect(collapse.label).toBe("no collapse to 0 Boids in any seed, at 2×");
    expect(dial.label).toBe("Food regrowth dial, Boids at 0.5× < 1× < 2×");
  });
});

describe("the balance harness's report of how a seed ended", () => {
  it("lists each surviving Species Family with the averages of each of its surviving Species", () => {
    const coral = {
      sprintRating: 10.5,
      mass: 0.9,
      diet: 0.05,
      thicketAttitude: 0.4,
      closeness: 0,
      power: 100,
      cruiseSpeed: 0.9,
      staminaRating: 10,
    };
    const coralII = {
      sprintRating: 14.2,
      mass: 0.6,
      diet: 0.1,
      thicketAttitude: 1.2,
      closeness: 0,
      power: 100,
      cruiseSpeed: 0.9,
      staminaRating: 10,
    };
    const blueII = {
      sprintRating: 12.8,
      mass: 1.6,
      diet: 0.9,
      thicketAttitude: -0.7,
      closeness: 0,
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
        recentFoodWeb: null,
      },
      {
        id: 1,
        name: "Blue",
        parentSpeciesId: null,
        population: 0,
        averages: null,
        recentFoodWeb: null,
      },
      {
        id: 2,
        name: "Coral II",
        parentSpeciesId: 0,
        population: 60,
        averages: coralII,
        recentFoodWeb: null,
      },
      {
        id: 3,
        name: "Blue II",
        parentSpeciesId: 1,
        population: 20,
        averages: blueII,
        recentFoodWeb: null,
      },
      {
        id: 4,
        name: "Coral III",
        parentSpeciesId: 2,
        population: 0,
        averages: null,
        recentFoodWeb: null,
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

// What the success criteria ask, reported beside the bar and not yet judged by it.
const GRAZING: RecentFoodWeb = {
  foodKept: 100,
  killKept: 0,
  carcassKept: 0,
  kills: 0,
  packKills: 0,
};
const HUNTING: RecentFoodWeb = {
  foodKept: 0,
  killKept: 100,
  carcassKept: 0,
  kills: 10,
  packKills: 0,
};
const SCAVENGING: RecentFoodWeb = {
  foodKept: 0,
  killKept: 0,
  carcassKept: 100,
  kills: 0,
  packKills: 0,
};

/** A living Species with the given Diet and recent Food Web. */
function eating(
  id: number,
  name: string,
  diet: number,
  recentFoodWeb: RecentFoodWeb,
): SpeciesEnding {
  return { ...created(id, name, 50), averages: { ...AVERAGES, diet }, recentFoodWeb };
}

const GRAZER = eating(0, "Coral", 0.1, GRAZING);
const HUNTER = eating(1, "Blue", 0.9, HUNTING);
const SCAVENGER = eating(2, "Green", 0.6, SCAVENGING);
const THREE_NICHES = [GRAZER, HUNTER, SCAVENGER];
const GRAZERS_ONLY = [GRAZER, eating(3, "Coral II", 0.1, GRAZING)];

/** A living Species named "Species <id>" whose Boids average `power`. */
function poweredSpecies(id: number, power: number): SpeciesEnding {
  return { ...created(id, `Species ${id}`, 50), averages: { ...AVERAGES, power } };
}

/** One run per seed, ending with the given line-up of Species. */
function seedsEnding(...lineUps: readonly (readonly SpeciesEnding[])[]): BarRun[] {
  return lineUps.map((species, k) => run(k + 1, species));
}

describe("the success criteria", () => {
  it("carnivores alive in 4 of 5 seeds pass the carnivore criterion", () => {
    const four = seedsEnding(THREE_NICHES, THREE_NICHES, THREE_NICHES, THREE_NICHES, GRAZERS_ONLY);
    const three = seedsEnding(THREE_NICHES, THREE_NICHES, THREE_NICHES, GRAZERS_ONLY, GRAZERS_ONLY);

    expect(judgeSuccessCriteria(four, DEFAULT_RATE, []).carnivores.verdict).toBe("pass");
    expect(judgeSuccessCriteria(three, DEFAULT_RATE, []).carnivores.verdict).toBe("fail");
  });

  it("Species in 3 different Niches in 4 of 5 seeds pass the Niche criterion", () => {
    const four = seedsEnding(THREE_NICHES, THREE_NICHES, THREE_NICHES, THREE_NICHES, GRAZERS_ONLY);
    const three = seedsEnding(THREE_NICHES, THREE_NICHES, THREE_NICHES, GRAZERS_ONLY, GRAZERS_ONLY);

    expect(judgeSuccessCriteria(four, DEFAULT_RATE, []).niches.verdict).toBe("pass");
    expect(judgeSuccessCriteria(three, DEFAULT_RATE, []).niches.verdict).toBe("fail");
  });

  it("the same set of Niches ending 4 of 5 seeds fails the different-endings criterion, and 3 of 5 passes", () => {
    const other = [GRAZER, HUNTER];
    const four = seedsEnding(THREE_NICHES, THREE_NICHES, THREE_NICHES, THREE_NICHES, other);
    const three = seedsEnding(THREE_NICHES, THREE_NICHES, THREE_NICHES, other, GRAZERS_ONLY);

    expect(judgeSuccessCriteria(four, DEFAULT_RATE, []).differentEndings.verdict).toBe("fail");
    expect(judgeSuccessCriteria(three, DEFAULT_RATE, []).differentEndings.verdict).toBe("pass");
  });

  it("leaves the different-endings criterion unchecked with too few seeds to judge", () => {
    // At 3 of 5, a single seed allows no seed at all to share its set of Niches.
    expect(
      judgeSuccessCriteria(seedsEnding(THREE_NICHES), DEFAULT_RATE, []).differentEndings.verdict,
    ).toBe("not checked");
  });

  it("scales the different-endings criterion to fewer than 5 seeds", () => {
    const other = [GRAZER, HUNTER];
    const judge = (runs: BarRun[]) =>
      judgeSuccessCriteria(runs, DEFAULT_RATE, []).differentEndings.verdict;

    // 2 or 3 seeds allow one seed a set; 4 seeds allow two.
    expect(judge(seedsEnding(THREE_NICHES, other))).toBe("pass");
    expect(judge(seedsEnding(THREE_NICHES, THREE_NICHES))).toBe("fail");
    expect(judge(seedsEnding(THREE_NICHES, other, GRAZERS_ONLY))).toBe("pass");
    expect(judge(seedsEnding(THREE_NICHES, THREE_NICHES, other))).toBe("fail");
    expect(judge(seedsEnding(THREE_NICHES, THREE_NICHES, other, other))).toBe("pass");
    expect(judge(seedsEnding(THREE_NICHES, THREE_NICHES, THREE_NICHES, other))).toBe("fail");
  });

  it("leaves the Runaway criterion unchecked without runs at the default rate", () => {
    const report = judgeSuccessCriteria(fiveSeeds(THREE_NICHES, 2), DEFAULT_RATE, []);

    expect(report.runaways.verdict).toBe("not checked");
  });

  it("Power passes when three-quarters of each seed's Species are within 90–110", () => {
    const powered = [95, 100, 108, 130].map((power, k) => poweredSpecies(k, power));

    expect(judgeSuccessCriteria(seedsEnding(powered), DEFAULT_RATE, []).power.verdict).toBe("pass");
  });

  it("Power fails and names the Species outside the band", () => {
    const powered = [100, 130].map((power, k) => poweredSpecies(k, power));
    const { power } = judgeSuccessCriteria(seedsEnding(powered), DEFAULT_RATE, []);

    expect(power.verdict).toBe("fail");
    expect(power.finding).toContain("Species 1");
  });

  it("skips a seed with no Species alive when judging Power, and is not checked if all are skipped", () => {
    const dead = [created(0, "Coral", 0)];
    const powered = [poweredSpecies(0, 100)];

    expect(judgeSuccessCriteria(seedsEnding(dead, powered), DEFAULT_RATE, []).power.verdict).toBe(
      "pass",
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

  it("a size or speed Runaway Trait at the default rate fails the Runaway criterion", () => {
    const runs = fiveSeeds(THREE_NICHES);

    expect(judgeSuccessCriteria(runs, DEFAULT_RATE, [runaway("size")]).runaways.verdict).toBe(
      "fail",
    );
    expect(
      judgeSuccessCriteria(runs, DEFAULT_RATE, [runaway("sprintRating")]).runaways.verdict,
    ).toBe("fail");
    expect(judgeSuccessCriteria(runs, DEFAULT_RATE, [runaway("biteRating")]).runaways.verdict).toBe(
      "pass",
    );
  });

  it("the success criteria never decide the bar's verdict", () => {
    const failing = fiveSeeds(GRAZERS_ONLY);
    const runs = [
      ...fiveSeeds(
        GRAZERS_ONLY.map((s) => ({ ...s, population: 10 })),
        0.5,
      ),
      ...failing,
      ...fiveSeeds(
        GRAZERS_ONLY.map((s) => ({ ...s, population: 400 })),
        2,
      ),
    ];
    const report = judgeSuccessCriteria(runs, DEFAULT_RATE, [runaway("size")]);

    expect(report.carnivores.verdict).toBe("fail");
    expect(report.niches.verdict).toBe("fail");
    expect(report.differentEndings.verdict).toBe("fail");
    expect(report.runaways.verdict).toBe("fail");
    expect(judgeBalanceBar(runs, DEFAULT_RATE).overall).toBe("pass");
  });

  it("lists the Niches of the living Species by name, leaving out Species with none", () => {
    const silent = { ...created(4, "Quiet", 20), recentFoodWeb: null };

    expect(
      nichesAtEnd([GRAZER, silent, HUNTER]).map(({ name, niche }) => [name, niche.label]),
    ).toEqual([
      ["Coral", "grazer"],
      ["Blue", "hunter"],
    ]);
  });
});

/** A living Species whose Boids average `mass` and `diet`. */
function sized(id: number, mass: number, population: number, diet = 0.1): SpeciesEnding {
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
    const ending = endingOf(sized(0, 1, 50), sized(1, 0.2, 50, 0.9));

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
    const { sizeEndings } = judgeSuccessCriteria([run(1, [sized(0, 0.9, 50, 0.9)])], 1, []);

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
    ...fiveSeeds(BOTH_ALIVE, 1),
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
  const { ambusherCruiseSpeed, ambusherStaminaRating, enduranceStaminaRating } = NICHE_RULES;
  const moving = (
    id: number,
    name: string,
    cruiseSpeed: number,
    staminaRating: number,
  ): SpeciesEnding => ({
    ...eating(id, name, 0.9, HUNTING),
    averages: { ...AVERAGES, diet: 0.9, cruiseSpeed, staminaRating },
  });
  const ambusher = (id: number, name: string): SpeciesEnding =>
    moving(id, name, ambusherCruiseSpeed / 2, ambusherStaminaRating - 2);
  const endurance = (id: number, name: string): SpeciesEnding =>
    moving(id, name, 0.9, enduranceStaminaRating + 2);

  it("counts the ambusher and endurance hunter Species at the default rate, naming them", () => {
    const runs = [
      run(1, [GRAZER, ambusher(1, "Blue")]),
      run(2, [GRAZER, HUNTER]),
      run(3, [GRAZER, ambusher(1, "Blue"), endurance(2, "Blue II")]),
      // Not at the default rate, so not counted.
      run(1, [GRAZER, endurance(1, "Blue")], 2),
    ];

    const { movement } = judgeSuccessCriteria(runs, DEFAULT_RATE, []);

    expect(movement.verdict).toBe("reported");
    expect(movement.finding).toBe(
      "2 ambusher and 1 endurance hunter Species, 3 in all, in 2 of 3 seeds: " +
        "seed 1 Blue (ambusher hunter); seed 3 Blue (ambusher hunter), Blue II (endurance hunter)",
    );
  });

  it("says none when no hunter moves differently", () => {
    const { movement } = judgeSuccessCriteria(seedsEnding(THREE_NICHES), DEFAULT_RATE, []);

    expect(movement.finding).toBe(
      "0 ambusher and 0 endurance hunter Species, 0 in all, in 0 of 1 seeds",
    );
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
