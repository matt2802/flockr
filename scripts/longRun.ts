// The long run (spec, Success 3 and 4): every Landscape from its ordinary Line-up for 30 minutes,
// passing when no World ends or passes through 0 Boids. The labels its Species evolve unaided are
// reported beside it. Apart from the running and printing in longRun.mts, so that it can be tested.

import { createWorld, landscapeConditions, type Landscape } from "../src/core";
import type { Condition } from "./balanceBar";
import { followRun } from "./followRun";

export const LONG_RUN = {
  /** 30 minutes at normal speed, 60 ticks a second. */
  ticks: 108_000,
  randomSeeds: [1, 2],
  /** When the labels are read: at 10 and 30 minutes. */
  labelTicks: [36_000, 108_000],
} as const;

export interface LongRun {
  readonly landscape: string;
  readonly seed: number;
  /** The fewest Boids at any reading. */
  readonly fewestBoids: number;
  /** The label of each living Species at each of the label ticks. */
  readonly labels: readonly { readonly tick: number; readonly labels: readonly string[] }[];
}

/** One long run. The label ticks must be ticks a reading is taken at. */
export function runLong(
  landscape: Landscape,
  randomSeed: number,
  length: { readonly ticks: number; readonly labelTicks: readonly number[] } = LONG_RUN,
): LongRun {
  let fewestBoids = Infinity;
  const labels: LongRun["labels"][number][] = [];
  const world = createWorld(landscapeConditions(landscape, randomSeed));
  followRun(world, length.ticks, ({ tick, boids, species }, tracker) => {
    fewestBoids = Math.min(fewestBoids, boids.length);
    if (!length.labelTicks.includes(tick)) return;
    const stories = tracker.stories();
    labels.push({
      tick,
      labels: species.flatMap(({ id, population }) =>
        population > 0 ? (stories.get(id)?.label ?? []) : [],
      ),
    });
  });
  return { landscape: landscape.name, seed: randomSeed, fewestBoids, labels };
}

/** Whether every long run kept Boids throughout. */
export function judgeLongRuns(runs: readonly LongRun[]): Condition {
  const label = "no World falls to 0 Boids in a long run";
  if (runs.length === 0) return { label, verdict: "not checked", finding: "no runs" };
  const emptied = runs.filter(({ fewestBoids }) => fewestBoids === 0);
  return {
    label,
    verdict: emptied.length === 0 ? "pass" : "fail",
    finding:
      emptied.length === 0
        ? `all ${runs.length} Worlds kept Boids`
        : `${emptied.map(({ landscape, seed }) => `${landscape} ${seed}`).join(", ")} fell to 0 Boids`,
  };
}
