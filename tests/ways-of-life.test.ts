import { describe, expect, it } from "vitest";
import { landscapeConditions, physiqueOf, PLAIN_HERBIVORE_SEED } from "../src/core";
import type { Niche } from "../src/story";
import {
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

  it("a short run ends with the lineage counted and its labels read", () => {
    const result = runViability(classic, 1, "solo hunter", 600);

    expect(result.lineagePopulation).toBeGreaterThan(0);
    expect(result.lineageLabels.length).toBeGreaterThan(0);
    expect(result.fewestBoids).toBeGreaterThan(0);
  });
});
