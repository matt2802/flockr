// The long run (spec, Success 3 and 4): runs every Landscape from its ordinary Line-up for 30
// minutes and passes when no World ever falls to 0 Boids. It prints the verdict, the fewest Boids
// each World held, and how many Species had each label at 10 and at 30 minutes, which are reported
// and don't gate. It exits non-zero on a fail.
//
//   npm run long-run
//   npm run long-run -- --landscape oasis --seeds 3,4
//
// --landscape   one Landscape (default: every Landscape)
// --seeds       Random Seeds, comma-separated (default: 1,2)
//
// Every run is independent, so runs go to separate processes and use the machine's cores.

import { fileURLToPath } from "node:url";
import type { Landscape } from "../src/core";
import { landscapesOf, numbersOf } from "./args";
import { runChildren } from "./childRuns";
// ".js" names longRun.ts: a bare "./longRun" could resolve to this script.
import { judgeLongRuns, LONG_RUN, runLong, type LongRun } from "./longRun.js";

interface Options {
  readonly landscapes: readonly Landscape[];
  readonly seeds: readonly number[];
  /** Runs the one World named by the first Landscape and seed, and writes it as JSON. */
  readonly single: boolean;
}

function parseOptions(argv: readonly string[]): Options | { readonly error: string } {
  const landscapes = landscapesOf(argv);
  if ("error" in landscapes) return landscapes;
  const seeds = numbersOf(argv, "seeds", LONG_RUN.randomSeeds);
  if ("error" in seeds) return seeds;
  return { landscapes, seeds, single: argv.includes("--single") };
}

function runAll({ landscapes, seeds }: Options): Promise<LongRun[]> {
  const argLists = landscapes.flatMap((landscape) =>
    seeds.map((seed) => ["--single", "--landscape", landscape.name, "--seeds", String(seed)]),
  );
  return runChildren(fileURLToPath(import.meta.url), argLists);
}

/** How many Species had each label at `tick`, over all the runs, the commonest first. */
function labelCounts(runs: readonly LongRun[], tick: number): string {
  const counts = new Map<string, number>();
  const readings = runs.flatMap((run) => run.labels.filter((reading) => reading.tick === tick));
  for (const label of readings.flatMap((reading) => reading.labels)) {
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts]
    .sort(([, a], [, b]) => b - a)
    .map(([label, count]) => `${label} ${count}`)
    .join(", ");
}

/** Prints what the runs found; true when the long run failed. */
function printReport(runs: readonly LongRun[]): boolean {
  const condition = judgeLongRuns(runs);
  console.log(`${condition.verdict.toUpperCase()}  ${condition.label}: ${condition.finding}`);
  const fewest = runs
    .map(({ landscape, seed, fewestBoids }) => `${landscape} ${seed} (${fewestBoids})`)
    .join(", ");
  console.log(`  fewest Boids in each World: ${fewest}`);
  for (const tick of LONG_RUN.labelTicks) {
    // Ticks in a minute at normal speed, 60 ticks a second.
    console.log(`  Species by label at ${tick / 3_600} minutes: ${labelCounts(runs, tick)}`);
  }
  return condition.verdict === "fail";
}

const options = parseOptions(process.argv.slice(2));
if ("error" in options) {
  console.error(options.error);
  process.exitCode = 1;
} else if (options.single) {
  const [landscape] = options.landscapes;
  if (landscape) {
    process.stdout.write(JSON.stringify(runLong(landscape, options.seeds[0] ?? 1)));
  }
} else {
  if (printReport(await runAll(options))) process.exitCode = 1;
}
