// Headless balance harness for the default World (#17). It runs the default World through the
// core's public interface for a number of ticks, across several Random Seeds and Food regrowth
// rates, and prints each Species' population over time, the trajectory of its chosen Traits
// (average ± Spread at every checkpoint), a flag for any Trait whose average is running away to
// its bound, and how many Speciations happened. Retune the numbers in src/core/tunables.ts and run
// it again:
//
//   npm run balance
//   npm run balance -- --seeds 1,2,3 --rates 0.5,1,2 --ticks 36000 --every 3000
//   npm run balance -- --mutation 0.05 --threshold 0.1 --traits speed,bite,toughness
//
// --rates are Food regrowth rates; --mutation and --threshold override the default Mutation rate
// and Speciation threshold; --traits picks the Traits whose trajectories are printed and checked
// for runaways.
//
// Every run is independent, so runs go to separate processes and use the machine's cores.

import { execFile } from "node:child_process";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { createWorld, DEFAULT_WORLD, TRAIT_BOUNDS, TRAIT_NAMES, type TraitName } from "../src/core";

interface Options {
  readonly seeds: readonly number[];
  readonly rates: readonly number[];
  readonly ticks: number;
  readonly every: number;
  /** The Mutation rate, or undefined for the default World's. */
  readonly mutation: number | undefined;
  /** The Speciation threshold, or undefined for the default World's. */
  readonly threshold: number | undefined;
  /** Traits whose trajectories to print and check for runaways. */
  readonly traits: readonly TraitName[];
}

/** One Trait of one Species at one checkpoint: its average and Spread over the living Boids. */
type TraitReading = readonly [average: number, spread: number];

/**
 * One run's record: each Species' population and chosen Traits, and the Food left, at every
 * checkpoint.
 */
interface RunResult {
  readonly seed: number;
  readonly rate: number;
  readonly speciesNames: readonly string[];
  /** Per checkpoint, per Species. */
  readonly populations: readonly (readonly number[])[];
  /**
   * Per checkpoint, how many Boids are herbivores and carnivores by their own Diet (above 0.5 is a
   * carnivore), whichever Species they belong to: Speciation can found either from either.
   */
  readonly herbivores: readonly number[];
  readonly carnivores: readonly number[];
  readonly food: readonly number[];
  /** Per checkpoint, per Species, a reading of each of `Options.traits`, or null with no Boids. */
  readonly traits: readonly (readonly (readonly TraitReading[] | null)[])[];
  /** How many Species were founded by Speciation during the run. */
  readonly speciations: number;
  /** Each Species founded by Speciation, in the order founded. */
  readonly foundings: readonly Founding[];
}

/** A Species founded during a run, and how it fared. */
interface Founding {
  readonly name: string;
  readonly parent: string;
  readonly tick: number;
  /** Its largest population at any population sample, and at the end of the run. */
  readonly peak: number;
  readonly end: number;
  /** Its average Diet at the end of the run, or null if it is Extinct. */
  readonly diet: number | null;
}

const DEFAULT_OPTIONS: Options = {
  seeds: [1, 2, 3, 4, 5],
  rates: [0.5, 1, 2],
  // Ten minutes at normal speed (60 ticks a second).
  ticks: 36_000,
  every: 3_000,
  mutation: undefined,
  threshold: undefined,
  traits: ["diet", "foodAttitude", "bite", "toughness", "speed"],
};

function parseOptions(argv: readonly string[]): Options & { readonly single: boolean } {
  const value = (name: string): string | undefined => {
    const index = argv.indexOf(`--${name}`);
    return index === -1 ? undefined : argv[index + 1];
  };
  const numbers = (name: string): number[] | undefined =>
    value(name)
      ?.split(",")
      .map(Number)
      .filter((n) => Number.isFinite(n));
  const traits = value("traits")
    ?.split(",")
    .filter((name): name is TraitName => (TRAIT_NAMES as readonly string[]).includes(name));
  return {
    seeds: numbers("seeds") ?? DEFAULT_OPTIONS.seeds,
    rates: numbers("rates") ?? DEFAULT_OPTIONS.rates,
    ticks: Number(value("ticks") ?? DEFAULT_OPTIONS.ticks),
    every: Number(value("every") ?? DEFAULT_OPTIONS.every),
    mutation: numbers("mutation")?.[0] ?? DEFAULT_OPTIONS.mutation,
    threshold: numbers("threshold")?.[0] ?? DEFAULT_OPTIONS.threshold,
    traits: traits ?? DEFAULT_OPTIONS.traits,
    single: argv.includes("--single"),
  };
}

function runOnce(seed: number, rate: number, options: Options): RunResult {
  const world = createWorld({
    randomSeed: seed,
    ...DEFAULT_WORLD,
    environment: {
      ...DEFAULT_WORLD.environment,
      foodRegrowthRate: rate,
      ...(options.mutation !== undefined && { mutationRate: options.mutation }),
      ...(options.threshold !== undefined && { speciationThreshold: options.threshold }),
    },
  });
  const populations: number[][] = [];
  const herbivores: number[] = [];
  const carnivores: number[] = [];
  const food: number[] = [];
  const traits: (TraitReading[] | null)[][] = [];
  const record = (): void => {
    const snapshot = world.snapshot();
    populations.push(snapshot.species.map((species) => species.population));
    const carnivoreCount = snapshot.boids.filter((boid) => boid.genome.diet > 0.5).length;
    carnivores.push(carnivoreCount);
    herbivores.push(snapshot.boids.length - carnivoreCount);
    food.push(snapshot.food.length);
    traits.push(
      snapshot.species.map(({ averageTraits, traitSpread }) =>
        averageTraits === null || traitSpread === null
          ? null
          : options.traits.map((name): TraitReading => [averageTraits[name], traitSpread[name]]),
      ),
    );
  };
  record();
  for (let tick = 0; tick < options.ticks; tick += options.every) {
    world.advance(Math.min(options.every, options.ticks - tick));
    record();
  }
  const end = world.snapshot();
  const founded = end.species.filter((species) => species.parentSpeciesId !== null);
  return {
    seed,
    rate,
    speciesNames: end.species.map((species) => species.name),
    populations,
    herbivores,
    carnivores,
    food,
    traits,
    speciations: founded.length,
    foundings: founded.map((species) => ({
      name: species.name,
      parent: end.species[species.parentSpeciesId ?? 0]?.name ?? "?",
      tick: species.foundedTick,
      peak: Math.max(species.population, ...species.populationHistory),
      end: species.population,
      diet: species.averageTraits?.diet ?? null,
    })),
  };
}

/** Runs one (seed, rate) in a child process, so that runs share the machine's cores. */
function runInChild(seed: number, rate: number, options: Options): Promise<RunResult> {
  const args = [
    "tsx",
    fileURLToPath(import.meta.url),
    "--single",
    ...["--seeds", String(seed), "--rates", String(rate)],
    ...["--ticks", String(options.ticks), "--every", String(options.every)],
    ...["--traits", options.traits.join(",")],
    ...(options.mutation === undefined ? [] : ["--mutation", String(options.mutation)]),
    ...(options.threshold === undefined ? [] : ["--threshold", String(options.threshold)]),
  ];
  return new Promise((resolve, reject) => {
    execFile("npx", args, { maxBuffer: 1 << 24 }, (error, stdout) => {
      if (error) reject(error);
      else resolve(JSON.parse(stdout) as RunResult);
    });
  });
}

async function runAll(options: Options): Promise<RunResult[]> {
  const jobs = options.rates.flatMap((rate) => options.seeds.map((seed) => ({ seed, rate })));
  const results = new Array<RunResult>(jobs.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < jobs.length) {
      const index = next++;
      const job = jobs[index];
      if (job) results[index] = await runInChild(job.seed, job.rate, options);
    }
  };
  const workers = Math.max(1, Math.min(jobs.length, availableParallelism() - 1));
  await Promise.all(Array.from({ length: workers }, worker));
  return results;
}

const COLUMN = 6;
const LABEL = 18;
const cell = (value: number): string => String(Math.round(value)).padStart(COLUMN);
const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
const row = (label: string, values: readonly number[]): string =>
  `${label.padEnd(LABEL)}${values.map(cell).join("")}`;

function printReport(results: readonly RunResult[], options: Options): void {
  const checkpoints = results[0]?.populations.length ?? 0;
  const ticks = Array.from({ length: checkpoints }, (_, k) =>
    Math.min(k * options.every, options.ticks),
  );
  for (const rate of options.rates) {
    const runs = results.filter((run) => run.rate === rate);
    // Only the Species the default World starts with are in every run; Speciation adds others.
    const names = (runs[0]?.speciesNames ?? []).slice(0, DEFAULT_WORLD.species?.length ?? 0);
    const mutation = options.mutation ?? DEFAULT_WORLD.environment?.mutationRate ?? "default";
    const threshold =
      options.threshold ?? DEFAULT_WORLD.environment?.speciationThreshold ?? "default";
    console.log(
      `\n=== Food regrowth ${rate}×, Mutation rate ${mutation}, ` +
        `Speciation threshold ${threshold}, ${options.ticks} ticks ===`,
    );
    console.log(`${row("tick", ticks)}   end ${options.traits.join(" / ")}`);
    for (const run of runs) {
      run.speciesNames.forEach((name, s) => {
        const traits = run.traits.at(-1)?.[s];
        const end = traits ? traits.map(formatReading).join(" / ") : "Extinct";
        const populations = run.populations.map((p) => p[s] ?? 0);
        console.log(`${row(`seed ${run.seed} ${name}`, populations)}   ${end}`);
      });
      console.log(row(`seed ${run.seed} total`, run.populations.map(sum)));
      console.log(row(`seed ${run.seed} herbivores`, run.herbivores));
      console.log(row(`seed ${run.seed} carnivores`, run.carnivores));
      console.log(row(`seed ${run.seed} Food`, run.food));
      console.log(
        `seed ${run.seed} Speciations`.padEnd(LABEL) + String(run.speciations).padStart(COLUMN),
      );
      for (const founding of run.foundings) {
        const diet = founding.diet === null ? "Extinct" : `Diet ${formatValue(founding.diet)}`;
        console.log(
          `  ${founding.name} from ${founding.parent} at tick ${founding.tick}: ` +
            `peak ${founding.peak}, end ${founding.end}, ${diet}`,
        );
      }
    }
    // Speciation adds Species that differ from run to run, so the means are taken over the Species
    // every run starts with, matched by name, and over herbivores and carnivores by their own Diet.
    // Founded Species are listed run by run above.
    console.log("mean over seeds");
    const meanRow = (label: string, series: (run: RunResult) => readonly number[]): void => {
      const means = ticks.map((_, k) => sum(runs.map((run) => series(run)[k] ?? 0)) / runs.length);
      const alive = runs.filter((run) => (series(run).at(-1) ?? 0) > 0).length;
      // The lowest it fell to in any run after the start: how close it came to Extinction.
      const lowest = Math.min(...runs.flatMap((run) => series(run).slice(1)));
      console.log(
        `${row(`  ${label}`, means)}   alive at end in ${alive}/${runs.length}, lowest ${lowest}`,
      );
    };
    for (const name of names) {
      meanRow(name, (run) => {
        const s = run.speciesNames.indexOf(name);
        return run.populations.map((p) => p[s] ?? 0);
      });
    }
    meanRow("herbivores", (run) => run.herbivores);
    meanRow("carnivores", (run) => run.carnivores);
    const totals = ticks.map((_, k) => sum(runs.map((run) => sum(run.populations[k] ?? []))));
    console.log(
      row(
        "  total",
        totals.map((t) => t / runs.length),
      ),
    );
    const speciations = runs.map((run) => run.speciations);
    console.log(
      `  Speciations ${(sum(speciations) / runs.length).toFixed(1)} a run (${speciations.join(", ")})`,
    );
    printTrajectories(runs, ticks, options);
    printRunaways(runs, options);
  }
}

const READING_COLUMN = 12;

/** A Trait value with as many decimals as its size needs: 120, 12.3, 1.23. */
function formatValue(value: number): string {
  const magnitude = Math.abs(value);
  return value.toFixed(magnitude >= 100 ? 0 : magnitude >= 10 ? 1 : 2);
}

function formatReading([average, spread]: TraitReading): string {
  return `${formatValue(average)}±${formatValue(spread)}`;
}

/** Every Species name in `runs`, in the order first seen, since Speciation can add different ones. */
function speciesNamesIn(runs: readonly RunResult[]): string[] {
  return [...new Set(runs.flatMap((run) => run.speciesNames))];
}

/**
 * Each Species' chosen Traits over time, as average ± Spread at every checkpoint, each the mean
 * over the runs in which the Species had Boids at that checkpoint.
 */
function printTrajectories(
  runs: readonly RunResult[],
  ticks: readonly number[],
  options: Options,
): void {
  const names = speciesNamesIn(runs);
  const labels = names.flatMap((name) => options.traits.map((trait) => `  ${name} ${trait}`));
  const width = Math.max(LABEL, ...labels.map((label) => label.length + 1));
  console.log("Trait trajectories, average±Spread, mean over seeds where alive");
  console.log(
    `${"tick".padEnd(width)}${ticks.map((t) => String(t).padStart(READING_COLUMN)).join("")}`,
  );
  for (const name of names) {
    options.traits.forEach((trait, t) => {
      const cells = ticks.map((_, k) => {
        const readings = runs.flatMap((run) => {
          const reading = run.traits[k]?.[run.speciesNames.indexOf(name)]?.[t];
          return reading ? [reading] : [];
        });
        if (readings.length === 0) return "–".padStart(READING_COLUMN);
        const mean = (i: 0 | 1): number => sum(readings.map((r) => r[i])) / readings.length;
        return formatReading([mean(0), mean(1)]).padStart(READING_COLUMN);
      });
      console.log(`${`  ${name} ${trait}`.padEnd(width)}${cells.join("")}`);
    });
  }
}

// A Trait is running away when, over the run, its average has drifted towards a bound by at least
// RUNAWAY_MIN_DRIFT of its range, and either it ends within RUNAWAY_MARGIN of that bound or keeping
// up its second-half pace for another half-run would bring it there. A Trait that started at a
// bound and stayed there, such as a herbivore's Diet, isn't flagged.
const RUNAWAY_MIN_DRIFT = 0.05;
const RUNAWAY_MARGIN = 0.2;

/** Flags, per run and Species alive at the end, each chosen Trait whose average is running away. */
function printRunaways(runs: readonly RunResult[], options: Options): void {
  const flags: string[] = [];
  for (const run of runs) {
    run.speciesNames.forEach((name, s) => {
      const alive = run.traits.flatMap((checkpoint, k) => (checkpoint[s] ? [k] : []));
      const first = alive[0];
      const last = alive.at(-1);
      if (first === undefined || last !== run.traits.length - 1) return;
      const middle = alive[Math.floor((alive.length - 1) / 2)] ?? first;
      options.traits.forEach((trait, t) => {
        const average = (k: number): number => run.traits[k]?.[s]?.[t]?.[0] ?? NaN;
        const { min, max } = TRAIT_BOUNDS[trait];
        const range = max - min;
        const start = average(first);
        const mid = average(middle);
        const end = average(last);
        const towardsMax = end > start;
        if (Math.abs(end - start) < RUNAWAY_MIN_DRIFT * range) return;
        const projected = end + (end - mid);
        const runaway = towardsMax
          ? Math.max(end, projected) >= max - RUNAWAY_MARGIN * range
          : Math.min(end, projected) <= min + RUNAWAY_MARGIN * range;
        if (!runaway) return;
        const bound = towardsMax ? `max ${formatValue(max)}` : `min ${formatValue(min)}`;
        flags.push(
          `  seed ${run.seed} ${name} ${trait} → ${bound}: ` +
            `${formatValue(start)} → ${formatValue(mid)} → ${formatValue(end)}`,
        );
      });
    });
  }
  console.log(`Runaway Traits (start → mid-run → end):${flags.length === 0 ? " none" : ""}`);
  for (const flag of flags) console.log(flag);
}

const options = parseOptions(process.argv.slice(2));
if (options.single) {
  process.stdout.write(
    JSON.stringify(runOnce(options.seeds[0] ?? 1, options.rates[0] ?? 1, options)),
  );
} else {
  printReport(await runAll(options), options);
}
