// The Balance Bar every Landscape must pass in the balance harness before it ships (ADR 0007),
// apart from the harness's running and printing so that it can be tested. It asks that several
// Species survive, not that fixed roles do: which Species Families survive, and the speed, Mass and
// Diet their Species end with, may differ from seed to seed, and the harness reports them without
// judging them.

/** The bar's share of seeds that must keep enough Species Families alive: 4 of 5. */
const SEEDS_WITH_FAMILIES_SHARE = 4 / 5;
/** How many Species Families must be alive at the end of a seed for it to count. */
const FAMILIES_ALIVE = 2;
/** The Food regrowth dial's rates, as multiples of the default rate: each must hold more Boids. */
const DIAL = [0.5, 1, 2];

/** What the bar reports of a Species at the end of a run: averages over its living Boids. */
export interface EndingAverages {
  readonly speed: number;
  readonly mass: number;
  readonly diet: number;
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
}

/** What the bar reads of one harness run. Plain data: it crosses from a child process as JSON. */
export interface BarRun {
  readonly seed: number;
  /** Its Food regrowth rate. */
  readonly rate: number;
  /** Boids in the World at each checkpoint, the start included. */
  readonly boids: readonly number[];
  /** Every Species the World has had, at the end of the run. */
  readonly species: readonly SpeciesEnding[];
}

export type Verdict = "pass" | "fail" | "not checked";

/** The verdict on one condition of the bar, with a line saying what it found. */
export interface Condition {
  readonly verdict: Verdict;
  readonly finding: string;
}

export interface BarJudgement {
  /** At least 2 Species Families alive at the end, in 4 of 5 seeds. */
  readonly families: Condition;
  /** No seed falls to 0 Boids. */
  readonly collapse: Condition;
  /** The mean Boids at the end rise with the Food regrowth rate, from 0.5× to 1× to 2×. */
  readonly dial: Condition;
  /** Pass when every condition passes, fail when any fails, and otherwise not checked. */
  readonly overall: Verdict;
}

const NOT_CHECKED_AT_DEFAULT: Condition = {
  verdict: "not checked",
  finding: "no runs at the default Food regrowth rate",
};

/**
 * Judges harness runs against the Balance Bar. Its Species Families and no-collapse conditions are
 * judged at the default Environment, so on the runs at `defaultRate`, the default Food regrowth
 * rate; a condition with no runs to judge is not checked.
 */
export function judgeBalanceBar(runs: readonly BarRun[], defaultRate: number): BarJudgement {
  const atDefault = runs.filter((run) => run.rate === defaultRate);
  const conditions = {
    families: atDefault.length === 0 ? NOT_CHECKED_AT_DEFAULT : judgeFamilies(atDefault),
    collapse: atDefault.length === 0 ? NOT_CHECKED_AT_DEFAULT : judgeCollapse(atDefault),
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
  const rates = DIAL.map((multiple) => multiple * defaultRate);
  const means = rates.map((rate) => meanBoidsAtEnd(runs.filter((run) => run.rate === rate)));
  if (means.some((mean) => Number.isNaN(mean))) {
    return {
      verdict: "not checked",
      finding: `needs runs at Food regrowth ${rates.join(", ")}`,
    };
  }
  const rising = means.every((mean, k) => k === 0 || mean > (means[k - 1] ?? Infinity));
  return {
    verdict: rising ? "pass" : "fail",
    finding: `mean Boids at the end ${DIAL.map((multiple, k) => `${Math.round(means[k] ?? 0)} at ${multiple}×`).join(", ")}`,
  };
}

/** The mean over `runs` of the Boids at the end, or NaN with no runs. */
function meanBoidsAtEnd(runs: readonly BarRun[]): number {
  return runs.reduce((total, run) => total + (run.boids.at(-1) ?? 0), 0) / runs.length;
}

function judgeCollapse(runs: readonly BarRun[]): Condition {
  const collapsed = runs.filter((run) => run.boids.some((boids) => boids === 0));
  return {
    verdict: collapsed.length === 0 ? "pass" : "fail",
    finding:
      collapsed.length === 0
        ? "every seed kept Boids"
        : `seed ${collapsed.map((run) => run.seed).join(", ")} fell to 0 Boids`,
  };
}

function judgeFamilies(runs: readonly BarRun[]): Condition {
  const needed = Math.ceil(runs.length * SEEDS_WITH_FAMILIES_SHARE);
  const kept = runs.filter((run) => familiesAlive(run.species).length >= FAMILIES_ALIVE).length;
  return {
    verdict: kept >= needed ? "pass" : "fail",
    finding: `in ${kept} of ${runs.length} seeds`,
  };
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
