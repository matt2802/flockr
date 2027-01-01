// The viability test (spec, Success 2): a designed Species for each of the seven ways of life takes
// the place of a starting Species of its kind, and is viable when its lineage is alive at the end
// of the run with that way's label. Apart from the running and printing in viability.mts, so that
// it can be tested.

import {
  CARNIVORE_DIET_THRESHOLD,
  createWorld,
  landscapeConditions,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  type Genome,
  type InitialConditions,
  type Landscape,
  type SpeciesDefinition,
  type SpeciesSnapshot,
} from "../src/core";
import { createStoryTracker, STORY_RULES, type Niche, type SpeciesStory } from "../src/story";
import { ancestryOf, type Condition } from "./balanceBar";

export const WAYS_OF_LIFE = [
  "darter",
  "herd grazer",
  "tank grazer",
  "scavenger",
  "swallower",
  "pack hunter",
  "solo hunter",
] as const;
export type WayOfLife = (typeof WAYS_OF_LIFE)[number];

export interface WayDesign {
  readonly seed: Genome;
  /** Whether a Niche is this way of life. */
  readonly fits: (niche: Niche) => boolean;
  /** Worlds needed of 25. */
  readonly needed: number;
}

/** The Worlds a way's `needed` is counted out of: 5 Landscapes × 5 Random Seeds. */
const WORLDS = 25;

/**
 * The plain carnivore near the kill end of Feeding style: every carnivore design starts from it, so
 * that none of them drinks its living.
 */
const KILLER_SEED: Genome = { ...PLAIN_CARNIVORE_SEED, feedingStyle: 0.95 };

/** The Ratings a design sets; its Stamina Rating stays a plain Boid's. */
function ratings(
  sprintRating: number,
  sightRating: number,
  biteRating: number,
  toughnessRating: number,
): Partial<Genome> {
  return { sprintRating, sightRating, biteRating, toughnessRating };
}

export const WAY_DESIGNS: Readonly<Record<WayOfLife, WayDesign>> = {
  darter: {
    seed: {
      ...PLAIN_HERBIVORE_SEED,
      ...ratings(13, 11, 6, 7),
      size: 2.8,
      similarAttitude: -1.5,
      largerAttitude: -2.5,
      alarmResponse: 1,
      herding: 0.3,
    },
    fits: (niche) => niche.role === "grazer",
    needed: 13,
  },
  "herd grazer": {
    seed: {
      ...PLAIN_HERBIVORE_SEED,
      ...ratings(9, 9, 13, 12),
      size: 5,
      herding: 2,
      alarmResponse: 0.4,
      confidenceResponse: 0.8,
    },
    fits: (niche) => niche.role === "grazer" && niche.herding,
    needed: 12,
  },
  "tank grazer": {
    seed: { ...PLAIN_HERBIVORE_SEED, ...ratings(7, 9, 11, 14), size: 8, herding: 0.5 },
    fits: (niche) => niche.role === "grazer" && niche.size === "large",
    needed: 13,
  },
  scavenger: {
    seed: {
      ...KILLER_SEED,
      ...ratings(9, 13, 6, 10),
      size: 4,
      carcassAttitude: 3,
      smallerAttitude: 0,
      similarAttitude: 0,
      largerAttitude: -1,
    },
    fits: (niche) => niche.role === "scavenger",
    needed: 13,
  },
  swallower: {
    seed: {
      ...KILLER_SEED,
      ...ratings(9, 12, 5, 10),
      size: 10,
      smallerAttitude: 1.5,
      similarAttitude: 0,
      largerAttitude: 0,
      carcassAttitude: 0.5,
    },
    fits: (niche) => niche.role === "swallower",
    needed: 13,
  },
  "pack hunter": {
    seed: {
      ...KILLER_SEED,
      ...ratings(11, 8, 14, 10),
      size: 5,
      herding: 2.5,
      confidenceResponse: 1,
      smallerAttitude: 0.5,
      similarAttitude: 1,
      largerAttitude: 1.5,
    },
    fits: (niche) => niche.role === "pack hunter",
    needed: 12,
  },
  "solo hunter": {
    seed: KILLER_SEED,
    fits: (niche) => niche.role === "hunter",
    needed: 13,
  },
};

// Named and coloured apart from the palette a Line-up draws from.
const EXTRA_GRAZERS = { name: "Grazers", colour: "#9a9a9a", seed: PLAIN_HERBIVORE_SEED };

const isCarnivorous = (seed: Partial<Genome> | undefined): boolean =>
  (seed?.diet ?? PLAIN_HERBIVORE_SEED.diet) > CARNIVORE_DIET_THRESHOLD;

/** The id of the starting Species `way`'s design takes the place of: the one of its kind. */
function replacedId(species: readonly SpeciesDefinition[], way: WayOfLife): number {
  const carnivorous = isCarnivorous(WAY_DESIGNS[way].seed);
  return species.findIndex(({ seed }) => isCarnivorous(seed) === carnivorous);
}

/**
 * The World `landscape` lays out from `randomSeed`, with `way`'s design in place of the starting
 * Species of its kind. A tank grazer also gets plain grazers beside it, at half its count: with only
 * tanks to eat, hunters starve.
 */
export function viabilityConditions(
  landscape: Landscape,
  randomSeed: number,
  way: WayOfLife,
): InitialConditions {
  const conditions = landscapeConditions(landscape, randomSeed);
  const lineUp = conditions.species ?? [];
  const id = replacedId(lineUp, way);
  const species = lineUp.map((definition, i) =>
    i === id ? { ...definition, seed: WAY_DESIGNS[way].seed } : definition,
  );
  if (way === "tank grazer") {
    species.push({ ...EXTRA_GRAZERS, boidCount: Math.round((lineUp[id]?.boidCount ?? 0) / 2) });
  }
  return { ...conditions, species };
}

/** The Species `rootId` and every Species whose chain of parents reaches it, in the order given. */
export function lineageOf<Member extends Pick<SpeciesSnapshot, "id" | "parentSpeciesId">>(
  species: readonly Member[],
  rootId: number,
): Member[] {
  const ancestry = ancestryOf(species);
  return species.filter((entry) => ancestry(entry).some(({ id }) => id === rootId));
}

export interface ViabilityRun {
  readonly way: WayOfLife;
  readonly landscape: string;
  readonly seed: number;
  /** The designed Species or one descended from it is alive at the end, with that way's label. */
  readonly viable: boolean;
  readonly lineagePopulation: number;
  readonly lineageLabels: readonly string[];
  /** The fewest Boids at any reading. */
  readonly fewestBoids: number;
}

/** How the lineage of the designed Species `rootId` ended, and whether that makes `way` viable. */
export function judgeLineage(
  way: WayOfLife,
  species: readonly Pick<SpeciesSnapshot, "id" | "parentSpeciesId" | "population">[],
  rootId: number,
  stories: ReadonlyMap<number, Pick<SpeciesStory, "niche" | "label">>,
): Pick<ViabilityRun, "viable" | "lineagePopulation" | "lineageLabels"> {
  const living = lineageOf(species, rootId).filter(({ population }) => population > 0);
  const lived = living.flatMap(({ id }) => stories.get(id) ?? []);
  const { fits } = WAY_DESIGNS[way];
  return {
    viable: lived.some(({ niche }) => niche !== null && fits(niche)),
    lineagePopulation: living.reduce((total, { population }) => total + population, 0),
    lineageLabels: lived.map(({ label }) => label),
  };
}

export function runViability(
  landscape: Landscape,
  randomSeed: number,
  way: WayOfLife,
  ticks: number,
): ViabilityRun {
  const conditions = viabilityConditions(landscape, randomSeed, way);
  const world = createWorld(conditions);
  const tracker = createStoryTracker();
  let end = world.snapshot();
  tracker.update(end);
  let fewestBoids = end.boids.length;
  for (let tick = 0; tick < ticks;) {
    const untilReading = Math.min(STORY_RULES.readingTicks, ticks - tick);
    world.advance(untilReading);
    tick += untilReading;
    end = world.snapshot();
    tracker.update(end);
    fewestBoids = Math.min(fewestBoids, end.boids.length);
  }

  const rootId = replacedId(conditions.species ?? [], way);
  return {
    way,
    landscape: landscape.name,
    seed: randomSeed,
    ...judgeLineage(way, end.species, rootId, tracker.stories()),
    fewestBoids,
  };
}

/** One Condition per way that was run, in WAYS_OF_LIFE order. */
export function judgeViability(runs: readonly ViabilityRun[]): readonly Condition[] {
  return WAYS_OF_LIFE.flatMap((way) => {
    const ofWay = runs.filter((run) => run.way === way);
    if (ofWay.length === 0) return [];
    // Fewer runs than the 25 need the same share of them.
    const needed = Math.ceil((ofWay.length * WAY_DESIGNS[way].needed) / WORLDS);
    const viable = ofWay.filter((run) => run.viable).length;
    return {
      label: `${way} viable in at least ${needed} of ${ofWay.length} Worlds`,
      verdict: viable >= needed ? "pass" : "fail",
      finding: `viable in ${viable} of ${ofWay.length}`,
    };
  });
}
