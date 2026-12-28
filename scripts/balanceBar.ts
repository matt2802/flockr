// The Balance Bar every Landscape must pass in the balance harness before it ships (ADR 0007),
// apart from the harness's running and printing so that it can be tested. It asks that several
// Species survive, not that fixed roles do: which Species survive, and the speed Rating, Mass and Diet
// they end with, may differ from seed to seed, and the harness reports them without judging them.
// Beside it sit the redesign's success criteria, which it judges but doesn't require.

import { CARNIVORE_DIET_THRESHOLD } from "../src/core";
import { nicheOf, type Niche, type RecentFoodWeb } from "./niches";
import type { Runaway } from "./runaways";

/** What the Balance Bar asks, and of how many runs: every number in it, in one place. */
export const BALANCE_BAR = {
  /** The Random Seeds a Landscape is run with. */
  randomSeeds: [1, 2, 3, 4, 5],
  /** How long each run lasts: ten minutes at normal speed, 60 ticks a second. */
  ticks: 36_000,
  /** How many Species must be alive at the end of a seed for it to count: Species, not Families (stage gate, spec Constraints). */
  speciesNeeded: 2,
  /** How many of the Random Seeds must keep that many Species alive. */
  seedsWithSpecies: 4,
  /** The Food regrowth dial's rates, as multiples of the default rate: each must hold more Boids. */
  dial: [0.5, 1, 2],
} as const;

/** What the success criteria ask: reported in stages 1–3, the gate from stage 4 (spec, Success). */
export const SUCCESS_CRITERIA = {
  /** Carnivores (by their own Diet) alive at the end, in this many seeds. */
  seedsWithCarnivores: 4,
  /** Living Species in different Niches, in this many seeds. */
  nichesNeeded: 3,
  seedsWithNiches: 4,
  /** No one set of Niches may end more than this many seeds. */
  mostSeedsSharingNiches: 3,
  /** A Species' average Power is in balance within this band... */
  powerBand: { min: 90, max: 110 },
  /** ...and this share of a seed's living Species must be in balance. */
  powerShare: 0.75,
} as const;

const { randomSeeds, speciesNeeded, seedsWithSpecies, dial } = BALANCE_BAR;
/** The share of seeds that must keep enough Species alive, however many were run. */
const SEEDS_WITH_SPECIES_SHARE = seedsWithSpecies / randomSeeds.length;
const {
  seedsWithCarnivores,
  nichesNeeded,
  seedsWithNiches,
  mostSeedsSharingNiches,
  powerBand,
  powerShare,
} = SUCCESS_CRITERIA;

/** What the bar reports of a Species at the end of a run: averages over its living Boids. */
export interface EndingAverages {
  /** Its average speed Rating, from 0 to 20. */
  readonly speedRating: number;
  readonly mass: number;
  readonly diet: number;
  readonly thicketAttitude: number;
  /** Average others of its own Species within herding distance of each Boid, over the closing stretch. */
  readonly closeness: number;
  /** Its average Power. */
  readonly power: number;
}

/** A Species as a run left it: every Species the World has had, Extinct ones included. */
export interface SpeciesEnding {
  readonly id: number;
  readonly name: string;
  /** The Species it split from, or null for a Species created with the World. */
  readonly parentSpeciesId: number | null;
  readonly population: number;
  /** Its averages, or null when it has no Boids. */
  readonly averages: EndingAverages | null;
  /** What it ate over the closing stretch of the run, or null when it has no Boids. */
  readonly recentFoodWeb: RecentFoodWeb | null;
}

/** What the bar reads of one harness run. Plain data: it crosses from a child process as JSON. */
export interface BarRun {
  readonly seed: number;
  /** Its Food regrowth rate. */
  readonly rate: number;
  /** How many Boids the World held at each checkpoint, the start included. */
  readonly boidCounts: readonly number[];
  /** Every Species the World has had, at the end of the run. */
  readonly species: readonly SpeciesEnding[];
}

export type Verdict = "pass" | "fail" | "not checked";

/** The verdict on one condition of the bar, with what it asks and a line saying what it found. */
export interface Condition {
  readonly label: string;
  readonly verdict: Verdict;
  readonly finding: string;
}

export interface BarJudgement {
  /** Enough Species alive at the end, in enough of the seeds. */
  readonly species: Condition;
  /** No seed falls to 0 Boids. */
  readonly collapse: Condition;
  /** The mean Boids at the end rise with the Food regrowth rate, across the dial's rates. */
  readonly dial: Condition;
  /** Pass when every condition passes, fail when any fails, and otherwise not checked. */
  readonly overall: Verdict;
}

/** A condition judged at the default Food regrowth rate, when there are no runs at it. */
function notCheckedAtDefault(label: string): Condition {
  return { label, verdict: "not checked", finding: "no runs at the default Food regrowth rate" };
}

/**
 * Judges harness runs against the Balance Bar. Its Species and no-collapse conditions are
 * judged at the default Environment, so on the runs at `defaultRate`, the default Food regrowth
 * rate; a condition with no runs to judge is not checked.
 */
export function judgeBalanceBar(runs: readonly BarRun[], defaultRate: number): BarJudgement {
  const atDefault = runs.filter((run) => run.rate === defaultRate);
  const speciesLabel =
    `${speciesNeeded} Species alive in ${seedsWithSpecies} of ${randomSeeds.length} ` +
    `seeds, at ${defaultRate}×`;
  const collapseLabel = `no collapse to 0 Boids in any seed, at ${defaultRate}×`;
  const conditions = {
    species:
      atDefault.length === 0
        ? notCheckedAtDefault(speciesLabel)
        : judgeSpecies(speciesLabel, atDefault),
    collapse:
      atDefault.length === 0
        ? notCheckedAtDefault(collapseLabel)
        : judgeCollapse(collapseLabel, atDefault),
    dial: judgeDial(runs, defaultRate),
  };
  const verdicts = Object.values(conditions).map((condition) => condition.verdict);
  const overall = verdicts.includes("fail")
    ? "fail"
    : verdicts.includes("not checked")
      ? "not checked"
      : "pass";
  return { ...conditions, overall };
}

function judgeDial(runs: readonly BarRun[], defaultRate: number): Condition {
  const label = `Food regrowth dial, Boids at ${dial.map((multiple) => `${multiple}×`).join(" < ")}`;
  const rates = dial.map((multiple) => multiple * defaultRate);
  const means = rates.map((rate) => meanBoidsAtEnd(runs.filter((run) => run.rate === rate)));
  if (means.some((mean) => Number.isNaN(mean))) {
    return {
      label,
      verdict: "not checked",
      finding: `needs runs at Food regrowth ${rates.join(", ")}`,
    };
  }
  const rising = means.every((mean, k) => k === 0 || mean > (means[k - 1] ?? Infinity));
  return {
    label,
    verdict: rising ? "pass" : "fail",
    finding: `mean Boids at the end ${dial.map((multiple, k) => `${Math.round(means[k] ?? 0)} at ${multiple}×`).join(", ")}`,
  };
}

/** The mean over `runs` of the Boids at the end, or NaN with no runs. */
function meanBoidsAtEnd(runs: readonly BarRun[]): number {
  return runs.reduce((total, run) => total + (run.boidCounts.at(-1) ?? 0), 0) / runs.length;
}

function judgeCollapse(label: string, runs: readonly BarRun[]): Condition {
  const collapsed = runs.filter((run) => run.boidCounts.some((count) => count === 0));
  return {
    label,
    verdict: collapsed.length === 0 ? "pass" : "fail",
    finding:
      collapsed.length === 0
        ? "every seed kept Boids"
        : `seed ${collapsed.map((run) => run.seed).join(", ")} fell to 0 Boids`,
  };
}

function judgeSpecies(label: string, runs: readonly BarRun[]): Condition {
  const needed = Math.ceil(runs.length * SEEDS_WITH_SPECIES_SHARE);
  const kept = runs.filter(
    (run) => run.species.filter((entry) => entry.population > 0).length >= speciesNeeded,
  ).length;
  return {
    label,
    verdict: kept >= needed ? "pass" : "fail",
    finding: `in ${kept} of ${runs.length} seeds`,
  };
}

/** How the World is doing against the redesign's success criteria (spec, Success). */
export interface SuccessReport {
  readonly carnivores: Condition;
  readonly niches: Condition;
  readonly differentEndings: Condition;
  /** Pass when, in every seed, enough living Species have an average Power within the band. */
  readonly power: Condition;
  /** Pass when no run at the default rate flags size or the speed Rating as a Runaway Trait. */
  readonly runaways: Condition;
}

/**
 * Judges harness runs against the success criteria, on the runs at `defaultRate`. `runaways` are
 * those the harness found in those runs. Reported beside the Balance Bar, never part of its verdict.
 */
export function judgeSuccessCriteria(
  runs: readonly BarRun[],
  defaultRate: number,
  runaways: readonly Runaway[],
): SuccessReport {
  const atDefault = runs.filter((run) => run.rate === defaultRate);
  const seedsLabel = (needed: number): string =>
    `in ${needed} of ${randomSeeds.length} seeds, at ${defaultRate}×`;
  const share = (seedsNeeded: number): number =>
    Math.ceil((atDefault.length * seedsNeeded) / randomSeeds.length);
  const judge = (
    label: string,
    seedsNeeded: number,
    holds: (run: BarRun) => boolean,
  ): Condition => {
    if (atDefault.length === 0) return notCheckedAtDefault(label);
    const kept = atDefault.filter(holds).length;
    return {
      label,
      verdict: kept >= share(seedsNeeded) ? "pass" : "fail",
      finding: `in ${kept} of ${atDefault.length} seeds`,
    };
  };

  const carnivores = judge(
    `carnivores alive ${seedsLabel(seedsWithCarnivores)}`,
    seedsWithCarnivores,
    (run) =>
      run.species.some(
        (entry) => entry.population > 0 && (entry.averages?.diet ?? 0) > CARNIVORE_DIET_THRESHOLD,
      ),
  );
  const niches = judge(
    `${nichesNeeded} Species in different Niches ${seedsLabel(seedsWithNiches)}`,
    seedsWithNiches,
    (run) => distinctLabels(nichesAtEnd(run.species)).length >= nichesNeeded,
  );

  const differentEndingsLabel = `no one set of Niches ending more than ${mostSeedsSharingNiches} of ${randomSeeds.length} seeds, at ${defaultRate}×`;
  let differentEndings: Condition;
  if (atDefault.length === 0) {
    differentEndings = notCheckedAtDefault(differentEndingsLabel);
  } else {
    const endings = new Map<string, number>();
    for (const run of atDefault) {
      const key = distinctLabels(nichesAtEnd(run.species)).join(" + ");
      endings.set(key, (endings.get(key) ?? 0) + 1);
    }
    const allowed = Math.floor((atDefault.length * mostSeedsSharingNiches) / randomSeeds.length);
    const [commonest, count] = [...endings].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
    const finding = `the commonest set, ${commonest || "no Niches"}, ended ${count} of ${atDefault.length} seeds`;
    // Too few seeds allow no seed a set of its own, so any ending would fail: nothing to judge.
    differentEndings = {
      label: differentEndingsLabel,
      verdict: allowed === 0 ? "not checked" : count <= allowed ? "pass" : "fail",
      finding: allowed === 0 ? `too few seeds to judge: ${finding}` : finding,
    };
  }

  const powerLabel = `Power is kept in balance, ${powerBand.min}–${powerBand.max} in ${powerShare * 100}% of Species, at ${defaultRate}×`;
  const powerSeeds = atDefault.flatMap((run) => {
    const living = run.species.filter((entry) => entry.population > 0 && entry.averages !== null);
    return living.length === 0 ? [] : [{ seed: run.seed, living }];
  });
  const outsideBand = (entry: SpeciesEnding): boolean =>
    (entry.averages?.power ?? 0) < powerBand.min || (entry.averages?.power ?? 0) > powerBand.max;
  const outside = powerSeeds.map(({ seed, living }) => ({
    seed,
    living: living.length,
    names: living.filter(outsideBand).map((entry) => entry.name),
  }));
  const power: Condition =
    powerSeeds.length === 0
      ? {
          label: powerLabel,
          verdict: "not checked",
          finding:
            atDefault.length === 0
              ? "no runs at the default Food regrowth rate"
              : "no Species alive at the end",
        }
      : {
          label: powerLabel,
          verdict: outside.every(
            ({ living, names }) => living - names.length >= powerShare * living,
          )
            ? "pass"
            : "fail",
          finding: outside.some(({ names }) => names.length > 0)
            ? outside
                .filter(({ names }) => names.length > 0)
                .map(({ seed, names }) => `seed ${seed} ${names.join(", ")}`)
                .join("; ") + " outside the band"
            : "every Species within the band",
        };
  const flagged = runaways.filter(({ trait }) => trait === "size" || trait === "speedRating");
  const runawayLabel = `no Runaway size or speed Trait, at ${defaultRate}×`;
  const runawayCondition: Condition =
    atDefault.length === 0
      ? notCheckedAtDefault(runawayLabel)
      : {
          label: runawayLabel,
          verdict: flagged.length === 0 ? "pass" : "fail",
          finding:
            flagged.length === 0
              ? "none flagged"
              : flagged
                  .map(({ seed, species, trait }) => `seed ${seed} ${species} ${trait}`)
                  .join(", "),
        };
  return { carnivores, niches, differentEndings, power, runaways: runawayCondition };
}

/** The distinct Niche labels, sorted. */
function distinctLabels(niches: readonly { readonly niche: Niche }[]): string[] {
  return [...new Set(niches.map(({ niche }) => niche.label))].sort();
}

/** The Niches of a run's living Species, in Species order, with each Species' name; Species with no Niche left out. */
export function nichesAtEnd(
  species: readonly SpeciesEnding[],
): { readonly name: string; readonly niche: Niche }[] {
  return species.flatMap((entry) => {
    if (entry.population <= 0 || entry.averages === null || entry.recentFoodWeb === null) return [];
    const niche = nicheOf(entry.recentFoodWeb, entry.averages);
    return niche === null ? [] : [{ name: entry.name, niche }];
  });
}

/**
 * The root Species' names of the Species Families with a Species alive, in the order the roots were
 * created: a Family lives on through its founded Species after its root Species is Extinct.
 */
export function familiesAlive(species: readonly SpeciesEnding[]): string[] {
  return familyEndings(species).map((ending) => ending.family);
}

/** A Species Family alive at the end of a run, and the averages its living Species ended with. */
export interface FamilyEnding {
  /** Its root Species' name. */
  readonly family: string;
  /** Its Species with Boids, in the order created or founded. */
  readonly species: readonly { readonly name: string; readonly averages: EndingAverages }[];
}

/**
 * Each Species Family alive at the end of a run, in the order its root Species was created, with
 * the averages of each of its living Species: how a seed ended, which the bar reports but doesn't judge.
 */
export function familyEndings(species: readonly SpeciesEnding[]): FamilyEnding[] {
  const root = rootOf(species);
  const living = species.filter((entry) => entry.population > 0);
  return species
    .filter((entry) => entry.parentSpeciesId === null)
    .map((family) => ({
      family: family.name,
      species: living.flatMap((entry) =>
        root(entry) === family && entry.averages !== null
          ? [{ name: entry.name, averages: entry.averages }]
          : [],
      ),
    }))
    .filter((ending) => ending.species.length > 0);
}

/** Finds the root Species of a Species' Family by following what each Species split from. */
function rootOf(species: readonly SpeciesEnding[]): (entry: SpeciesEnding) => SpeciesEnding {
  const byId = new Map(species.map((entry) => [entry.id, entry]));
  return (entry) => {
    let root = entry;
    // A Species is always founded after the one it split from, so this never loops.
    while (root.parentSpeciesId !== null) {
      const parent = byId.get(root.parentSpeciesId);
      if (parent === undefined) break;
      root = parent;
    }
    return root;
  };
}
