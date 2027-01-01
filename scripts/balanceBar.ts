// The Balance Bar every Landscape must pass in the balance harness before it ships (ADR 0007),
// apart from the harness's running and printing so that it can be tested. From stage 4 it is the
// redesign's success criteria (option C): carnivores survive and Species live in different Niches,
// not fixed roles: which Species survive, and the sprint Rating, Mass and Diet they end with, may
// differ from seed to seed, and the harness reports them without judging them. Beside it sit the
// rest of the success criteria, Power and Runaway Traits among them, reported but not required.

import { CARNIVORE_DIET_THRESHOLD, type SpeciesSnapshot, type Tallies } from "../src/core";
import {
  BAR_NAMES,
  NICHE_ROLES,
  type BarName,
  type Bars,
  type FoodSource,
  type Niche,
} from "../src/story";
import type { Runaway } from "./runaways";

/** What the Balance Bar asks, and of how many runs: every number in it, in one place. */
export const BALANCE_BAR = {
  /** The Random Seeds a Landscape is run with. */
  randomSeeds: [1, 2, 3, 4, 5],
  /** How long each run lasts: ten minutes at normal speed, 60 ticks a second. */
  ticks: 36_000,
  /** The Food regrowth dial's rates, as multiples of the default rate: each must hold more Boids. */
  dial: [0.5, 1, 2],
  /** The most Boids a seed may average at the end, at every rate of the dial: the hot path's budget (coding standards). */
  mostMeanBoids: 2000,
  /** Carnivores (by their own Diet) alive at the end, in this many seeds (stage 4 gate, option C). */
  seedsWithCarnivores: 4,
  /** Living Species in different Niches, in this many seeds. */
  nichesNeeded: 3,
  seedsWithNiches: 4,
  /** No one set of Niches may end more than this many seeds. */
  mostSeedsSharingNiches: 3,
} as const;

/** What the rest of the success criteria ask: reported, not required (spec, Success). */
export const SUCCESS_CRITERIA = {
  /** A Species' average Power is in balance within this band... */
  powerBand: { min: 90, max: 110 },
  /** ...and this share of a seed's living Species must be in balance. */
  powerShare: 0.75,
  sizeEndings: {
    /** A herbivore Species counts once it holds at least this many Boids at the end... */
    establishedBoids: 10,
    /** ...and at least this share of the seed's herbivores, whichever is larger. */
    establishedShare: 0.05,
    /** Two established herbivore Species whose average Masses differ by at least this much make a split. */
    splitRatio: 2.5,
    /** A seed ends medium when its established herbivores are all within this ratio of each other... */
    mediumRatio: 1.5,
    /** ...and all within these Masses (the Niche rules' small and large lines). */
    mediumMass: { min: 0.5, max: 2 },
  },
  /** The deepest fall is read from this tick on, so every World's settling from its starting line-up is left out, the same for every stage measured. */
  deepestFall: { fromTick: 6_000 },
  foundings: {
    /** A founded Species is judged this many ticks after founding: two minutes at normal speed. */
    laterTicks: 7_200,
    /** The aim, reported: at least this share of judged foundings still alive then (spec, Success). */
    aliveShare: 0.5,
  },
  /** Two living Species of one run that share a label are too different for it when a bar is at least this many points apart. */
  sharedLabels: { barsApart: 5 },
} as const;

/** Ticks in a minute at normal speed, 60 ticks a second. */
const TICKS_PER_MINUTE = 3_600;

const {
  randomSeeds,
  dial,
  mostMeanBoids,
  seedsWithCarnivores,
  nichesNeeded,
  seedsWithNiches,
  mostSeedsSharingNiches,
} = BALANCE_BAR;
const { powerBand, powerShare, sizeEndings, foundings: foundingCriteria } = SUCCESS_CRITERIA;

/** What the bar reports of a Species at the end of a run: averages over its living Boids. */
export interface EndingAverages {
  /** Its average sprint Rating, from 0 to 20. */
  readonly sprintRating: number;
  readonly mass: number;
  readonly diet: number;
  readonly thicketAttitude: number;
  /** Its average Power. */
  readonly power: number;
  /** Its average Cruise speed, as a share of its Sprint speed. */
  readonly cruiseSpeed: number;
  /** Its average Stamina Rating, from 0 to 20. */
  readonly staminaRating: number;
}

/** A Species founded by Speciation during a run, and how many Boids it had a while later. */
export interface FoundingRecord {
  readonly foundedTick: number;
  readonly foundingPopulation: number;
  /** Its population SUCCESS_CRITERIA.foundings.laterTicks after founding; null when the run ended first. */
  readonly populationLater: number | null;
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
  /** Its Niche at the end, by the rules the UI reads by; null when it has no Boids, or only a guess for a label. */
  readonly niche: Niche | null;
  /** The bars of its average Traits, or null when it has no Boids. */
  readonly bars: Bars | null;
  /** The shares of the Energy it gained lately from each food source; null when it has no Boids or has kept nothing. */
  readonly foodShares: Readonly<Record<FoodSource, number>> | null;
}

/** What the bar reads of one harness run. Plain data: it crosses from a child process as JSON. */
export interface BarRun {
  readonly seed: number;
  /** Its Food regrowth rate. */
  readonly rate: number;
  /** How many Boids the World held at each checkpoint, the start included. */
  readonly boidCounts: readonly number[];
  /** The tick of each `boidCounts` entry. */
  readonly checkpointTicks: readonly number[];
  /** Every Species the World has had, at the end of the run. */
  readonly species: readonly SpeciesEnding[];
  /** Each Species founded by Speciation during the run, in the order founded. */
  readonly foundings: readonly FoundingRecord[];
  /** Deaths over the run, by cause. */
  readonly deaths: Deaths;
  /** Kills over the run, as the Food Web counts them, and those of them made by a pack. */
  readonly kills: Kills;
}

interface Deaths {
  readonly wounds: number;
  readonly starvation: number;
  readonly swallowed: number;
}

interface Kills {
  readonly all: number;
  readonly pack: number;
}

export function deathsOf({ kills, starvations, swallows }: Tallies): Deaths {
  return { wounds: kills, starvation: starvations, swallowed: swallows };
}

/** Kills summed over every Species' Food Web row, each Swallow and each Boid drunk dry among them. */
export function killsOf({ foodWeb }: Tallies): Kills {
  const meat = foodWeb.flatMap((row) => row.meat);
  return {
    all: meat.reduce((total, eaten) => total + eaten.kills, 0),
    pack: meat.reduce((total, eaten) => total + eaten.packKills, 0),
  };
}

/**
 * A Species' population at the first sample at or after `foundedTick + laterTicks`, read from its
 * population history, whose last sample is at ⌊endTick / intervalTicks⌋ × intervalTicks; null if
 * there is none.
 */
export function populationAfter(
  history: readonly number[],
  foundedTick: number,
  intervalTicks: number,
  endTick: number,
  laterTicks: number,
): number | null {
  const lastSampleTick = Math.floor(endTick / intervalTicks) * intervalTicks;
  const sampleTick = Math.ceil((foundedTick + laterTicks) / intervalTicks) * intervalTicks;
  if (sampleTick > lastSampleTick) return null;
  const index = history.length - 1 - (lastSampleTick - sampleTick) / intervalTicks;
  return index < 0 ? null : (history[index] ?? null);
}

/**
 * The deepest fall in a run's Boid count: the largest (earlier − later) / earlier over every pair
 * of checkpoints at or after `fromTick`, the earlier first; 0 when the count never falls.
 * A checkpoint with 0 Boids is never the earlier one.
 */
export function deepestFallOf(
  boidCounts: readonly number[],
  checkpointTicks: readonly number[],
  fromTick: number,
): number {
  let deepest = 0;
  for (let earlier = 0; earlier < boidCounts.length; earlier++) {
    const before = boidCounts[earlier] ?? 0;
    if ((checkpointTicks[earlier] ?? 0) < fromTick || before <= 0) continue;
    for (let later = earlier + 1; later < boidCounts.length; later++) {
      deepest = Math.max(deepest, (before - (boidCounts[later] ?? 0)) / before);
    }
  }
  return deepest;
}

export type Verdict = "pass" | "fail" | "not checked" | "reported";

/** The verdict on one condition of the bar, with what it asks and a line saying what it found. */
export interface Condition {
  readonly label: string;
  readonly verdict: Verdict;
  readonly finding: string;
}

export interface BarJudgement {
  /** No seed falls to 0 Boids. */
  readonly collapse: Condition;
  /** The mean Boids at the end rise with the Food regrowth rate, across the dial's rates. */
  readonly dial: Condition;
  /** No rate of the dial averages as many Boids at the end as the hot path's budget. */
  readonly crowding: Condition;
  /** Carnivores alive at the end, in enough of the seeds. */
  readonly carnivores: Condition;
  /** Enough living Species in different Niches, in enough of the seeds. */
  readonly niches: Condition;
  /** No one set of Niches ending too many of the seeds. */
  readonly differentEndings: Condition;
  /** Pass when every condition passes, fail when any fails, and otherwise not checked. */
  readonly overall: Verdict;
}

/** A condition judged at the default Food regrowth rate, when there are no runs at it. */
function notCheckedAtDefault(label: string): Condition {
  return { label, verdict: "not checked", finding: "no runs at the default Food regrowth rate" };
}

/**
 * Judges harness runs against the Balance Bar. Its collapse, carnivore, Niche and endings
 * conditions are judged at the default Environment, so on the runs at `defaultRate`, the default
 * Food regrowth rate; the dial and crowding across the rates. A condition with no runs to judge is
 * not checked.
 */
export function judgeBalanceBar(runs: readonly BarRun[], defaultRate: number): BarJudgement {
  const atDefault = runs.filter((run) => run.rate === defaultRate);
  const collapseLabel = `no collapse to 0 Boids in any seed, at ${defaultRate}×`;
  const seedsLabel = (needed: number): string =>
    `in ${needed} of ${randomSeeds.length} seeds, at ${defaultRate}×`;
  const conditions = {
    collapse:
      atDefault.length === 0
        ? notCheckedAtDefault(collapseLabel)
        : judgeCollapse(collapseLabel, atDefault),
    dial: judgeDial(runs, defaultRate),
    crowding: judgeCrowding(runs, defaultRate),
    carnivores: judgeSeeds(
      `carnivores alive ${seedsLabel(seedsWithCarnivores)}`,
      atDefault,
      seedsWithCarnivores,
      hasCarnivores,
    ),
    niches: judgeSeeds(
      `${nichesNeeded} Species in different Niches ${seedsLabel(seedsWithNiches)}`,
      atDefault,
      seedsWithNiches,
      hasNiches,
    ),
    differentEndings: judgeDifferentEndings(atDefault, defaultRate),
  };
  const verdicts = Object.values(conditions).map((condition) => condition.verdict);
  const overall = verdicts.includes("fail")
    ? "fail"
    : verdicts.includes("not checked")
      ? "not checked"
      : "pass";
  return { ...conditions, overall };
}

function judgeCrowding(runs: readonly BarRun[], defaultRate: number): Condition {
  const label = `mean Boids at the end under ${mostMeanBoids}, at every rate`;
  const rates = [...new Set(runs.map((run) => run.rate))].sort((a, b) => a - b);
  const crowded = rates
    .map((rate) => ({ rate, mean: meanBoidsAtEnd(runs.filter((run) => run.rate === rate)) }))
    .filter(({ mean }) => mean >= mostMeanBoids);
  if (rates.length === 0) return { label, verdict: "not checked", finding: "no runs" };
  return {
    label,
    verdict: crowded.length === 0 ? "pass" : "fail",
    finding:
      crowded.length === 0
        ? "no rate crowded"
        : crowded
            .map(({ rate, mean }) => `${rate / defaultRate}× averaged ${Math.round(mean)}`)
            .join(", "),
  };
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

/** Whether a run ended with a carnivore (by its Species' average Diet) alive. */
function hasCarnivores(run: BarRun): boolean {
  return run.species.some(
    (entry) => entry.population > 0 && (entry.averages?.diet ?? 0) > CARNIVORE_DIET_THRESHOLD,
  );
}

/** Whether a run ended with enough living Species in different Niches. */
function hasNiches(run: BarRun): boolean {
  return distinctLabels(nichesAtEnd(run.species)).length >= nichesNeeded;
}

/**
 * A condition each seed holds or not, judged on `runs`, the runs at the default rate: it passes
 * when `seedsNeeded` of every BALANCE_BAR.randomSeeds hold it, scaled to how many were run.
 */
function judgeSeeds(
  label: string,
  runs: readonly BarRun[],
  seedsNeeded: number,
  holds: (run: BarRun) => boolean,
): Condition {
  if (runs.length === 0) return notCheckedAtDefault(label);
  const needed = Math.ceil((runs.length * seedsNeeded) / randomSeeds.length);
  const kept = runs.filter(holds).length;
  return {
    label,
    verdict: kept >= needed ? "pass" : "fail",
    finding: `in ${kept} of ${runs.length} seeds`,
  };
}

/** No one set of Niches ending more than its share of the runs at the default rate. */
function judgeDifferentEndings(atDefault: readonly BarRun[], defaultRate: number): Condition {
  const label = `no one set of Niches ending more than ${mostSeedsSharingNiches} of ${randomSeeds.length} seeds, at ${defaultRate}×`;
  if (atDefault.length === 0) return notCheckedAtDefault(label);
  const endings = new Map<string, number>();
  for (const run of atDefault) {
    const key = distinctLabels(nichesAtEnd(run.species)).join(" + ");
    endings.set(key, (endings.get(key) ?? 0) + 1);
  }
  const allowed = Math.floor((atDefault.length * mostSeedsSharingNiches) / randomSeeds.length);
  const [commonest, count] = [...endings].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  const finding = `the commonest set, ${commonest || "no Niches"}, ended ${count} of ${atDefault.length} seeds`;
  // Too few seeds allow no seed a set of its own, so any ending would fail: nothing to judge.
  return {
    label,
    verdict: allowed === 0 ? "not checked" : count <= allowed ? "pass" : "fail",
    finding: allowed === 0 ? `too few seeds to judge: ${finding}` : finding,
  };
}

/** How the World is doing against the rest of the redesign's success criteria (spec, Success): reported, never required. */
export interface SuccessReport {
  /** Reported only: the seeds in which enough living Species have an average Power within the band, and the Species outside it. */
  readonly power: Condition;
  /** Reported only: the size and sprint Rating Runaway Traits flagged in the runs at the default rate. */
  readonly runaways: Condition;
  /** Reported only: the gate's carnivore and Niche conditions at the rates other than the default. */
  readonly otherRates: Condition;
  /** Reported only: the swallower and drinker Species, by their Niche roles. */
  readonly feeding: Condition;
  /** Reported only: how many living Species ended in each role, at every rate that was run. */
  readonly roles: Condition;
  /** Reported only: the pairs of living Species in one run that share a label though a bar sets them well apart. */
  readonly sharedLabels: Condition;
  /** Reported only: which seeds ended with a small and a big herbivore Species, and which with a medium one. */
  readonly sizeEndings: Condition;
  /** Reported only: how many seeds split by size, by the size endings' rule. */
  readonly sizeSplits: Condition;
  /** Reported only: Speciations a run, the founding groups, and the share of judged foundings alive later. */
  readonly foundings: Condition;
  /** Reported only: the ambush and endurance Species, by their Niche labels. */
  readonly movement: Condition;
  /** Reported only: the deepest fall in each World's Boid count, judged over every rate. */
  readonly deepestFall: Condition;
  /** Reported only: how much of their Energy carnivore Species get from their largest food source. */
  readonly specialism: Condition;
  /** Reported only: starvation's share of Deaths. */
  readonly starvation: Condition;
  /** Reported only: pack kills as a share of kills. */
  readonly packKills: Condition;
}

/**
 * Reports harness runs against the rest of the success criteria, mostly on the runs at
 * `defaultRate`. `runaways` are those the harness found in those runs. Reported beside the Balance
 * Bar, never part of its verdict.
 */
export function judgeSuccessCriteria(
  runs: readonly BarRun[],
  defaultRate: number,
  runaways: readonly Runaway[],
): SuccessReport {
  const atDefault = runs.filter((run) => run.rate === defaultRate);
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
  const inBalance = outside.filter(
    ({ living, names }) => living - names.length >= powerShare * living,
  ).length;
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
          verdict: "reported",
          finding:
            `in balance in ${inBalance} of ${powerSeeds.length} seeds; ` +
            (outside.some(({ names }) => names.length > 0)
              ? outside
                  .filter(({ names }) => names.length > 0)
                  .map(({ seed, names }) => `seed ${seed} ${names.join(", ")}`)
                  .join("; ") + " outside the band"
              : "every Species within the band"),
        };
  const flagged = runaways.filter(({ trait }) => trait === "size" || trait === "sprintRating");
  const runawayLabel = `no Runaway size or sprint speed Trait, at ${defaultRate}×`;
  const runawayCondition: Condition =
    atDefault.length === 0
      ? notCheckedAtDefault(runawayLabel)
      : {
          label: runawayLabel,
          verdict: "reported",
          finding:
            flagged.length === 0
              ? "none flagged"
              : flagged
                  .map(({ seed, species, trait }) => `seed ${seed} ${species} ${trait}`)
                  .join(", "),
        };
  const endings = sizeEndingsOf(runs, defaultRate);
  const seedsEnding = (kind: SizeEnding["ending"]): number[] =>
    endings.filter(({ ending }) => ending === kind).map(({ seed }) => seed);
  const splitSeeds = seedsEnding("split");
  const mediumSeeds = seedsEnding("medium");
  const medianMass = median(endings.flatMap(({ herbivoreMasses }) => herbivoreMasses));
  const sizeEndingsCondition: Condition = {
    label: `size endings, at ${defaultRate}×`,
    verdict: "reported",
    finding:
      `${splitSeeds.length === 0 ? "no splits" : `splits in seeds ${splitSeeds.join(", ")}`}; ` +
      `${mediumSeeds.length === 0 ? "no medium endings" : `medium in ${mediumSeeds.join(", ")}`}; ` +
      `median herbivore Mass ${medianMass === null ? "none" : medianMass.toFixed(2)}`,
  };
  const sizeSplitsLabel = `seeds split by size, at ${defaultRate}×`;
  const sizeSplits: Condition =
    atDefault.length === 0
      ? notCheckedAtDefault(sizeSplitsLabel)
      : {
          label: sizeSplitsLabel,
          verdict: "reported",
          finding: `${splitSeeds.length} of ${endings.length} seeds`,
        };
  return {
    power,
    runaways: runawayCondition,
    otherRates: judgeOtherRates(runs, defaultRate),
    feeding: judgeFeeding(atDefault, defaultRate),
    roles: judgeRoles(runs, defaultRate),
    sharedLabels: judgeSharedLabels(atDefault, defaultRate),
    sizeEndings: sizeEndingsCondition,
    sizeSplits,
    foundings: judgeFoundings(atDefault, defaultRate),
    movement: judgeMovement(atDefault, defaultRate),
    deepestFall: judgeDeepestFall(runs, defaultRate),
    specialism: judgeSpecialism(atDefault, defaultRate),
    starvation: judgeShare(
      `starvation's share of Deaths, at ${defaultRate}×`,
      atDefault,
      "Deaths",
      ({ deaths }) => [deaths.starvation, deaths.wounds + deaths.starvation + deaths.swallowed],
    ),
    packKills: judgeShare(
      `pack kills' share of kills, at ${defaultRate}×`,
      atDefault,
      "kills",
      ({ kills }) => [kills.pack, kills.all],
    ),
  };
}

/** The mean, over the living carnivore Species of the runs at the default rate, of each one's largest food share. */
function judgeSpecialism(atDefault: readonly BarRun[], defaultRate: number): Condition {
  const label = `mean largest food share of living carnivore Species, at ${defaultRate}×`;
  if (atDefault.length === 0) return notCheckedAtDefault(label);
  const largest = atDefault
    .flatMap((run) => run.species)
    .flatMap(({ population, averages, foodShares }) =>
      population > 0 && (averages?.diet ?? 0) > CARNIVORE_DIET_THRESHOLD && foodShares !== null
        ? [Math.max(...Object.values(foodShares))]
        : [],
    );
  if (largest.length === 0) {
    return { label, verdict: "not checked", finding: "no living carnivore Species has eaten" };
  }
  const mean = largest.reduce((total, share) => total + share, 0) / largest.length;
  return {
    label,
    verdict: "reported",
    finding: `${Math.round(100 * mean)}% over ${largest.length} carnivore Species`,
  };
}

/** One part of a whole as a share, both summed over the runs at the default rate. */
function judgeShare(
  label: string,
  atDefault: readonly BarRun[],
  wholeName: string,
  countsOf: (run: BarRun) => readonly [part: number, whole: number],
): Condition {
  if (atDefault.length === 0) return notCheckedAtDefault(label);
  let part = 0;
  let whole = 0;
  for (const run of atDefault) {
    const [runPart, runWhole] = countsOf(run);
    part += runPart;
    whole += runWhole;
  }
  if (whole === 0) return { label, verdict: "not checked", finding: `no ${wholeName}` };
  return {
    label,
    verdict: "reported",
    finding: `${Math.round((100 * part) / whole)}% of ${whole} ${wholeName}`,
  };
}

/** The gate's carnivore and Niche conditions at each rate but the default, the rates in order. */
function judgeOtherRates(runs: readonly BarRun[], defaultRate: number): Condition {
  const label = `carnivores and ${nichesNeeded} Species in different Niches, at the other rates`;
  const rates = [...new Set(runs.map((run) => run.rate))]
    .filter((rate) => rate !== defaultRate)
    .sort((a, b) => a - b);
  if (rates.length === 0) {
    return { label, verdict: "not checked", finding: "no runs at other Food regrowth rates" };
  }
  const finding = rates
    .map((rate) => {
      const atRate = runs.filter((run) => run.rate === rate);
      const carnivores = atRate.filter(hasCarnivores).length;
      const niches = atRate.filter(hasNiches).length;
      return (
        `at ${rate / defaultRate}×, carnivores alive in ${carnivores} of ${atRate.length} seeds ` +
        `and ${nichesNeeded} Niches in ${niches} of ${atRate.length}`
      );
    })
    .join("; ");
  return { label, verdict: "reported", finding };
}

/** The swallower and drinker Species living at the end of the runs at the default rate. */
function judgeFeeding(atDefault: readonly BarRun[], defaultRate: number): Condition {
  const label = `swallower and drinker Species, at ${defaultRate}×`;
  if (atDefault.length === 0) return notCheckedAtDefault(label);
  const seeds = atDefault.flatMap((run) => {
    const feeding = nichesAtEnd(run.species).filter(
      ({ niche }) => niche.role === "swallower" || niche.role === "drinker",
    );
    return feeding.length === 0 ? [] : [{ seed: run.seed, feeding }];
  });
  const all = seeds.flatMap(({ feeding }) => feeding);
  const count = (role: Niche["role"]): number =>
    all.filter(({ niche }) => niche.role === role).length;
  const counts =
    `${count("swallower")} swallower and ${count("drinker")} drinker Species, ` +
    `${all.length} in all, in ${seeds.length} of ${atDefault.length} seeds`;
  const named = seeds
    .map(
      ({ seed, feeding }) =>
        `seed ${seed} ${feeding.map(({ name, niche }) => `${name} (${niche.label})`).join(", ")}`,
    )
    .join("; ");
  return { label, verdict: "reported", finding: named ? `${counts}: ${named}` : counts };
}

/** How many living Species ended in each role at each rate, the rates in order and named when there are several. */
function judgeRoles(runs: readonly BarRun[], defaultRate: number): Condition {
  const rates = [...new Set(runs.map((run) => run.rate))].sort((a, b) => a - b);
  const multiples = rates.map((rate) => `${rate / defaultRate}×`);
  if (rates.length === 0) {
    return { label: "living Species in each role", verdict: "not checked", finding: "no runs" };
  }
  const counts = rates.map((rate) => {
    const niches = runs
      .filter((run) => run.rate === rate)
      .flatMap((run) => nichesAtEnd(run.species));
    return NICHE_ROLES.map(
      (role) => `${niches.filter(({ niche }) => niche.role === role).length} ${role}`,
    ).join(", ");
  });
  return {
    label: `living Species in each role, at ${multiples.join(", ")}`,
    verdict: "reported",
    finding:
      counts.length === 1
        ? counts.join()
        : counts.map((count, k) => `at ${multiples[k]}, ${count}`).join("; "),
  };
}

/** Two living Species of one run with the same label, and the bar they are furthest apart on. */
interface SharedLabel {
  readonly seed: number;
  readonly names: readonly [string, string];
  readonly label: string;
  readonly bar: BarName;
  readonly values: readonly [number, number];
  readonly apart: number;
}

/** The pairs in the runs at the default rate that share a label though a bar is far apart, naming the most different. */
function judgeSharedLabels(atDefault: readonly BarRun[], defaultRate: number): Condition {
  const { barsApart } = SUCCESS_CRITERIA.sharedLabels;
  const label = `pairs of living Species sharing a label though a bar is ${barsApart} points apart, at ${defaultRate}×`;
  if (atDefault.length === 0) return notCheckedAtDefault(label);
  const pairs = atDefault.flatMap(sharedLabelsIn).filter(({ apart }) => apart >= barsApart);
  const seeds = new Set(pairs.map(({ seed }) => seed)).size;
  const counts = `${pairs.length} ${pairs.length === 1 ? "pair" : "pairs"} in ${seeds} of ${atDefault.length} seeds`;
  const [most] = pairs.sort((a, b) => b.apart - a.apart);
  return {
    label,
    verdict: "reported",
    finding:
      most === undefined
        ? counts
        : `${counts}; the most different: seed ${most.seed} ${most.names.join(" and ")} ` +
          `(${most.label}), ${most.bar} ${most.values.map((value) => value.toFixed(1)).join(" and ")}`,
  };
}

/** Every pair of a run's living Species with the same label, however alike their bars. */
function sharedLabelsIn({ seed, species }: BarRun): SharedLabel[] {
  const niches = nichesAtEnd(species);
  return niches.flatMap((one, k) =>
    niches.slice(k + 1).flatMap((other) => {
      if (one.niche.label !== other.niche.label) return [];
      const { bars } = one;
      const { bars: otherBars } = other;
      if (bars === null || otherBars === null) return [];
      const apartOn = (bar: BarName): number => Math.abs(bars[bar] - otherBars[bar]);
      const bar = BAR_NAMES.reduce((best, name) => (apartOn(name) > apartOn(best) ? name : best));
      return [
        {
          seed,
          names: [one.name, other.name] as const,
          label: one.niche.label,
          bar,
          values: [bars[bar], otherBars[bar]] as const,
          apart: apartOn(bar),
        },
      ];
    }),
  );
}

/** The deepest fall's median and worst over each rate's runs, the rates in order. */
function judgeDeepestFall(runs: readonly BarRun[], defaultRate: number): Condition {
  const { fromTick } = SUCCESS_CRITERIA.deepestFall;
  const label = `deepest fall in a World's Boid count, from tick ${fromTick}`;
  const rates = [...new Set(runs.map((run) => run.rate))].sort((a, b) => a - b);
  if (rates.length === 0) return { label, verdict: "reported", finding: "no runs" };
  const percent = (fall: number): string => `${Math.round(100 * fall)}%`;
  const finding = rates
    .map((rate) => {
      const falls = runs
        .filter((run) => run.rate === rate)
        .map((run) => deepestFallOf(run.boidCounts, run.checkpointTicks, fromTick));
      return `median ${percent(median(falls) ?? 0)}, worst ${percent(Math.max(...falls))} at ${rate / defaultRate}×`;
    })
    .join("; ");
  return { label, verdict: "reported", finding };
}

/** The foundings finding over the runs at the default rate: only judged foundings count towards the share alive. */
function judgeFoundings(atDefault: readonly BarRun[], defaultRate: number): Condition {
  const { laterTicks, aliveShare } = foundingCriteria;
  const minutes = laterTicks / TICKS_PER_MINUTE;
  const label = `Species founded as groups, ${aliveShare * 100}% alive ${minutes} minutes later, at ${defaultRate}×`;
  if (atDefault.length === 0) return notCheckedAtDefault(label);
  const all = atDefault.flatMap((run) => run.foundings);
  const perRun = `${(all.length / atDefault.length).toFixed(1)} Speciations a run`;
  if (all.length === 0) return { label, verdict: "reported", finding: `${perRun}; no foundings` };
  const groups = all.map(({ foundingPopulation }) => foundingPopulation);
  const groupLine = `founding groups median ${median(groups)}, smallest ${Math.min(...groups)}`;
  const judged = all.flatMap(({ populationLater }) =>
    populationLater === null ? [] : [populationLater],
  );
  const alive = judged.filter((population) => population > 0).length;
  const aliveLine =
    judged.length === 0
      ? "none judged, every founding too late in the run"
      : `${alive} of ${judged.length} alive ${minutes} minutes later (${Math.round((100 * alive) / judged.length)}%)`;
  return { label, verdict: "reported", finding: `${perRun}; ${groupLine}; ${aliveLine}` };
}

/** The ambush and endurance Species living at the end of the runs at the default rate. */
function judgeMovement(atDefault: readonly BarRun[], defaultRate: number): Condition {
  const label = `ambush and endurance Species, at ${defaultRate}×`;
  if (atDefault.length === 0) return notCheckedAtDefault(label);
  const seeds = atDefault.flatMap((run) => {
    const moving = nichesAtEnd(run.species).filter(({ niche }) => niche.movement !== null);
    return moving.length === 0 ? [] : [{ seed: run.seed, moving }];
  });
  const all = seeds.flatMap(({ moving }) => moving);
  const count = (movement: Niche["movement"]): number =>
    all.filter(({ niche }) => niche.movement === movement).length;
  const counts =
    `${count("ambush")} ambush and ${count("endurance")} endurance Species, ` +
    `${all.length} in all, in ${seeds.length} of ${atDefault.length} seeds`;
  const named = seeds
    .map(
      ({ seed, moving }) =>
        `seed ${seed} ${moving.map(({ name, niche }) => `${name} (${niche.label})`).join(", ")}`,
    )
    .join("; ");
  return { label, verdict: "reported", finding: named ? `${counts}: ${named}` : counts };
}

/** The distinct Niche labels, sorted. */
function distinctLabels(niches: readonly { readonly niche: Niche }[]): string[] {
  return [...new Set(niches.map(({ niche }) => niche.label))].sort();
}

/** A run's living Species that have a Niche, in Species order. */
export function nichesAtEnd(
  species: readonly SpeciesEnding[],
): (SpeciesEnding & { readonly niche: Niche })[] {
  return species.flatMap((entry) =>
    entry.population > 0 && entry.niche !== null ? [{ ...entry, niche: entry.niche }] : [],
  );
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

/** Finds the root Species of a Species' Family. */
function rootOf(species: readonly SpeciesEnding[]): (entry: SpeciesEnding) => SpeciesEnding {
  const ancestry = ancestryOf(species);
  return (entry) => ancestry(entry).at(-1) ?? entry;
}

/** Finds a Species and those it descends from, by following what each split from: its root last. */
export function ancestryOf<Member extends Pick<SpeciesSnapshot, "id" | "parentSpeciesId">>(
  species: readonly Member[],
): (entry: Member) => Member[] {
  const byId = new Map(species.map((entry) => [entry.id, entry]));
  return (entry) => {
    const chain = [entry];
    // A Species is always founded after the one it split from, so this never loops.
    for (let id = entry.parentSpeciesId; id !== null;) {
      const parent = byId.get(id);
      if (parent === undefined) break;
      chain.push(parent);
      id = parent.parentSpeciesId;
    }
    return chain;
  };
}

/** How one seed ended in size, from its established herbivore Species. */
export interface SizeEnding {
  readonly seed: number;
  /** The average Masses of its established herbivore Species (Diet at or below the carnivore threshold). */
  readonly herbivoreMasses: readonly number[];
  readonly ending: "split" | "medium" | "other";
}

/**
 * How each seed at `defaultRate` ended in size: a split when two established herbivore Species
 * differ in Mass by the split ratio, medium when they are all alike and middling, otherwise other.
 */
export function sizeEndingsOf(runs: readonly BarRun[], defaultRate: number): readonly SizeEnding[] {
  const { establishedBoids, establishedShare, splitRatio, mediumRatio, mediumMass } = sizeEndings;
  return runs
    .filter((run) => run.rate === defaultRate)
    .map((run) => {
      const herbivores = run.species.flatMap((entry) =>
        entry.population > 0 &&
        entry.averages !== null &&
        entry.averages.diet <= CARNIVORE_DIET_THRESHOLD
          ? [{ population: entry.population, mass: entry.averages.mass }]
          : [],
      );
      const total = herbivores.reduce((sum, entry) => sum + entry.population, 0);
      const needed = Math.max(establishedBoids, establishedShare * total);
      const herbivoreMasses = herbivores
        .filter((entry) => entry.population >= needed)
        .map((entry) => entry.mass);
      const lightest = Math.min(...herbivoreMasses);
      const heaviest = Math.max(...herbivoreMasses);
      const ending =
        herbivoreMasses.length === 0
          ? "other"
          : heaviest / lightest >= splitRatio
            ? "split"
            : heaviest / lightest <= mediumRatio &&
                lightest >= mediumMass.min &&
                heaviest <= mediumMass.max
              ? "medium"
              : "other";
      return { seed: run.seed, herbivoreMasses, ending };
    });
}

/** The median of `values`, or null with none. */
function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}
