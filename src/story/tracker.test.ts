import { describe, expect, it } from "vitest";
import {
  createWorld,
  PLAIN_HERBIVORE_SEED,
  landscapeConditions,
  landscapeNamed,
  type Diet,
  type MeatTally,
  type WorldSnapshot,
} from "../core";
import { NICHE_RULES } from "./niches";
import { STORY_RULES, createStoryTracker, type SpeciesStory, type StoryTracker } from "./tracker";

/** One Species as a test snapshot shows it: `foodKept` and `meat` are totals since tick 0. */
interface GivenSpecies {
  readonly population?: number;
  readonly diet?: Diet;
  readonly mass?: number;
  readonly herding?: number;
  /** Its average sprint Rating; every other average Trait is a plain Boid's. */
  readonly sprintRating?: number;
  /** Its Boids all stand in one spot, rather than out of one another's herding range. */
  readonly together?: boolean;
  readonly foodKept?: number;
  readonly meat?: readonly (Partial<MeatTally> & Pick<MeatTally, "speciesId">)[];
}

const SPACING = NICHE_RULES.herdingRange * 2;
const WORLD_SIZE = SPACING * 200;

/** A snapshot of the World at `tick`, holding only what the tracker reads; Species ids are their places. */
function snapshotAt(tick: number, ...given: readonly GivenSpecies[]): WorldSnapshot {
  return {
    tick,
    width: WORLD_SIZE,
    height: WORLD_SIZE,
    wraparound: false,
    boids: given.flatMap(({ population = 1, together = false }, speciesId) =>
      Array.from({ length: population }, (_, i) => ({
        speciesId,
        x: together ? 0 : i * SPACING,
        y: speciesId * SPACING,
      })),
    ),
    species: given.map((species, id) => {
      const { population = 1, mass = 1, herding = 1, sprintRating = 10 } = species;
      return {
        id,
        seed: { diet: species.diet ?? "herbivore" },
        population,
        averageTraits: population > 0 ? { ...PLAIN_HERBIVORE_SEED, herding, sprintRating } : null,
        averages: population > 0 ? { mass } : null,
      };
    }),
    tallies: {
      foodWeb: given.map(({ foodKept = 0, meat = [] }, speciesId) => ({
        speciesId,
        foodKept,
        meat: meat.map((eaten) => ({
          killKept: 0,
          carcassKept: 0,
          swallowKept: 0,
          kills: 0,
          packKills: 0,
          ...eaten,
        })),
      })),
    },
  } as unknown as WorldSnapshot;
}

function trackerFed(...snapshots: readonly WorldSnapshot[]): StoryTracker {
  const tracker = createStoryTracker();
  for (const snapshot of snapshots) tracker.update(snapshot);
  return tracker;
}

function storyOf(tracker: StoryTracker, speciesId: number): SpeciesStory {
  const story = tracker.stories().get(speciesId);
  if (story === undefined) throw new Error(`Species ${speciesId} has no story`);
  return story;
}

const { readingTicks, trendTicks } = STORY_RULES;
const { windowTicks } = NICHE_RULES;

describe("the story tracker", () => {
  it("reads at most every 300 ticks", () => {
    const tracker = trackerFed(snapshotAt(0, {}));
    const first = tracker.stories();

    tracker.update(snapshotAt(299, { foodKept: 1 }));
    expect(tracker.stories()).toBe(first);

    tracker.update(snapshotAt(300, { foodKept: 1 }));
    expect(tracker.stories()).not.toBe(first);
    expect(storyOf(tracker, 0).label).toBe("grazer");
  });

  it("reads at once when a Species with Boids has no story yet", () => {
    const tracker = trackerFed(snapshotAt(0, {}), snapshotAt(300, {}));
    const before = tracker.stories();

    // Created but not Spawned, it has nothing to read.
    tracker.update(snapshotAt(330, {}, { population: 0 }));
    expect(tracker.stories()).toBe(before);
    expect(tracker.stories().has(1)).toBe(false);

    tracker.update(snapshotAt(360, {}, { population: 5 }));
    expect(storyOf(tracker, 1).label).toBe("likely grazer");
  });

  it("reads at once when a Species is Spawned again", () => {
    const tracker = trackerFed(
      snapshotAt(0, { herding: 1 }),
      snapshotAt(300, { population: 0 }),
      snapshotAt(330, { herding: 3 }),
    );

    expect(storyOf(tracker, 0).traits.herding).toBe(3);
  });

  it("does nothing at a tick it has already read", () => {
    const tracker = trackerFed(snapshotAt(0, {}));
    const before = tracker.stories();
    tracker.update(snapshotAt(0, {}, {}));
    expect(tracker.stories()).toBe(before);
  });

  it("judges only the last 7,200 ticks", () => {
    const tracker = createStoryTracker();
    for (let tick = 0; tick <= 2 * windowTicks; tick += readingTicks) {
      const killKept = Math.max(0, tick - windowTicks);
      tracker.update(
        snapshotAt(
          tick,
          {
            foodKept: Math.min(tick, windowTicks) * 10,
            meat: [{ speciesId: 1, killKept, kills: killKept }],
          },
          {},
        ),
      );
    }

    expect(storyOf(tracker, 0).niche?.role).toBe("solo hunter");
    expect(storyOf(tracker, 0).foodShares?.food).toBe(0);
  });

  it("starts from the latest reading at least 7,200 ticks back when readings fall unevenly", () => {
    const tracker = trackerFed(
      snapshotAt(0, {}, {}),
      snapshotAt(1_000, { foodKept: 100 }, {}),
      snapshotAt(1_700, { foodKept: 100, meat: [{ speciesId: 1, carcassKept: 30 }] }, {}),
      snapshotAt(
        1_000 + windowTicks + 500,
        { foodKept: 110, meat: [{ speciesId: 1, carcassKept: 30 }] },
        {},
      ),
    );

    expect(storyOf(tracker, 0).foodShares).toMatchObject({ food: 0.25, carcasses: 0.75 });
  });

  it("reaches back to the start in a young World", () => {
    const tracker = trackerFed(
      snapshotAt(0, {}, {}),
      snapshotAt(300, { foodKept: 60 }, {}),
      snapshotAt(600, { foodKept: 60, meat: [{ speciesId: 1, carcassKept: 40 }] }, {}),
    );

    expect(storyOf(tracker, 0).label).toBe("grazer");
    expect(storyOf(tracker, 0).foodShares?.food).toBe(0.6);
  });

  it("guesses from Diet before a first meal", () => {
    const tracker = trackerFed(snapshotAt(0, { diet: "herbivore" }, { diet: "carnivore" }));

    expect(storyOf(tracker, 0)).toMatchObject({
      label: "likely grazer",
      niche: null,
      foodShares: null,
    });
    expect(storyOf(tracker, 1)).toMatchObject({
      label: "likely meat eater",
      niche: null,
      foodShares: null,
    });
  });

  it("keeps the last Niche when a Species stops eating", () => {
    const eaten = { foodKept: 10, meat: [{ speciesId: 1, killKept: 90, kills: 9 }] };
    const tracker = trackerFed(
      snapshotAt(0, {}, {}),
      snapshotAt(300, eaten, {}),
      snapshotAt(300 + windowTicks, eaten, {}),
      snapshotAt(600 + windowTicks, eaten, {}),
    );

    expect(storyOf(tracker, 0).label).toBe("solo hunter");
    expect(storyOf(tracker, 0).niche?.role).toBe("solo hunter");
    expect(storyOf(tracker, 0).foodShares?.kills).toBe(0.9);
    expect(storyOf(tracker, 0).hunts).toEqual([]);
  });

  it("hunts what gave it at least 5% of its Energy, from live Boids", () => {
    const tracker = trackerFed(
      snapshotAt(0, {}, {}, {}, {}, {}),
      snapshotAt(
        300,
        {
          foodKept: 401,
          meat: [
            { speciesId: 1, killKept: 30, swallowKept: 20 },
            { speciesId: 2, killKept: 49 },
            { speciesId: 3, carcassKept: 500 },
          ],
        },
        {},
        {},
        {},
        // Bites back and kills, but eats none of it.
        { foodKept: 100, meat: [{ speciesId: 0, kills: 5 }] },
      ),
    );

    expect(storyOf(tracker, 0).hunts).toEqual([1]);
    expect(storyOf(tracker, 1).huntedBy).toEqual([0]);
    expect(storyOf(tracker, 2).huntedBy).toEqual([]);
    expect(storyOf(tracker, 3).huntedBy).toEqual([]);
    expect(storyOf(tracker, 4).hunts).toEqual([]);
    expect(storyOf(tracker, 0).huntedBy).toEqual([]);
  });

  it("judges hunting by the last 7,200 ticks alone", () => {
    const once = { speciesId: 1, killKept: 1_000, kills: 10 };
    const tracker = trackerFed(
      snapshotAt(0, {}, {}, {}),
      snapshotAt(300, { meat: [once] }, {}, {}),
      snapshotAt(
        300 + windowTicks,
        { meat: [once, { speciesId: 2, killKept: 10, kills: 1 }] },
        {},
        {},
      ),
    );

    expect(storyOf(tracker, 0).hunts).toEqual([2]);
    expect(storyOf(tracker, 1).huntedBy).toEqual([]);
  });

  it("lists prey and hunters by Energy, the most first", () => {
    const tracker = trackerFed(
      snapshotAt(0, {}, {}, {}, {}),
      snapshotAt(
        300,
        {
          meat: [
            { speciesId: 1, killKept: 20 },
            { speciesId: 2, killKept: 30 },
            { speciesId: 3, swallowKept: 50 },
          ],
        },
        // A larger share of its Energy than Species 0's, but less Energy.
        { meat: [{ speciesId: 3, killKept: 10 }] },
        { meat: [{ speciesId: 3, swallowKept: 80 }] },
        {},
      ),
    );

    expect(storyOf(tracker, 0).hunts).toEqual([3, 2, 1]);
    expect(storyOf(tracker, 3).huntedBy).toEqual([2, 0, 1]);
  });

  it("leaves Extinct Species out of a living Species' hunters and prey", () => {
    const eater = { meat: [{ speciesId: 1, killKept: 50 }] };
    const hunted = { foodKept: 10, meat: [{ speciesId: 2, killKept: 50 }] };
    const tracker = trackerFed(
      snapshotAt(0, {}, {}, {}),
      snapshotAt(300, eater, hunted, {}),
      snapshotAt(600, eater, { ...hunted, population: 0 }, {}),
    );

    expect(storyOf(tracker, 0).hunts).toEqual([]);
    expect(storyOf(tracker, 2).huntedBy).toEqual([]);
  });

  it("an Extinct Species keeps its last story", () => {
    const eater = { meat: [{ speciesId: 1, killKept: 50 }] };
    const hunted = { mass: 3, meat: [{ speciesId: 2, killKept: 50 }] };
    const tracker = trackerFed(snapshotAt(0, {}, {}, {}), snapshotAt(300, eater, hunted, {}));
    const last = storyOf(tracker, 1);
    expect(last).toMatchObject({ label: "large solo hunter", hunts: [2], huntedBy: [0] });

    tracker.update(snapshotAt(600, eater, { ...hunted, population: 0 }, {}));
    tracker.update(snapshotAt(900 + windowTicks, eater, { ...hunted, population: 0 }, {}));

    expect(storyOf(tracker, 1)).toEqual(last);
  });

  it("a Species Spawned again is read afresh", () => {
    const tracker = trackerFed(
      snapshotAt(0, { population: 100, herding: 1 }),
      snapshotAt(300, { population: 50, herding: 1 }),
      snapshotAt(600, { population: 0 }),
      snapshotAt(900, { population: 10, herding: 3 }),
    );
    // Its trend is measured from the new Boids, not from those that died out.
    expect(storyOf(tracker, 0).trend).toBe("steady");
    expect(storyOf(tracker, 0).traits.herding).toBe(3);

    tracker.update(snapshotAt(1_200, { population: 20, herding: 4 }));
    expect(storyOf(tracker, 0).trend).toBe("growing");
    expect(storyOf(tracker, 0).traits.herding).toBe(4);
  });

  it("a Species whose Mass goes back and forth over a cut-off keeps its label", () => {
    const labelsAt = (...masses: readonly number[]) => {
      const tracker = trackerFed(snapshotAt(0, {}));
      return masses.map((mass, i) => {
        tracker.update(snapshotAt((i + 1) * readingTicks, { foodKept: 1, mass }));
        return storyOf(tracker, 0).label;
      });
    };

    expect(labelsAt(1.95, 2.05, 1.95, 2.05)).toEqual(Array(4).fill("grazer"));
    expect(labelsAt(2.05, 1.95, 2.05, 1.95)).toEqual(Array(4).fill("large grazer"));
    expect(labelsAt(1.95, 2.05, 2.3, 1.95)).toEqual([
      "grazer",
      "grazer",
      "large grazer",
      "large grazer",
    ]);
  });

  it("a Species Spawned again holds nothing of the label it had before", () => {
    const large = { foodKept: 1, mass: 3 };
    const tracker = trackerFed(
      snapshotAt(0, {}),
      snapshotAt(300, large),
      snapshotAt(600, { ...large, population: 0 }),
      snapshotAt(900, { ...large, mass: 1.95 }),
    );

    expect(storyOf(tracker, 0).label).toBe("grazer");
  });

  it("a Species Spawned again keeps its last Niche until it eats, and is then read afresh", () => {
    const large = { foodKept: 1, mass: 3 };
    const respawned = 600 + windowTicks;
    const tracker = trackerFed(
      snapshotAt(0, {}),
      snapshotAt(300, large),
      snapshotAt(600, { ...large, population: 0 }),
      snapshotAt(respawned, { ...large, mass: 1.95 }),
    );
    expect(storyOf(tracker, 0).label).toBe("large grazer");

    tracker.update(snapshotAt(respawned + 300, { foodKept: 2, mass: 1.95 }));
    expect(storyOf(tracker, 0).label).toBe("grazer");
  });

  it("reads herding from a Species' new Boids alone once it is Spawned again", () => {
    const together = { population: 4, together: true, foodKept: 1 };
    const tracker = trackerFed(
      snapshotAt(0, { ...together, foodKept: 0 }),
      snapshotAt(300, together),
      snapshotAt(600, { ...together, population: 0 }),
      snapshotAt(900, { ...together, together: false }),
    );

    expect(storyOf(tracker, 0).niche?.closeness).toBe(0);
    expect(storyOf(tracker, 0).label).toBe("grazer");
  });

  it("calls a trend at a tenth in thirty seconds", () => {
    const trendTo = (population: number) =>
      storyOf(
        trackerFed(
          // Before the thirty seconds, so not compared with.
          snapshotAt(0, { population: 10 }),
          snapshotAt(300, { population: 100 }),
          snapshotAt(600, { population: 10 }),
          snapshotAt(300 + trendTicks, { population }),
        ),
        0,
      ).trend;
    expect(trendTo(110)).toBe("growing");
    expect(trendTo(90)).toBe("shrinking");
    expect(trendTo(109)).toBe("steady");
    expect(trendTo(91)).toBe("steady");

    const young = trackerFed(
      snapshotAt(0, {}),
      snapshotAt(300, {}, { population: 100 }),
      snapshotAt(600, {}, { population: 105 }),
      snapshotAt(900, {}, { population: 110 }),
    );
    expect(storyOf(young, 1).trend).toBe("growing");
  });

  it("reads herding over the last 7,200 ticks", () => {
    const apart = { population: 4, foodKept: 1 };
    const together = { ...apart, together: true };
    const start = { ...together, foodKept: 0 };

    // Each of 4 Boids in one spot has 3 others near it, and each Boid apart has none.
    const lately = trackerFed(
      snapshotAt(0, { ...apart, foodKept: 0 }),
      snapshotAt(300, apart),
      snapshotAt(600, together),
    );
    expect(storyOf(lately, 0).niche?.closeness).toBe(1);
    expect(storyOf(lately, 0).label).toBe("grazer");

    const mostly = trackerFed(
      snapshotAt(0, start),
      snapshotAt(300, together),
      snapshotAt(600, apart),
    );
    expect(storyOf(mostly, 0).niche?.closeness).toBe(2);
    expect(storyOf(mostly, 0).label).toBe("herd grazer");

    const founded = trackerFed(
      snapshotAt(0, {}),
      snapshotAt(300, {}, start),
      snapshotAt(600, {}, together),
    );
    expect(storyOf(founded, 1).niche?.closeness).toBe(3);
  });

  it("reads a darter from the bars of the average Traits at the latest reading", () => {
    const tracker = trackerFed(
      snapshotAt(0, {}),
      snapshotAt(300, { foodKept: 1, sprintRating: 14 }),
    );

    expect(storyOf(tracker, 0).label).toBe("darter");
  });

  it("reads size from the averages at the latest reading", () => {
    const meat = [{ speciesId: 1, killKept: 10, kills: 1 }];
    const tracker = trackerFed(snapshotAt(0, {}, {}), snapshotAt(300, { meat, mass: 3 }, {}));

    expect(storyOf(tracker, 0).label).toBe("large solo hunter");
  });

  it("labels every living Species of a real World", () => {
    const classic = landscapeNamed("classic");
    if (classic === undefined) throw new Error("no Classic Landscape");
    const world = createWorld(landscapeConditions(classic, 1));
    const tracker = trackerFed(world.snapshot());
    for (let tick = 0; tick < 1_200; tick += readingTicks) {
      world.advance(readingTicks);
      tracker.update(world.snapshot());
    }

    const living = world.snapshot().species.filter((species) => species.population > 0);
    expect(living.length).toBeGreaterThan(0);
    for (const { id } of living) expect(storyOf(tracker, id).label).not.toBe("");
    expect([...tracker.stories().values()].some((story) => story.niche !== null)).toBe(true);
  });
});
