import { describe, expect, it } from "vitest";
import { createWorld, landscapeConditions } from "../src/core";
import { STORY_RULES } from "../src/story";
import { judgeLongRuns, LONG_RUN, runLong, type LongRun } from "../scripts/longRuns";
import { landscape } from "./seamHelpers";

const longRun = (name: string, seed: number, fewestBoids: number): LongRun => ({
  landscape: name,
  seed,
  fewestBoids,
  labels: [],
});

describe("the long run's judgement", () => {
  it("long runs that never fell to 0 Boids pass", () => {
    expect(judgeLongRuns([longRun("Oasis", 1, 40), longRun("Canyons", 2, 1)]).verdict).toBe("pass");
  });

  it("a long run that touched 0 Boids fails, and is named", () => {
    const judged = judgeLongRuns([longRun("Oasis", 1, 40), longRun("Canyons", 2, 0)]);

    expect(judged.verdict).toBe("fail");
    expect(judged.finding).toContain("Canyons 2");
    expect(judged.finding).not.toContain("Oasis");
  });

  it("no long runs are not checked", () => {
    expect(judgeLongRuns([]).verdict).toBe("not checked");
  });
});

describe("a long run", () => {
  it("counts the fewest Boids and reads each living Species' label at each label tick", () => {
    const labelTicks = [STORY_RULES.readingTicks, 2 * STORY_RULES.readingTicks];

    const run = runLong(landscape("classic"), 1, {
      ticks: 2 * STORY_RULES.readingTicks,
      labelTicks,
    });

    expect(run).toMatchObject({ landscape: "classic", seed: 1 });
    expect(run.labels.map(({ tick }) => tick)).toEqual(labelTicks);
    expect(run.labels.map(({ labels }) => labels.length)).toEqual([2, 2]);
    const world = createWorld(landscapeConditions(landscape("classic"), 1));
    const counts = [world.snapshot().boids.length];
    for (let reading = 0; reading < labelTicks.length; reading++) {
      world.advance(STORY_RULES.readingTicks);
      counts.push(world.snapshot().boids.length);
    }
    expect(run.fewestBoids).toBe(Math.min(...counts));
  });

  it("reads labels only at ticks a reading is taken at, none after the end", () => {
    for (const tick of LONG_RUN.labelTicks) {
      expect(tick % STORY_RULES.readingTicks).toBe(0);
      expect(tick).toBeLessThanOrEqual(LONG_RUN.ticks);
    }
  });
});
