// The balance harness's runaway check, apart from its printing so that it can be tested. It checks
// every Trait, whichever Traits the harness prints: a runaway in a Trait left off the printed list
// is still a runaway (#33 missed Coral's Food Attitude that way).

import { TRAIT_BOUNDS, TRAIT_NAMES, type TraitName } from "../src/core";

/** One Trait of one Species at one checkpoint: its average and Spread over the living Boids. */
export type TraitReading = readonly [average: number, spread: number];

/** Per checkpoint, per Species, a reading of every Trait, or null with no Boids. */
export type TraitReadings = readonly (readonly (Readonly<
  Record<TraitName, TraitReading>
> | null)[])[];

/** The part of a harness run the runaway check reads. */
export interface RunTraits {
  readonly seed: number;
  readonly speciesNames: readonly string[];
  readonly traits: TraitReadings;
}

/** A Trait of a Species whose average is running away to one of its bounds. */
export interface Runaway {
  readonly seed: number;
  readonly species: string;
  readonly trait: TraitName;
  readonly bound: "min" | "max";
  readonly boundValue: number;
  /** Its average at the first, middle and last checkpoints the Species was alive. */
  readonly start: number;
  readonly mid: number;
  readonly end: number;
}

// A Trait is running away when, over the run, its average has moved towards a bound by at least
// RUNAWAY_MIN_CHANGE of the span between its bounds, and either it ends within RUNAWAY_MARGIN of
// that bound or keeping up its second-half pace for another half-run would bring it there. A Trait
// that started at a bound and stayed there, such as a herbivore's Diet, isn't flagged.
const RUNAWAY_MIN_CHANGE = 0.05;
const RUNAWAY_MARGIN = 0.2;

/**
 * Every Trait running away in a run, for each Species alive at the end. All Traits are checked;
 * `printedFirst` only orders each Species' flags, so that the printed Traits' flags come first.
 */
export function findRunaways(run: RunTraits, printedFirst: readonly TraitName[]): Runaway[] {
  const order = [...printedFirst, ...TRAIT_NAMES.filter((name) => !printedFirst.includes(name))];
  const runaways: Runaway[] = [];
  run.speciesNames.forEach((species, s) => {
    const alive = run.traits.flatMap((checkpoint, k) => (checkpoint[s] ? [k] : []));
    const first = alive[0];
    const last = alive.at(-1);
    if (first === undefined || last !== run.traits.length - 1) return;
    const middle = alive[Math.floor((alive.length - 1) / 2)] ?? first;
    for (const trait of order) {
      const average = (k: number): number => run.traits[k]?.[s]?.[trait][0] ?? NaN;
      const { min, max } = TRAIT_BOUNDS[trait];
      const span = max - min;
      const start = average(first);
      const mid = average(middle);
      const end = average(last);
      const towardsMax = end > start;
      if (Math.abs(end - start) < RUNAWAY_MIN_CHANGE * span) continue;
      const projected = end + (end - mid);
      const runaway = towardsMax
        ? Math.max(end, projected) >= max - RUNAWAY_MARGIN * span
        : Math.min(end, projected) <= min + RUNAWAY_MARGIN * span;
      if (!runaway) continue;
      runaways.push({
        seed: run.seed,
        species,
        trait,
        bound: towardsMax ? "max" : "min",
        boundValue: towardsMax ? max : min,
        start,
        mid,
        end,
      });
    }
  });
  return runaways;
}
