// Headless balance harness for Landscapes (#17, #68). It runs the World a Landscape lays out from
// each Random Seed through the core's public interface for a number of ticks, across several Random
// Seeds and Food regrowth rates, and prints each Species' population over time, the trajectory of its chosen Traits
// (average ± Spread at every checkpoint), a flag for any Trait whose average is running away to
// its bound, how many Speciations happened (each founded Species with the Boids it was founded
// with and its population two minutes later), and one activity measure per mechanism (from the
// World's Tallies and from snapshots sampled every --sample ticks), with a flag beside the runaway
// flags for any mechanism whose activity stays near zero in every run, so that "every mechanism is
// in play" is checked, not assumed. Last it judges the Landscape against the Balance Bar, the gate,
// printing PASS or FAIL for each condition, and reports how each seed ended: which Species Families survived,
// and the average sprint Rating, Mass, Diet, Thicket Attitude, Power, Cruise speed and Stamina Rating each of
// their surviving Species ended with, and each living Species' Niche with the shares of what it kept
// that it swallowed and drank. Beside the bar it reports the rest of the success criteria, among them
// Power, Runaway Traits, the foundings, the seeds split by size, the ambusher and endurance hunter
// Species, and the swallower and drinker Species. It exits non-zero when the bar fails.
// Retune the numbers in src/core/tunables.ts, Classic's included, and run it again:
//
//   npm run balance
//   npm run balance -- --landscape classic
//   npm run balance -- --seeds 1,2,3 --rates 0.5,1,2 --ticks 36000 --every 3000
//   npm run balance -- --mutation 0.05 --threshold 0.1 --traits sprintRating,biteRating,toughnessRating
//
// --landscape names a registered Landscape, Classic by default; --rates are Food regrowth rates; --mutation and --threshold replace the default Mutation rate
// and Speciation threshold; --traits picks the Traits whose trajectories are printed (every Trait
// is checked for runaways, whichever are printed); --sample sets the ticks between activity samples.
//
// Every run is independent, so runs go to separate processes and use the machine's cores.

import { execFile } from "node:child_process";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import {
  CARNIVORE_DIET_THRESHOLD,
  createWorld,
  landscapeConditions,
  landscapeNamed,
  LANDSCAPES,
  massLawsOf,
  physiqueOf,
  TRAIT_NAMES,
  type Environment,
  type Landscape,
  type Tallies,
  type TraitName,
  type WorldSnapshot,
} from "../src/core";
import {
  BALANCE_BAR,
  deepestFallOf,
  familyEndings,
  sizeEndingsOf,
  judgeBalanceBar,
  judgeSuccessCriteria,
  nichesAtEnd,
  populationAfter,
  SUCCESS_CRITERIA,
  type BarRun,
  type Condition,
  type FoundingRecord,
} from "./balanceBar";
import { NICHE_RULES, closenessOf, recentFoodWebOf, type Niche } from "./niches";
import { findInertMeasures, summarise, type ActivityMeasure } from "./inert";
import { findRunaways, type Runaway, type TraitReading, type TraitReadings } from "./runaways";

interface Options {
  readonly landscape: Landscape;
  readonly seeds: readonly number[];
  readonly rates: readonly number[];
  readonly ticks: number;
  readonly every: number;
  /** The Mutation rate, or undefined for the default World's. */
  readonly mutation: number | undefined;
  /** The Speciation threshold, or undefined for the default World's. */
  readonly threshold: number | undefined;
  /** Traits whose trajectories to print. Runaways are checked in every Trait. */
  readonly traits: readonly TraitName[];
  /** Ticks between the activity samples. */
  readonly sample: number;
}

/**
 * One run's record: each Species' population and chosen Traits, and the Food left, at every
 * checkpoint, and what the Balance Bar reads: the Boids at every checkpoint and how each Species
 * ended.
 */
interface RunResult extends BarRun {
  readonly speciesNames: readonly string[];
  /** Per checkpoint, per Species. */
  readonly populations: readonly (readonly number[])[];
  /**
   * Per checkpoint, how many Boids are herbivores and carnivores by their own Diet (above 0.5 is a
   * carnivore), whichever Species they belong to: Speciation can found either from either.
   */
  readonly herbivores: readonly number[];
  readonly carnivores: readonly number[];
  /** Per checkpoint, the Energy all the Food holds. */
  readonly food: readonly number[];
  /** Per checkpoint, per Species, a reading of every Trait, or null with no Boids. */
  readonly traits: TraitReadings;
  /** How many Species were founded by Speciation during the run. */
  readonly speciations: number;
  /** Each Species founded by Speciation, in the order founded. */
  readonly foundings: readonly Founding[];
  /** The World's Tallies at the end of the run. */
  readonly tallies: Tallies;
  /** What the activity samples, taken every `Options.sample` ticks, added up to. */
  readonly samples: ActivitySums;
}

/**
 * Totals over the activity samples of a run, for herbivores and carnivores by their own Diet. A
 * sample is a snapshot; each Boid in it adds to the counts and sums of its side.
 */
interface ActivitySums {
  readonly boids: Pair;
  readonly mass: Pair;
  readonly massSquared: Pair;
  /** The share of its Gut capacity each Boid had filled. */
  readonly gutFill: Pair;
  /** Boids that were Sated: no room in the Gut for a whole Mouthful. */
  readonly sated: Pair;
  /** Boids held by their Eating Time. */
  readonly eating: Pair;
  /** Boids with less than their whole Health. */
  readonly wounded: Pair;
  readonly toughness: Pair;
  /** Boids with a Diet between GENERALIST_DIET.min and .max. */
  readonly generalists: number;
  /** Herbivores eating rich and poor Food, by its Food Richness, and the sum of their sizes. */
  readonly eatingRich: number;
  readonly eatingPoor: number;
  readonly sizeEatingRich: number;
  readonly sizeEatingPoor: number;
  /** Boids sprinting this tick, at their Sprint speed. */
  readonly sprinting: Pair;
  /** The sum of the Boids' Alarm. */
  readonly alarm: Pair;
  /** Boids with any chase Attitude (towards Boids, Food or Carcasses), whose Hunger fades those chases. */
  readonly chasers: Pair;
  /** Of those, the Boids whose Hunger is under their Hunger threshold: fed enough to ease off. */
  readonly fedPastThreshold: Pair;
}

/** [herbivores, carnivores]. */
type Pair = [number, number];

/** A Species founded during a run, and how it fared. */
interface Founding extends FoundingRecord {
  readonly name: string;
  readonly parent: string;
  /** Its largest population at any population sample, and at the end of the run. */
  readonly peak: number;
  readonly end: number;
  /** Its average Diet at the end of the run, or null if it is Extinct. */
  readonly diet: number | null;
}

// Classic is the default: the Landscape the default World is.
const DEFAULT_LANDSCAPE = "classic";

// The Balance Bar's runs, so that a run with no options is judged against it.
const DEFAULT_OPTIONS: Omit<Options, "landscape"> = {
  seeds: BALANCE_BAR.randomSeeds,
  // The dial's multiples of the default Food regrowth rate, which is 1.
  rates: BALANCE_BAR.dial,
  ticks: BALANCE_BAR.ticks,
  every: 3_000,
  mutation: undefined,
  threshold: undefined,
  traits: [
    "diet",
    "smallFoodAttitude",
    "richFoodAttitude",
    "biteRating",
    "toughnessRating",
    "sprintRating",
    "cruiseSpeed",
    "staminaRating",
    "size",
    "thicketAttitude",
  ],
  sample: 300,
};

/**
 * The options in `argv`, or an error naming the registered Landscapes when `--landscape` names
 * none of them.
 */
function parseOptions(
  argv: readonly string[],
): (Options & { readonly single: boolean }) | { readonly error: string } {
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
  const landscapeName = value("landscape") ?? DEFAULT_LANDSCAPE;
  const landscape = landscapeNamed(landscapeName);
  if (landscape === undefined) {
    const names = LANDSCAPES.map(({ name }) => name).join(", ");
    return { error: `No Landscape is called "${landscapeName}". Landscapes: ${names}.` };
  }
  return {
    landscape,
    seeds: numbers("seeds") ?? DEFAULT_OPTIONS.seeds,
    rates: numbers("rates") ?? DEFAULT_OPTIONS.rates,
    ticks: Number(value("ticks") ?? DEFAULT_OPTIONS.ticks),
    every: Number(value("every") ?? DEFAULT_OPTIONS.every),
    mutation: numbers("mutation")?.[0] ?? DEFAULT_OPTIONS.mutation,
    threshold: numbers("threshold")?.[0] ?? DEFAULT_OPTIONS.threshold,
    traits: traits ?? DEFAULT_OPTIONS.traits,
    sample: Number(value("sample") ?? DEFAULT_OPTIONS.sample),
    single: argv.includes("--single"),
  };
}

function runOnce(seed: number, rate: number, options: Options): RunResult {
  const conditions = landscapeConditions(options.landscape, seed);
  const world = createWorld({
    ...conditions,
    environment: {
      ...conditions.environment,
      foodRegrowthRate: rate,
      ...(options.mutation !== undefined && { mutationRate: options.mutation }),
      ...(options.threshold !== undefined && { speciationThreshold: options.threshold }),
    },
  });
  const populations: number[][] = [];
  const boidCounts: number[] = [];
  const checkpointTicks: number[] = [];
  const herbivores: number[] = [];
  const carnivores: number[] = [];
  const food: number[] = [];
  const traits: (Record<TraitName, TraitReading> | null)[][] = [];
  let tick = 0;
  const record = (): void => {
    const snapshot = world.snapshot();
    populations.push(snapshot.species.map((species) => species.population));
    boidCounts.push(snapshot.boids.length);
    checkpointTicks.push(tick);
    const carnivoreCount = snapshot.boids.filter(
      (boid) => boid.genome.diet > CARNIVORE_DIET_THRESHOLD,
    ).length;
    carnivores.push(carnivoreCount);
    herbivores.push(snapshot.boids.length - carnivoreCount);
    food.push(snapshot.food.reduce((total, item) => total + item.energy, 0));
    traits.push(
      snapshot.species.map(({ averageTraits, traitSpread }) => {
        if (averageTraits === null || traitSpread === null) return null;
        const reading = {} as Record<TraitName, TraitReading>;
        for (const name of TRAIT_NAMES) reading[name] = [averageTraits[name], traitSpread[name]];
        return reading;
      }),
    );
  };
  const samples = emptySums();
  // The Niche reading looks at the closing stretch of the run: its Tallies are taken from its start.
  const closingStart = Math.max(0, options.ticks - NICHE_RULES.windowTicks);
  let tallyAtClosingStart = world.snapshot().tallies;
  // Herding is read from the samples at or after closingStart: each Species' closeness, summed per sample.
  const closenessSums = new Map<number, { total: number; samples: number }>();
  const addCloseness = (snapshot: WorldSnapshot): void => {
    for (const [speciesId, closeness] of closenessOf(snapshot, NICHE_RULES.herdingRange)) {
      const sum = closenessSums.get(speciesId) ?? { total: 0, samples: 0 };
      sum.total += closeness;
      sum.samples++;
      closenessSums.set(speciesId, sum);
    }
  };
  record();
  while (tick < options.ticks) {
    const nextCheckpoint = Math.min(tick + options.every, options.ticks);
    while (tick < nextCheckpoint) {
      let ticks = Math.min(options.sample - (tick % options.sample), nextCheckpoint - tick);
      if (tick < closingStart) ticks = Math.min(ticks, closingStart - tick);
      world.advance(ticks);
      tick += ticks;
      if (tick === closingStart) tallyAtClosingStart = world.snapshot().tallies;
      if (tick % options.sample === 0) {
        const snapshot = world.snapshot();
        addSample(samples, snapshot);
        if (tick >= closingStart) addCloseness(snapshot);
      }
    }
    record();
  }
  const end = world.snapshot();
  // A run shorter than one sample has none in the closing stretch: read the end instead.
  if (closenessSums.size === 0) addCloseness(end);
  const recent = recentFoodWebOf(tallyAtClosingStart, end.tallies);
  const founded = end.species.filter((species) => species.parentSpeciesId !== null);
  return {
    seed,
    rate,
    boidCounts,
    checkpointTicks,
    species: end.species.map(
      ({ id, name, parentSpeciesId, population, averageTraits, averages }) => ({
        id,
        name,
        parentSpeciesId,
        population,
        averages:
          averageTraits === null || averages === null
            ? null
            : {
                sprintRating: averageTraits.sprintRating,
                mass: averages.mass,
                diet: averageTraits.diet,
                thicketAttitude: averageTraits.thicketAttitude,
                closeness: closenessAverage(closenessSums.get(id)),
                power: averages.power,
                cruiseSpeed: averageTraits.cruiseSpeed,
                staminaRating: averageTraits.staminaRating,
              },
        recentFoodWeb: population > 0 ? (recent.get(id) ?? null) : null,
      }),
    ),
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
      foundedTick: species.foundedTick,
      foundingPopulation: species.foundingPopulation ?? 0,
      populationLater: populationAfter(
        species.populationHistory,
        species.foundedTick,
        end.populationSampleIntervalTicks,
        end.tick,
        SUCCESS_CRITERIA.foundings.laterTicks,
      ),
      peak: Math.max(species.population, ...species.populationHistory),
      end: species.population,
      diet: species.averageTraits?.diet ?? null,
    })),
    tallies: end.tallies,
    samples,
  };
}

function closenessAverage(sum: { total: number; samples: number } | undefined): number {
  return sum === undefined ? 0 : sum.total / sum.samples;
}

// Between these, a Boid's Diet makes it a generalist, which the Diet curve punishes.
const GENERALIST_DIET = { min: 0.2, max: 0.8 };

function emptySums(): ActivitySums {
  return {
    boids: [0, 0],
    mass: [0, 0],
    massSquared: [0, 0],
    gutFill: [0, 0],
    sated: [0, 0],
    eating: [0, 0],
    wounded: [0, 0],
    toughness: [0, 0],
    generalists: 0,
    eatingRich: 0,
    eatingPoor: 0,
    sizeEatingRich: 0,
    sizeEatingPoor: 0,
    sprinting: [0, 0],
    alarm: [0, 0],
    chasers: [0, 0],
    fedPastThreshold: [0, 0],
  };
}

/** Whether a Genome has any chase Attitude: towards Boids, Food or Carcasses, the pulls Hunger fades. */
function hasChaseAttitude(genome: WorldSnapshot["boids"][number]["genome"]): boolean {
  return (
    genome.smallerAttitude > 0 ||
    genome.similarAttitude > 0 ||
    genome.largerAttitude > 0 ||
    genome.dietAttitude > 0 ||
    genome.smallFoodAttitude > 0 ||
    genome.richFoodAttitude > 0 ||
    genome.carcassAttitude > 0
  );
}

/** Adds one snapshot's Boids to a run's activity sums. */
function addSample(sums: ActivitySums, snapshot: WorldSnapshot): void {
  const richness = snapshot.foodPatches.map((patch) => patch.richness);
  // Food richer than halfway (geometrically) between the poorest and richest Patch is "rich"; with
  // only one richness in the World, all Food is "poor".
  const richFrom = Math.sqrt(Math.min(...richness) * Math.max(...richness)) * 1.000001;
  const mutable = sums as { -readonly [K in keyof ActivitySums]: ActivitySums[K] };
  for (const boid of snapshot.boids) {
    const { genome } = boid;
    const c = genome.diet > CARNIVORE_DIET_THRESHOLD ? 1 : 0;
    const { mass } = massLawsOf(genome);
    sums.boids[c]++;
    sums.mass[c] += mass;
    sums.massSquared[c] += mass * mass;
    sums.gutFill[c] += boid.gutFill;
    if (boid.sated) sums.sated[c]++;
    if (boid.eating) sums.eating[c]++;
    if (boid.healthFraction < 1 - 1e-9) sums.wounded[c]++;
    sums.toughness[c] += physiqueOf(genome).toughness;
    if (boid.sprinting) sums.sprinting[c]++;
    sums.alarm[c] += boid.alarm;
    if (hasChaseAttitude(genome)) {
      sums.chasers[c]++;
      if (boid.hunger < genome.hungerThreshold) sums.fedPastThreshold[c]++;
    }
    if (genome.diet > GENERALIST_DIET.min && genome.diet < GENERALIST_DIET.max) {
      mutable.generalists++;
    }
    if (boid.eatingWhat?.type !== "food" || c === 1) continue;
    if (boid.eatingWhat.richness >= richFrom) {
      mutable.eatingRich++;
      mutable.sizeEatingRich += genome.size;
    } else {
      mutable.eatingPoor++;
      mutable.sizeEatingPoor += genome.size;
    }
  }
}

/** Runs one (seed, rate) in a child process, so that runs share the machine's cores. */
function runInChild(seed: number, rate: number, options: Options): Promise<RunResult> {
  const args = [
    "tsx",
    fileURLToPath(import.meta.url),
    "--single",
    ...["--landscape", options.landscape.name],
    ...["--seeds", String(seed), "--rates", String(rate)],
    ...["--ticks", String(options.ticks), "--every", String(options.every)],
    ...["--traits", options.traits.join(","), "--sample", String(options.sample)],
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
  const defaults = defaultEnvironment(options.landscape);
  const checkpoints = results[0]?.populations.length ?? 0;
  const ticks = Array.from({ length: checkpoints }, (_, k) =>
    Math.min(k * options.every, options.ticks),
  );
  for (const rate of options.rates) {
    const runs = results.filter((run) => run.rate === rate);
    // Only the Species the Landscape starts a World with are in every run; Speciation adds others.
    const names = startingSpeciesNames(runs, options.landscape);
    const mutation = options.mutation ?? defaults.mutationRate;
    const threshold = options.threshold ?? defaults.speciationThreshold;
    console.log(
      `\n=== ${options.landscape.label}: Food regrowth ${rate}×, Mutation rate ${mutation}, ` +
        `Speciation threshold ${threshold}, ${options.ticks} ticks ===`,
    );
    console.log(`${row("tick", ticks)}   end ${options.traits.join(" / ")}`);
    for (const run of runs) {
      run.speciesNames.forEach((name, s) => {
        const traits = run.traits.at(-1)?.[s];
        const end = traits
          ? options.traits.map((trait) => formatReading(traits[trait])).join(" / ")
          : "Extinct";
        const populations = run.populations.map((p) => p[s] ?? 0);
        console.log(`${row(`seed ${run.seed} ${name}`, populations)}   ${end}`);
      });
      console.log(row(`seed ${run.seed} total`, run.populations.map(sum)));
      console.log(row(`seed ${run.seed} herbivores`, run.herbivores));
      console.log(row(`seed ${run.seed} carnivores`, run.carnivores));
      console.log(row(`seed ${run.seed} Food Energy`, run.food));
      console.log(
        `seed ${run.seed} Speciations`.padEnd(LABEL) + String(run.speciations).padStart(COLUMN),
      );
      const { kills, starvations, drunkDry, swallows, drinks } = run.tallies;
      // Every Swallow is a Death by Swallowing, so one number counts both.
      console.log(
        `seed ${run.seed} Deaths by wounds ${kills}, starvation ${starvations} ` +
          `(of which drunk dry ${drunkDry}), Swallowing ${swallows} (= Swallows); ` +
          `drinks ${drinks}`,
      );
      for (const founding of run.foundings) {
        const diet = founding.diet === null ? "Extinct" : `Diet ${formatValue(founding.diet)}`;
        const later =
          founding.populationLater === null ? "run ended first" : founding.populationLater;
        console.log(
          `  ${founding.name} from ${founding.parent} at tick ${founding.foundedTick}: ` +
            `founded with ${founding.foundingPopulation}, ${FOUNDING_LATER_MINUTES} minutes later ${later}, ` +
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
    printFeedingShares(runs);
    const measures = activityMeasures(runs, options);
    printActivity(measures);
    printTrajectories(runs, ticks, options);
    printRunaways(runs, options);
    printInertMeasures(measures);
  }
}

/**
 * The Environment a World starts with when nothing changes it: the Landscape lays out none, so it
 * is the core's default, read from a snapshot rather than copied here.
 */
function defaultEnvironment(landscape: Landscape): Environment {
  return createWorld(landscapeConditions(landscape, 0)).snapshot().environment;
}

/**
 * The names of the Species the Landscape starts each run's World with, in the order first seen: a
 * Landscape may start different seeds with different line-ups.
 */
function startingSpeciesNames(runs: readonly RunResult[], landscape: Landscape): string[] {
  const starting = runs.flatMap((run) =>
    run.speciesNames.slice(0, landscapeConditions(landscape, run.seed).species?.length ?? 0),
  );
  return [...new Set(starting)];
}

const VERDICT_LABELS = {
  pass: "PASS",
  fail: "FAIL",
  "not checked": "NOT CHECKED",
  reported: "REPORT",
} as const;

/**
 * Judges the runs against the Balance Bar, printing each condition's verdict and how each seed
 * ended, and returns whether the bar failed.
 */
function printBalanceBar(results: readonly RunResult[], options: Options): boolean {
  const defaultRate = defaultEnvironment(options.landscape).foodRegrowthRate;
  const bar = judgeBalanceBar(results, defaultRate);
  console.log(`\n=== Balance bar (the gate): ${options.landscape.label} ===`);
  if (
    options.ticks !== BALANCE_BAR.ticks ||
    options.seeds.length !== BALANCE_BAR.randomSeeds.length
  ) {
    console.log(
      `The bar is set at ${BALANCE_BAR.ticks} ticks across ${BALANCE_BAR.randomSeeds.length} ` +
        `Random Seeds; these runs had ${options.ticks} ticks across ${options.seeds.length}.`,
    );
  }
  const line = ({ label, verdict, finding }: Condition): void =>
    console.log(`  ${VERDICT_LABELS[verdict].padEnd(12)}${label}: ${finding}`);
  line(bar.collapse);
  line(bar.dial);
  line(bar.crowding);
  line(bar.carnivores);
  line(bar.niches);
  line(bar.differentEndings);
  console.log(`  ${VERDICT_LABELS[bar.overall].padEnd(12)}overall`);
  const atDefault = results.filter((run) => run.rate === defaultRate);
  printSeedEndings(atDefault, defaultRate);
  console.log(`\n=== Success criteria: ${options.landscape.label} (reported, not required) ===`);
  const success = judgeSuccessCriteria(results, defaultRate, atDefault.flatMap(findRunaways));
  line(success.power);
  line(success.runaways);
  line(success.otherRates);
  line(success.feeding);
  line(success.sizeEndings);
  line(success.sizeSplits);
  line(success.foundings);
  line(success.movement);
  line(success.deepestFall);
  return bar.overall === "fail";
}

/**
 * How each seed ended at the default Food regrowth rate: which Species Families survived, each
 * surviving Species' average sprint Rating, Mass, Diet and Thicket Attitude, and each living
 * Species' Niche.
 * Reported, not judged: seeds and Landscapes may end differently.
 */
function printSeedEndings(runs: readonly RunResult[], rate: number): void {
  console.log(
    `How each seed ended at Food regrowth ${rate}×, average sprint Rating / Mass / Diet / Thicket Attitude / Power` +
      " / Cruise speed / Stamina Rating",
  );
  for (const run of runs) {
    const endings = familyEndings(run.species);
    const families = endings.map(({ family }) => family).join(", ");
    console.log(
      `  seed ${run.seed}: ${endings.length} Species Families alive${families ? `: ${families}` : ""}` +
        `; deepest fall ${Math.round(100 * deepestFallOf(run.boidCounts, run.checkpointTicks, SUCCESS_CRITERIA.deepestFall.fromTick))}%`,
    );
    for (const { family, species } of endings) {
      for (const { name, averages } of species) {
        const { sprintRating, mass, diet, thicketAttitude, power, cruiseSpeed, staminaRating } =
          averages;
        console.log(
          `    ${family.padEnd(LABEL)}${name.padEnd(LABEL)}` +
            `${formatValue(sprintRating)} / ${formatValue(mass)} / ${formatValue(diet)}` +
            ` / ${formatValue(thicketAttitude)} / ${Math.round(power)}` +
            ` / ${formatValue(cruiseSpeed)} / ${formatValue(staminaRating)}`,
        );
      }
    }
    const niches = nichesAtEnd(run.species)
      .map(
        ({ name, niche }) =>
          `${name}: ${niche.label} (${niche.closeness.toFixed(1)}; ` +
          `swallowed ${percentOf(niche.swallowedShare)}, drunk ${percentOf(niche.drunkShare)})`,
      )
      .join("; ");
    console.log(`    Niches: ${niches || "none"}`);
    const masses = sizeEndingsOf(runs, rate).find(({ seed }) => seed === run.seed);
    console.log(
      `    Established herbivore Masses: ${masses?.herbivoreMasses.map((mass) => mass.toFixed(2)).join(", ") || "none"} (${masses?.ending ?? "other"})`,
    );
  }
}

/** Ticks in a minute at normal speed. */
const TICKS_PER_MINUTE = 3600;

/** How long after founding a founded Species' population is read, in minutes. */
const FOUNDING_LATER_MINUTES = SUCCESS_CRITERIA.foundings.laterTicks / TICKS_PER_MINUTE;

/**
 * One activity measure per mechanism, as each run read it, so that "every mechanism is in play" is
 * measured, not assumed.
 */
function activityMeasures(runs: readonly RunResult[], options: Options): ActivityMeasure[] {
  const minutes = options.ticks / TICKS_PER_MINUTE;
  const measures: ActivityMeasure[] = [];
  const add = (mechanism: string, name: string, unit: string, of: (run: RunResult) => number) =>
    measures.push({ mechanism, name, unit, readings: runs.map(of) });
  const ratio = (a: number, b: number): number => (b > 0 ? a / b : NaN);
  const percent = (a: number, b: number): number => 100 * ratio(a, b);
  const herbivores = (pair: Pair): number => pair[0];
  const carnivores = (pair: Pair): number => pair[1];
  const both = (pair: Pair): number => pair[0] + pair[1];
  const sampled = (run: RunResult, of: (pair: Pair) => number, key: keyof ActivitySums): number =>
    percent(of(run.samples[key] as Pair), of(run.samples.boids));
  const massStd = (run: RunResult, c: 0 | 1): number => {
    const n = run.samples.boids[c];
    const mean = ratio(run.samples.mass[c], n);
    return Math.sqrt(Math.max(0, ratio(run.samples.massSquared[c], n) - mean * mean));
  };

  add("Turning Circle", "turns cut short", "% Boid-ticks", (r) =>
    percent(r.tallies.turnsCutShort, r.tallies.boidTicks),
  );
  add("Mass costs", "herbivore Mass", "mean", (r) => ratio(r.samples.mass[0], r.samples.boids[0]));
  add("Mass costs", "herbivore Mass spread", "std dev", (r) => massStd(r, 0));
  add("Mass costs", "carnivore Mass", "mean", (r) => ratio(r.samples.mass[1], r.samples.boids[1]));
  const deaths = (r: RunResult): number =>
    r.tallies.starvations + r.tallies.kills + r.tallies.swallows;
  add("Mass costs", "starvations", "% of Deaths", (r) => percent(r.tallies.starvations, deaths(r)));
  add("Reproduction", "Reproductions", "per minute", (r) => r.tallies.reproductions / minutes);
  add("Reproduction", "Boid-ticks per Reproduction", "ticks", (r) =>
    ratio(r.tallies.boidTicks, r.tallies.reproductions),
  );
  add("Energy Capacity", "Digestion held back at capacity", "% Boid-ticks", (r) =>
    percent(r.tallies.digestionPaused, r.tallies.boidTicks),
  );
  add("Gestation", "Boids waiting with Energy enough to reproduce", "% Boid-ticks", (r) =>
    percent(r.tallies.gestationWaits, r.tallies.boidTicks),
  );
  add("Diet curve", "Energy eaten lost to Diet", "% of taken", (r) => {
    const t = r.tallies;
    const taken = t.foodTaken + t.carcassTaken;
    return 100 - percent(t.foodKept + t.carcassKept, taken);
  });
  measures.push({
    mechanism: "Diet curve",
    name: "generalist Boids",
    unit: "% Boids",
    readings: runs.map((r) => percent(r.samples.generalists, both(r.samples.boids))),
    smallWhenInPlay: true,
  });
  add("Gut, Digestion", "herbivore Gut fill", "% capacity", (r) =>
    sampled(r, herbivores, "gutFill"),
  );
  add("Gut, Digestion", "carnivore Gut fill", "% capacity", (r) =>
    sampled(r, carnivores, "gutFill"),
  );
  add("Gut, Digestion", "sated (no room for a Mouthful)", "% Boids", (r) =>
    sampled(r, both, "sated"),
  );
  add("Eating Time", "herbivores held eating", "% Boids", (r) => sampled(r, herbivores, "eating"));
  add("Eating Time", "carnivores held eating", "% Boids", (r) => sampled(r, carnivores, "eating"));
  add(
    "Eating Time",
    "meals ended by Bites",
    "per minute",
    (r) => r.tallies.mealsInterrupted / minutes,
  );
  add("Mouthfuls", "Food Mouthfuls", "per minute", (r) => r.tallies.foodMouthfuls / minutes);
  add("Food Richness", "grazers eating at rich Food", "% grazers eating", (r) =>
    percent(r.samples.eatingRich, r.samples.eatingRich + r.samples.eatingPoor),
  );
  add("Food Richness", "size of grazers at rich Food", "mean", (r) =>
    ratio(r.samples.sizeEatingRich, r.samples.eatingRich),
  );
  add("Food Richness", "size of grazers at poor Food", "mean", (r) =>
    ratio(r.samples.sizeEatingPoor, r.samples.eatingPoor),
  );
  add("Health", "herbivores wounded", "% Boids", (r) => sampled(r, herbivores, "wounded"));
  add("Health", "carnivores wounded", "% Boids", (r) => sampled(r, carnivores, "wounded"));
  add("Health", "kills", "per minute", (r) => r.tallies.kills / minutes);
  add(
    "Toughness",
    "Bite strength kept off",
    "%",
    (r) => 100 - percent(r.tallies.wounds, r.tallies.biteStrength),
  );
  add("Toughness", "herbivore Toughness", "mean", (r) =>
    ratio(r.samples.toughness[0], r.samples.boids[0]),
  );
  add("A kill leaves a Carcass", "carnivore Energy from kills", "% of meat kept", (r) => {
    // A kill is eaten as a Carcass, so only the end Food Web tells a kill's Mouthfuls apart.
    let killKept = 0;
    let carcassKept = 0;
    for (const row of r.tallies.foodWeb) {
      for (const meat of row.meat) {
        killKept += meat.killKept;
        carcassKept += meat.carcassKept;
      }
    }
    return percent(killKept, killKept + carcassKept);
  });
  // Meat kept: every Carcass Mouthful, a kill's included, and every Swallow and drink.
  const meatKept = (r: RunResult): number =>
    r.tallies.carcassKept + r.tallies.swallowKept + r.tallies.drinkKept;
  add("Swallowing", "Swallows", "per minute", (r) => r.tallies.swallows / minutes);
  add("Swallowing", "Energy from Swallowing", "% of meat kept", (r) =>
    percent(r.tallies.swallowKept, meatKept(r)),
  );
  add("Drinking", "drinks", "per minute", (r) => r.tallies.drinks / minutes);
  add("Drinking", "Energy from drinking", "% of meat kept", (r) =>
    percent(r.tallies.drinkKept, meatKept(r)),
  );
  add("Drinking", "drunk dry", "% of Deaths", (r) => percent(r.tallies.drunkDry, deaths(r)));
  add(
    "Fertile Ground",
    "Fertile Ground left",
    "per minute",
    (r) => r.tallies.fertileGrounds / minutes,
  );
  add("Fertile Ground", "Energy faded into it", "% of Food eaten", (r) =>
    percent(r.tallies.fertileGroundEnergy, r.tallies.foodTaken),
  );
  add("Thicket", "Boid-ticks in Thicket", "% Boid-ticks", (r) =>
    percent(r.tallies.boidTicksInThicket, r.tallies.boidTicks),
  );
  add("Cruise and sprint", "Boids sprinting", "% Boid-samples", (r) =>
    sampled(r, both, "sprinting"),
  );
  add("Alarm", "Alarm", "mean", (r) => ratio(both(r.samples.alarm), both(r.samples.boids)));
  add("Hunger", "herbivore chasers fed past threshold", "% chasers", (r) =>
    percent(herbivores(r.samples.fedPastThreshold), herbivores(r.samples.chasers)),
  );
  add("Hunger", "carnivore chasers fed past threshold", "% chasers", (r) =>
    percent(carnivores(r.samples.fedPastThreshold), carnivores(r.samples.chasers)),
  );
  add("Speciation", "Speciations", "per run", (r) => r.speciations);
  return measures;
}

/** A share as a whole percentage: 0.237 is "24%". */
function percentOf(share: number): string {
  return `${Math.round(100 * share)}%`;
}

/**
 * The highest shares of what a living Species kept that it swallowed and that it drank, over the
 * runs at one rate, naming the Species and seed: what the swallower and drinker shares are set
 * against.
 */
function printFeedingShares(runs: readonly RunResult[]): void {
  const niches = runs.flatMap((run) =>
    nichesAtEnd(run.species).map((entry) => ({ seed: run.seed, ...entry })),
  );
  const highest = (share: (niche: Niche) => number): string => {
    const top = niches.reduce<(typeof niches)[number] | null>(
      (best, entry) => (best === null || share(entry.niche) > share(best.niche) ? entry : best),
      null,
    );
    // To a tenth of a percent: the shares are set by rounding the highest up.
    return top === null
      ? "none"
      : `${(100 * share(top.niche)).toFixed(1)}% (seed ${top.seed} ${top.name})`;
  };
  console.log(
    `  Highest shares a living Species kept: swallowed ${highest((n) => n.swallowedShare)}, ` +
      `drunk ${highest((n) => n.drunkShare)}`,
  );
}

/** Each activity measure: the mean over the runs, with its lowest and highest run. */
function printActivity(measures: readonly ActivityMeasure[]): void {
  console.log("Mechanism activity, mean over seeds [lowest–highest run]");
  const mechanismWidth = Math.max(...measures.map(({ mechanism }) => mechanism.length)) + 2;
  const nameWidth = Math.max(...measures.map(({ name }) => name.length)) + 2;
  for (const { mechanism, name, readings, unit } of measures) {
    const { mean, lowest, highest } = summarise(readings);
    const range = Number.isFinite(mean) ? `[${formatValue(lowest)}–${formatValue(highest)}]` : "";
    console.log(
      `  ${mechanism.padEnd(mechanismWidth)}${name.padEnd(nameWidth)}` +
        `${(Number.isFinite(mean) ? formatValue(mean) : "–").padStart(8)} ${range.padEnd(16)}${unit}`,
    );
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
    for (const trait of options.traits) {
      const cells = ticks.map((_, k) => {
        const readings = runs.flatMap((run) => {
          const reading = run.traits[k]?.[run.speciesNames.indexOf(name)]?.[trait];
          return reading ? [reading] : [];
        });
        if (readings.length === 0) return "–".padStart(READING_COLUMN);
        const mean = (i: 0 | 1): number => sum(readings.map((r) => r[i])) / readings.length;
        return formatReading([mean(0), mean(1)]).padStart(READING_COLUMN);
      });
      console.log(`${`  ${name} ${trait}`.padEnd(width)}${cells.join("")}`);
    }
  }
}

/**
 * Flags, per run and Species alive at the end, every Trait whose average is running away: the
 * printed Traits' flags first, then those of the Traits left off the printed list.
 */
function printRunaways(runs: readonly RunResult[], options: Options): void {
  const printedFirst = (runaway: Runaway): number => {
    const printed = options.traits.indexOf(runaway.trait);
    return printed === -1 ? options.traits.length + TRAIT_NAMES.indexOf(runaway.trait) : printed;
  };
  const flags = runs.flatMap((run) =>
    findRunaways(run)
      .map((runaway) => ({ runaway, species: run.speciesNames.indexOf(runaway.species) }))
      .sort((a, b) => a.species - b.species || printedFirst(a.runaway) - printedFirst(b.runaway))
      .map(
        ({ runaway: { seed, species, trait, bound, boundValue, start, mid, end } }) =>
          `  seed ${seed} ${species} ${trait} → ${bound} ${formatValue(boundValue)}: ` +
          `${formatValue(start)} → ${formatValue(mid)} → ${formatValue(end)}`,
      ),
  );
  printFlags("Runaway Traits (start → mid-run → end)", flags);
}

/** Flags every activity measure that stayed near zero in every run: its mechanism isn't in play. */
function printInertMeasures(measures: readonly ActivityMeasure[]): void {
  const flags = findInertMeasures(measures).map(({ mechanism, name, unit, readings }) => {
    const { mean, highest } = summarise(readings);
    return Number.isFinite(mean)
      ? `  ${mechanism}: ${name} ${formatValue(mean)} ${unit} (highest run ${formatValue(highest)})`
      : `  ${mechanism}: ${name}, nothing to measure in any run`;
  });
  printFlags("Mechanisms not in play (a measure near zero in every run)", flags);
}

/** A heading, then one line per flag, or "none" beside the heading if there are none. */
function printFlags(heading: string, flags: readonly string[]): void {
  console.log(`${heading}:${flags.length === 0 ? " none" : ""}`);
  for (const flag of flags) console.log(flag);
}

const options = parseOptions(process.argv.slice(2));
if ("error" in options) {
  console.error(options.error);
  process.exitCode = 1;
} else if (options.single) {
  process.stdout.write(
    JSON.stringify(runOnce(options.seeds[0] ?? 1, options.rates[0] ?? 1, options)),
  );
} else {
  const results = await runAll(options);
  printReport(results, options);
  if (printBalanceBar(results, options)) process.exitCode = 1;
}
