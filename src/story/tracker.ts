// Each Species' story over the last two minutes, from the snapshots of one World (ADR 0014).

import { CARNIVORE_DIET_THRESHOLD, type Genome, type Tallies, type WorldSnapshot } from "../core";
import { closenessOf } from "./closeness";
import {
  NICHE_RULES,
  energyKeptOf,
  foodSharesOf,
  nicheOf,
  recentFoodWebOf,
  type FoodSource,
  type Niche,
  type RecentFoodWeb,
} from "./niches";

/** When the tracker reads, and the cut-offs of hunting and of a trend. */
export const STORY_RULES = {
  /** The ticks from one reading to the next: five seconds at normal speed. */
  readingTicks: 300,
  /** The share of its Energy a Species gains from another's live Boids at or above which it hunts it. */
  huntShare: 0.05,
  /** How far back a trend compares the population with: thirty seconds at normal speed. */
  trendTicks: 1_800,
  /** The share the population moves by, at or above which it is growing or shrinking. */
  trendShare: 0.1,
} as const;

export interface SpeciesStory {
  readonly speciesId: number;
  /** Null until the Species has eaten. When it stops eating, it keeps its last. */
  readonly niche: Niche | null;
  /** The Niche's label, or a guess from Diet: "likely grazer" or "likely meat eater". */
  readonly label: string;
  /** The shares its Niche was read from; null until it has eaten. */
  readonly foodShares: Readonly<Record<FoodSource, number>> | null;
  /** Species ids, the most Energy first. */
  readonly hunts: readonly number[];
  readonly huntedBy: readonly number[];
  readonly trend: "growing" | "shrinking" | "steady";
  /** Its average Traits at the latest reading it had Boids. */
  readonly traits: Genome;
}

/** Follows one World, from the snapshots it is given in the order of their ticks. */
export interface StoryTracker {
  /**
   * Takes a reading if one is due: often enough, or at once for a living Species that had no Boids
   * at the latest one, being new or Spawned again. A Species that goes Extinct and is Spawned again
   * between two readings is read as if it had lived on.
   */
  update(snapshot: WorldSnapshot): void;
  /**
   * Each Species' story by id, an Extinct one's from when it last had Boids. The same object until
   * the next reading. Species that have never had Boids are absent.
   */
  stories(): ReadonlyMap<number, SpeciesStory>;
}

/** What the tracker keeps of one snapshot. */
interface Reading {
  readonly tick: number;
  readonly tallies: Tallies;
  /** By Species id, only those with Boids. */
  readonly living: ReadonlyMap<number, { readonly population: number; readonly closeness: number }>;
}

/** One Species hunting another, and the Energy it gained from its live Boids. */
interface Hunt {
  readonly hunter: number;
  readonly prey: number;
  readonly kept: number;
}

export function createStoryTracker(): StoryTracker {
  /** The first is where the recent stretch starts. */
  let readings: readonly Reading[] = [];
  let stories: ReadonlyMap<number, SpeciesStory> = new Map();
  /** The Niches read of the Species with Boids at the latest reading, none from before they were last Extinct. */
  let niches: ReadonlyMap<number, Niche> = new Map();

  function isDue({ tick, species }: WorldSnapshot): boolean {
    const latest = readings.at(-1);
    if (latest === undefined || tick - latest.tick >= STORY_RULES.readingTicks) return true;
    return (
      tick > latest.tick &&
      species.some(({ id, population }) => population > 0 && !latest.living.has(id))
    );
  }

  return {
    update(snapshot) {
      if (!isDue(snapshot)) return;
      const latest = readingOf(snapshot);
      readings = since([...readings, latest], latest.tick - NICHE_RULES.windowTicks);
      const start = readings[0]?.tallies ?? latest.tallies;
      const recent = recentFoodWebOf(start, latest.tallies);
      niches = livingNiches(snapshot, readings, recent, niches);
      stories = new Map([
        ...stories,
        ...livingStories(snapshot, readings, start, recent, niches, stories),
      ]);
    },
    stories: () => stories,
  };
}

function readingOf(snapshot: WorldSnapshot): Reading {
  const closeness = closenessOf(snapshot, NICHE_RULES.herdingRange);
  return {
    tick: snapshot.tick,
    tallies: snapshot.tallies,
    living: new Map(
      snapshot.species
        .filter(({ population }) => population > 0)
        .map(({ id, population }) => [id, { population, closeness: closeness.get(id) ?? 0 }]),
    ),
  };
}

/** The readings from the latest one at or before `tick` on, or all of them when none is that old. */
function since(readings: readonly Reading[], tick: number): readonly Reading[] {
  return readings.filter((_, i) => {
    const next = readings[i + 1];
    return next === undefined || next.tick > tick;
  });
}

/**
 * The Niches of the Species with Boids in `snapshot`, the latest of `readings`, each holding to its
 * Niche at the reading before, in `held`. Leaving the others out is what starts a Species afresh
 * when it is Spawned again.
 */
function livingNiches(
  snapshot: WorldSnapshot,
  readings: readonly Reading[],
  recent: ReadonlyMap<number, RecentFoodWeb>,
  held: ReadonlyMap<number, Niche>,
): Map<number, Niche> {
  const niches = new Map<number, Niche>();
  for (const { id, averageTraits, averages } of snapshot.species) {
    const ate = recent.get(id);
    // The averages are null only for a Species with no Boids.
    if (averageTraits === null || averages === null || ate === undefined) continue;
    const before = held.get(id) ?? null;
    const { cruiseSpeed, staminaRating } = averageTraits;
    const closeness = averageCloseness(readings, id);
    const read = nicheOf(
      ate,
      { mass: averages.mass, closeness, cruiseSpeed, staminaRating },
      before,
    );
    const niche = read ?? before;
    if (niche !== null) niches.set(id, niche);
  }
  return niches;
}

/**
 * The stories of the Species with Boids in `snapshot`, the latest of `readings`, whose recent stretch
 * starts at the Tallies `start`.
 */
function livingStories(
  snapshot: WorldSnapshot,
  readings: readonly Reading[],
  start: Tallies,
  recent: ReadonlyMap<number, RecentFoodWeb>,
  niches: ReadonlyMap<number, Niche>,
  previous: ReadonlyMap<number, SpeciesStory>,
): Map<number, SpeciesStory> {
  const living = readings.at(-1)?.living;
  const hunts = huntsBetween(start, snapshot.tallies, recent).filter(
    ({ hunter, prey }) => living?.has(hunter) && living.has(prey),
  );

  const stories = new Map<number, SpeciesStory>();
  for (const { id, averageTraits } of snapshot.species) {
    // Null only for a Species with no Boids.
    if (averageTraits === null) continue;
    const ate = recent.get(id);
    const before = previous.get(id);
    const niche = niches.get(id) ?? before?.niche ?? null;
    stories.set(id, {
      speciesId: id,
      niche,
      label: niche?.label ?? guessFrom(averageTraits.diet),
      foodShares: (ate && foodSharesOf(ate)) ?? before?.foodShares ?? null,
      hunts: hunts.filter(({ hunter }) => hunter === id).map(({ prey }) => prey),
      huntedBy: hunts.filter(({ prey }) => prey === id).map(({ hunter }) => hunter),
      trend: trendOf(readings, id),
      traits: averageTraits,
    });
  }
  return stories;
}

function guessFrom(diet: number): string {
  return diet > CARNIVORE_DIET_THRESHOLD ? "likely meat eater" : "likely grazer";
}

/** The readings since Species `id` was founded or last Spawned after Extinction. */
function readingsAlive(readings: readonly Reading[], id: number): readonly Reading[] {
  const lastWithout = readings.map(({ living }) => living.has(id)).lastIndexOf(false);
  return readings.slice(lastWithout + 1);
}

/** Closeness averaged over the readings of the Boids Species `id` has now. */
function averageCloseness(readings: readonly Reading[], id: number): number {
  const values = readingsAlive(readings, id).flatMap(
    ({ living }) => living.get(id)?.closeness ?? [],
  );
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
}

/**
 * Compares Species `id`'s population with the one `trendTicks` ago, or with the first since it was
 * founded or Spawned again.
 */
function trendOf(readings: readonly Reading[], id: number): SpeciesStory["trend"] {
  const alive = readingsAlive(readings, id);
  const now = alive.at(-1);
  if (now === undefined) return "steady";
  const then = since(alive, now.tick - STORY_RULES.trendTicks)[0];
  const populationNow = now.living.get(id)?.population ?? 0;
  const populationThen = then?.living.get(id)?.population ?? populationNow;
  const change = (populationNow - populationThen) / populationThen;
  if (change >= STORY_RULES.trendShare) return "growing";
  return change <= -STORY_RULES.trendShare ? "shrinking" : "steady";
}

/** Who hunted whom between two Tallies, by the Energy the hunter gained, the most first. */
function huntsBetween(
  start: Tallies,
  end: Tallies,
  recent: ReadonlyMap<number, RecentFoodWeb>,
): Hunt[] {
  const keptBefore = new Map(
    start.foodWeb.map(({ speciesId, meat }) => [
      speciesId,
      new Map(meat.map((eaten) => [eaten.speciesId, keptFromLiveBoids(eaten)])),
    ]),
  );
  const hunts: Hunt[] = [];
  for (const { speciesId: hunter, meat } of end.foodWeb) {
    const ate = recent.get(hunter);
    const keptInAll = ate === undefined ? 0 : energyKeptOf(ate);
    if (keptInAll <= 0) continue;
    for (const eaten of meat) {
      const prey = eaten.speciesId;
      const kept = keptFromLiveBoids(eaten) - (keptBefore.get(hunter)?.get(prey) ?? 0);
      if (kept / keptInAll >= STORY_RULES.huntShare) hunts.push({ hunter, prey, kept });
    }
  }
  return hunts.sort((a, b) => b.kept - a.kept);
}

function keptFromLiveBoids(eaten: Tallies["foodWeb"][number]["meat"][number]): number {
  return eaten.killKept + eaten.swallowKept + eaten.drinkKept;
}
