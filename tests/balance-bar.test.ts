import { describe, expect, it } from "vitest";
import {
  familiesAlive,
  familyEndings,
  judgeBalanceBar,
  type BarRun,
  type SpeciesEnding,
} from "../scripts/balanceBar";

// The default Environment's Food regrowth rate, which the bar's conditions are judged at.
const DEFAULT_RATE = 1;
const AVERAGES = { speed: 2, mass: 1, diet: 0.1, thicketAttitude: 0 };

/** A Species created with the World, alive with `population` Boids. */
function created(id: number, name: string, population: number): SpeciesEnding {
  return {
    id,
    name,
    parentSpeciesId: null,
    population,
    averages: population > 0 ? AVERAGES : null,
  };
}

/** Coral (herbivores) and Blue (carnivores), both alive. */
const BOTH_ALIVE = [created(0, "Coral", 200), created(1, "Blue", 30)];
/** Coral alone: Blue is Extinct. */
const CORAL_ALONE = [created(0, "Coral", 200), created(1, "Blue", 0)];

function run(seed: number, species: readonly SpeciesEnding[], rate = 1): BarRun {
  const boidCount = species.reduce((total, entry) => total + entry.population, 0);
  return { seed, rate, boidCounts: [340, boidCount], species };
}

describe("the Balance Bar's Species Families condition", () => {
  it("passes when at least 2 Species Families are alive in 4 of 5 seeds", () => {
    const runs = [
      run(1, BOTH_ALIVE),
      run(2, BOTH_ALIVE),
      run(3, CORAL_ALONE),
      run(4, BOTH_ALIVE),
      run(5, BOTH_ALIVE),
    ];

    expect(judgeBalanceBar(runs, DEFAULT_RATE).families.verdict).toBe("pass");
  });

  it("fails when only 3 of 5 seeds keep 2 Species Families alive", () => {
    const runs = [
      run(1, BOTH_ALIVE),
      run(2, CORAL_ALONE),
      run(3, CORAL_ALONE),
      run(4, BOTH_ALIVE),
      run(5, BOTH_ALIVE),
    ];

    expect(judgeBalanceBar(runs, DEFAULT_RATE).families.verdict).toBe("fail");
  });
});

describe("the Balance Bar's Species Families", () => {
  /** A Species founded by Speciation from `parentSpeciesId`. */
  function founded(id: number, name: string, parentSpeciesId: number, population: number) {
    return { ...created(id, name, population), parentSpeciesId };
  }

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
  it("judges the Species Families at Food regrowth 1×, whatever the other rates do", () => {
    const runs = [...fiveSeeds(CORAL_ALONE, 0.5), ...fiveSeeds(BOTH_ALIVE, 1)];

    expect(judgeBalanceBar(runs, DEFAULT_RATE).families.verdict).toBe("pass");
  });

  it("leaves the Species Families unchecked without runs at Food regrowth 1×", () => {
    expect(judgeBalanceBar(fiveSeeds(BOTH_ALIVE, 2), DEFAULT_RATE).families.verdict).toBe(
      "not checked",
    );
  });
});

describe("the Balance Bar's no-collapse condition", () => {
  it("fails when any seed falls to 0 Boids, even if it ends with Boids", () => {
    // Without Spawning a World can't come back from 0 Boids, but the bar doesn't rely on it.
    const collapsed = { ...run(3, BOTH_ALIVE), boidCounts: [340, 0, 230] };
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
    const { families, collapse, dial } = judgeBalanceBar(fiveSeeds(BOTH_ALIVE), 2);

    expect(families.label).toBe("2 Species Families alive in 4 of 5 seeds, at 2×");
    expect(collapse.label).toBe("no collapse to 0 Boids in any seed, at 2×");
    expect(dial.label).toBe("Food regrowth dial, Boids at 0.5× < 1× < 2×");
  });
});

describe("the balance harness's report of how a seed ended", () => {
  it("lists each surviving Species Family with the averages of each of its surviving Species", () => {
    const coral = { speed: 2.1, mass: 0.9, diet: 0.05, thicketAttitude: 0.4 };
    const coralII = { speed: 3.4, mass: 0.6, diet: 0.1, thicketAttitude: 1.2 };
    const blueII = { speed: 2.8, mass: 1.6, diet: 0.9, thicketAttitude: -0.7 };
    const species: SpeciesEnding[] = [
      { id: 0, name: "Coral", parentSpeciesId: null, population: 150, averages: coral },
      { id: 1, name: "Blue", parentSpeciesId: null, population: 0, averages: null },
      { id: 2, name: "Coral II", parentSpeciesId: 0, population: 60, averages: coralII },
      { id: 3, name: "Blue II", parentSpeciesId: 1, population: 20, averages: blueII },
      { id: 4, name: "Coral III", parentSpeciesId: 2, population: 0, averages: null },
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
