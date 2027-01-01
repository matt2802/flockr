// The viability test (spec, Success 2 and 4): for each of the seven ways of life, a designed Species
// takes the place of a starting Species of its kind on every Landscape and Random Seed, and the way
// passes when enough of those Worlds end with its lineage alive and labelled as that way. It prints,
// per way, the verdict, the count per Landscape, the labels lineages ended with, and the Worlds that
// emptied or fell below 20 Boids, which are reported and don't gate. It exits non-zero on a fail.
//
//   npm run viability
//   npm run viability -- --ways "herd grazer,darter" --landscape oasis --seeds 6,7,8,9,10
//
// --ways        the ways of life to run, comma-separated (default: all seven)
// --landscape   one Landscape (default: every Landscape)
// --seeds       Random Seeds, comma-separated (default: the Balance Bar's)
// --ticks       how long each run lasts (default: the Balance Bar's ten minutes)
//
// Every run is independent, so runs go to separate processes and use the machine's cores.

import { fileURLToPath } from "node:url";
import { landscapeNamed, LANDSCAPES, type Landscape } from "../src/core";
import { BALANCE_BAR } from "./balanceBar";
import { runChildren } from "./childRuns";
import {
  judgeViability,
  runViability,
  WAYS_OF_LIFE,
  type ViabilityRun,
  type WayOfLife,
} from "./waysOfLife";

/** A World with fewer Boids than this at any reading is reported (spec, Success 4). */
const FEW_BOIDS = 20;

interface Options {
  readonly ways: readonly WayOfLife[];
  readonly landscapes: readonly Landscape[];
  readonly seeds: readonly number[];
  readonly ticks: number;
  /** Runs the one World named by the first way, Landscape and seed, and writes it as JSON. */
  readonly single: boolean;
}

function parseOptions(argv: readonly string[]): Options | { readonly error: string } {
  const value = (name: string): string | undefined => {
    const index = argv.indexOf(`--${name}`);
    return index === -1 ? undefined : argv[index + 1];
  };

  const asked = value("ways")?.split(",");
  const unknownWay = asked?.find((name) => !(WAYS_OF_LIFE as readonly string[]).includes(name));
  if (unknownWay !== undefined) {
    return {
      error: `No way of life is called "${unknownWay}". Ways: ${WAYS_OF_LIFE.join(", ")}.`,
    };
  }

  const name = value("landscape");
  const landscape = name === undefined ? undefined : landscapeNamed(name);
  if (name !== undefined && landscape === undefined) {
    const names = LANDSCAPES.map((known) => known.name).join(", ");
    return { error: `No Landscape is called "${name}". Landscapes: ${names}.` };
  }

  return {
    ways: WAYS_OF_LIFE.filter((way) => asked?.includes(way) ?? true),
    landscapes: landscape === undefined ? LANDSCAPES : [landscape],
    seeds: value("seeds")?.split(",").map(Number) ?? BALANCE_BAR.randomSeeds,
    ticks: Number(value("ticks") ?? BALANCE_BAR.ticks),
    single: argv.includes("--single"),
  };
}

function runAll({ ways, landscapes, seeds, ticks }: Options): Promise<ViabilityRun[]> {
  const argLists = ways.flatMap((way) =>
    landscapes.flatMap((landscape) =>
      seeds.map((seed) => [
        "--single",
        ...["--ways", way, "--landscape", landscape.name],
        ...["--seeds", String(seed), "--ticks", String(ticks)],
      ]),
    ),
  );
  return runChildren(fileURLToPath(import.meta.url), argLists);
}

/** How many Worlds each label ended in, the commonest first. */
function labelCounts(runs: readonly ViabilityRun[]): string {
  const counts = new Map<string, number>();
  for (const { lineageLabels } of runs) {
    // A lineage with two Species of one label counts that World once.
    const labels = lineageLabels.length === 0 ? ["lineage died out"] : new Set(lineageLabels);
    for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts]
    .sort(([, a], [, b]) => b - a)
    .map(([label, count]) => `${label} ${count}`)
    .join(", ");
}

/** The Worlds among `runs` whose Boids fell low, or "none". */
function worldsNamed(runs: readonly ViabilityRun[]): string {
  if (runs.length === 0) return "none";
  return runs
    .map(({ landscape, seed, fewestBoids }) => `${landscape} ${seed} (${fewestBoids})`)
    .join(", ");
}

/** Prints what each way's runs found; true when a way failed. */
function printReport(runs: readonly ViabilityRun[], { landscapes }: Options): boolean {
  const conditions = judgeViability(runs);
  const ways = WAYS_OF_LIFE.filter((way) => runs.some((run) => run.way === way));
  ways.forEach((way, i) => {
    const ofWay = runs.filter((run) => run.way === way);
    const condition = conditions[i];
    const perLandscape = landscapes.map(({ name, label }) => {
      const here = ofWay.filter((run) => run.landscape === name);
      return `${label} ${here.filter((run) => run.viable).length}/${here.length}`;
    });
    const emptied = ofWay.filter((run) => run.fewestBoids === 0);
    const low = ofWay.filter((run) => run.fewestBoids > 0 && run.fewestBoids < FEW_BOIDS);
    console.log(
      [
        `${condition?.verdict.toUpperCase()}  ${condition?.label}: ${condition?.finding}`,
        `  per Landscape: ${perLandscape.join(", ")}`,
        `  lineages ended as (Worlds): ${labelCounts(ofWay)}`,
        `  Worlds that emptied: ${worldsNamed(emptied)}`,
        `  Worlds that fell below ${FEW_BOIDS} Boids (fewest): ${worldsNamed(low)}`,
      ].join("\n"),
    );
  });
  return conditions.some((condition) => condition.verdict === "fail");
}

const options = parseOptions(process.argv.slice(2));
if ("error" in options) {
  console.error(options.error);
  process.exitCode = 1;
} else if (options.single) {
  const [way = "darter"] = options.ways;
  const [landscape] = options.landscapes;
  if (landscape) {
    const run = runViability(landscape, options.seeds[0] ?? 1, way, options.ticks);
    process.stdout.write(JSON.stringify(run));
  }
} else {
  if (printReport(await runAll(options), options)) process.exitCode = 1;
}
