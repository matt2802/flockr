import { describe, expect, it } from "vitest";
import { createWorld, landscapeConditions, physiqueOf, PLAIN_HERBIVORE_SEED } from "../src/core";
import { STORY_RULES, type Niche } from "../src/story";
import { numbersOf } from "../scripts/args";
import { countsOf } from "../scripts/countsOf";
import {
  judgeLineage,
  judgeViability,
  lineageOf,
  runViability,
  viabilityConditions,
  WAY_DESIGNS,
  WAYS_OF_LIFE,
  type ViabilityRun,
  type WayOfLife,
} from "../scripts/waysOfLife";
import { landscape } from "./seamHelpers";

const classic = landscape("classic");

const run = (way: WayOfLife, viable: boolean): ViabilityRun => ({
  way,
  landscape: "classic",
  seed: 1,
  viable,
  lineagePopulation: viable ? 1 : 0,
  lineageLabels: [],
  fewestBoids: 100,
});

const times = <T>(n: number, value: T): T[] => Array.from({ length: n }, () => value);

const niche = (parts: Partial<Niche>): Niche => ({
  role: "grazer",
  size: null,
  herding: false,
  closeness: 0,
  movement: null,
  swallowedShare: 0,
  drunkShare: 0,
  label: "",
  ...parts,
});

describe("the viability test's designed Species", () => {
  it("a designed Species takes the place of the starting Species of its kind, with its count", () => {
    const plain = landscapeConditions(classic, 1).species ?? [];
    const { species = [] } = viabilityConditions(classic, 1, "pack hunter");

    expect(species).toHaveLength(plain.length);
    expect(species.map((s) => s.boidCount)).toEqual(plain.map((s) => s.boidCount));
    expect(species[1]?.seed).toEqual(WAY_DESIGNS["pack hunter"].seed);
    expect(species[0]?.seed).toEqual(plain[0]?.seed);
  });

  it("tank grazers also get plain grazers beside them, at half their count", () => {
    const { species = [] } = viabilityConditions(classic, 1, "tank grazer");

    expect(species.map((s) => s.boidCount)).toEqual([300, 40, 150]);
    expect(species[0]?.seed).toEqual(WAY_DESIGNS["tank grazer"].seed);
    expect(species[2]?.seed).toEqual(PLAIN_HERBIVORE_SEED);
  });

  it("every design is at about a plain Boid's Power", () => {
    for (const way of WAYS_OF_LIFE) {
      const { power } = physiqueOf(WAY_DESIGNS[way].seed);
      expect(power, way).toBeGreaterThan(85);
      expect(power, way).toBeLessThan(115);
    }
  });

  it("a herd grazer must herd and a tank grazer be large, and any grazer is a darter", () => {
    const fits = (way: WayOfLife, parts: Partial<Niche>) => WAY_DESIGNS[way].fits(niche(parts));

    expect([fits("herd grazer", { herding: true }), fits("herd grazer", {})]).toEqual([
      true,
      false,
    ]);
    expect([fits("tank grazer", { size: "large" }), fits("tank grazer", {})]).toEqual([
      true,
      false,
    ]);
    expect([fits("darter", {}), fits("darter", { role: "hunter" })]).toEqual([true, false]);
    expect(fits("solo hunter", { role: "pack hunter" })).toBe(false);
  });
});

describe("the viability test's judgement", () => {
  const verdict = (way: WayOfLife, viable: number, runs = 25) =>
    judgeViability([...times(viable, run(way, true)), ...times(runs - viable, run(way, false))])[0]
      ?.verdict;

  it("a way passes at its own line: 13 of 25, or 12 for herd grazers and pack hunters", () => {
    expect([verdict("darter", 13), verdict("darter", 12)]).toEqual(["pass", "fail"]);
    expect([verdict("herd grazer", 12), verdict("herd grazer", 11)]).toEqual(["pass", "fail"]);
    expect([verdict("pack hunter", 12), verdict("pack hunter", 11)]).toEqual(["pass", "fail"]);
  });

  it("with fewer than 25 runs a way needs the same share of them, rounded up", () => {
    expect([verdict("darter", 3, 5), verdict("darter", 2, 5)]).toEqual(["pass", "fail"]);
  });

  it("judges only the ways that were run, in their own order", () => {
    const conditions = judgeViability([run("solo hunter", true), run("darter", false)]);

    expect(conditions.map((c) => c.verdict)).toEqual(["fail", "pass"]);
    expect(conditions[0]?.label).toContain("darter");
  });
});

describe("a viability run", () => {
  it("a lineage is the designed Species and every Species descended from it", () => {
    const species = [null, null, 1, 0, 2].map((parentSpeciesId, id) => ({ id, parentSpeciesId }));

    expect(lineageOf(species, 1).map((s) => s.id)).toEqual([1, 2, 4]);
  });

  // Species 2 descends from 0, the designed one; Species 1 is outside its lineage.
  const species = (descendantPopulation: number) => [
    { id: 0, parentSpeciesId: null, population: 0 },
    { id: 1, parentSpeciesId: null, population: 30 },
    { id: 2, parentSpeciesId: 0, population: descendantPopulation },
  ];
  const storyOf = (id: number, role: Niche["role"]) =>
    [id, { niche: niche({ role }), label: role }] as const;

  it("a fitting label on a living Species of the lineage makes the way viable", () => {
    const stories = new Map([storyOf(1, "grazer"), storyOf(2, "hunter")]);

    expect(judgeLineage("solo hunter", species(12), 0, stories)).toEqual({
      viable: true,
      lineagePopulation: 12,
      lineageLabels: ["hunter"],
    });
  });

  it("a fitting label outside the lineage doesn't make the way viable", () => {
    const stories = new Map([storyOf(1, "hunter"), storyOf(2, "grazer")]);

    expect(judgeLineage("solo hunter", species(12), 0, stories).viable).toBe(false);
  });

  it("a fitting label on an Extinct Species doesn't make the way viable", () => {
    const stories = new Map([storyOf(0, "hunter"), storyOf(2, "hunter")]);

    expect(judgeLineage("solo hunter", species(0), 0, stories)).toEqual({
      viable: false,
      lineagePopulation: 0,
      lineageLabels: [],
    });
  });

  it("a short run ends with the lineage counted and its labels read", () => {
    const result = runViability(classic, 1, "solo hunter", 2 * STORY_RULES.readingTicks);

    expect(result.lineagePopulation).toBeGreaterThan(0);
    expect(result.lineageLabels.length).toBeGreaterThan(0);
    const world = createWorld(viabilityConditions(classic, 1, "solo hunter"));
    const counts = [world.snapshot().boids.length];
    for (let reading = 0; reading < 2; reading++) {
      world.advance(STORY_RULES.readingTicks);
      counts.push(world.snapshot().boids.length);
    }
    expect(result.fewestBoids).toBe(Math.min(...counts));
  });
});

describe("a harness run's number flags", () => {
  it("reads the comma-separated numbers, or the fallback when the flag is left out", () => {
    expect(numbersOf(["--seeds", "6,7"], "seeds", [1])).toEqual([6, 7]);
    expect(numbersOf([], "seeds", [1])).toEqual([1]);
  });

  it("returns an error for a value that isn't a finite number", () => {
    expect(numbersOf(["--ticks", "abc"], "ticks", [1])).toEqual({
      error: '--ticks takes finite numbers, not "abc".',
    });
    expect(numbersOf(["--seeds", "1,x"], "seeds", [1])).toHaveProperty("error");
    expect(numbersOf(["--seeds", "Infinity"], "seeds", [1])).toHaveProperty("error");
  });

  it("returns an error for an empty part, and for a value that must be positive and isn't", () => {
    for (const value of ["", "1,", ",1", " "]) {
      expect(numbersOf(["--seeds", value], "seeds", [1]), value).toHaveProperty("error");
    }
    for (const value of ["0", "-5"]) {
      expect(numbersOf(["--ticks", value], "ticks", [1], { positive: true })).toEqual({
        error: `--ticks takes positive numbers, not "${value}".`,
      });
    }
    expect(numbersOf(["--seeds", "0"], "seeds", [1])).toEqual([0]);
  });
});

describe("a harness report's label counts", () => {
  it("counts each label, the commonest first", () => {
    expect(countsOf(["hunter", "grazer", "grazer"])).toBe("grazer 2, hunter 1");
    expect(countsOf([])).toBe("");
  });
});
