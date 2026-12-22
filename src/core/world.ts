import { createTallies, tallySnapshotOf, type Tallies } from "./tallies";
import { addBoid, countPopulations, createBoidBuffers, keepBoids, type BoidBuffers } from "./boids";
import { biteBoids, CONTACT_CELL_SIZE, createBiteLedger } from "./bites";
import { createWorldBounds } from "./bounds";
import { CARCASS_SOURCE, createCarcassSupply, fadeCarcasses, indexCarcasses } from "./carcasses";
import { spendEnergy, reproduceBoids } from "./energy";
import { changeEnvironment, type Environment } from "./environment";
import {
  createFoodSupply,
  FOOD_SOURCE,
  eraseFoodPatches,
  fillFoodPatch,
  indexFood,
  paintFoodPatch,
  regrowFood,
  type FoodGround,
  type FoodPatch,
} from "./food";
import { constrainGenome, readGenome, TRAIT_COUNT, type Genome } from "./genome";
import { clamp, TWO_PI, type Disc } from "./geometry";
import { digest } from "./gut";
import { eatKills } from "./kills";
import { energyCapacityOf, gutCapacityOf, maxHealthOf } from "./mass";
import { eat, isSated } from "./eating";
import { createNeighbourGrid } from "./neighbourGrid";
import {
  isFree,
  moveBoidsOutOfObstacles,
  nearestFreePoint,
  removeObstacles,
  type Obstacle,
} from "./obstacles";
import { createRandom } from "./random";
import { SIGHT_CELL_SIZE } from "./sight";
import {
  averageSpeciesTraits,
  createSpeciesAverages,
  divergenceOf,
  foundingColour,
  foundingName,
} from "./speciation";
import { moveBoids, steerBoids, type PlayerState } from "./steering";
import {
  averageTraitsOf,
  createTraitStatistics,
  gatherAverages,
  gatherTraits,
  resetTraitStatistics,
  speciesAveragesOf,
  traitSpreadOf,
  type SpeciesAverages,
} from "./traitStatistics";
import { DEFAULT_ENVIRONMENT, DEFAULT_SEED, DEFAULT_SPECIES, MAX_LIVING_SPECIES } from "./tunables";

export type { Obstacle } from "./obstacles";
export type { SpeciesAverages } from "./traitStatistics";

export interface InitialConditions {
  /** Seeds the World's random generator; the same value replays the same World. */
  readonly randomSeed: number;
  readonly width: number;
  readonly height: number;
  /**
   * The Species the World starts with, given ids 0, 1, 2… in order. Without this the World starts
   * with one default Species.
   */
  readonly species?: readonly SpeciesDefinition[];
  /**
   * How many Boids to scatter at random positions and headings, shared in turn between Species, on
   * top of each Species' own `boidCount`.
   */
  readonly boidCount?: number;
  /** Boids placed exactly, added before the scattered ones. */
  readonly boids?: readonly BoidPlacement[];
  /** Whether Boids leaving one edge reappear on the opposite one. Off by default: the edges are Walls. */
  readonly wraparound?: boolean;
  /** Obstacles the World starts with. Boids that would start inside one are moved out of it. */
  readonly obstacles?: readonly Obstacle[];
  /** The Environment the World starts with. Any part of it left out takes its default. */
  readonly environment?: Partial<Environment>;
  /** Food Patches the World starts with, already full of Food so that it opens alive. */
  readonly foodPatches?: readonly FoodPatch[];
}

/** What the user chooses when creating a Species. */
export interface SpeciesDefinition {
  readonly name: string;
  /** A CSS hex colour such as "#7fd4ff" that tints the Species' Boids. */
  readonly colour: string;
  /**
   * The Genome its Spawned Boids start from. Traits it leaves out, or all of them when it is
   * missing, come from the default Seed.
   */
  readonly seed?: Partial<Genome>;
  /**
   * How many of its Boids to scatter at random positions and headings when the World starts, so
   * that Species can start with different populations.
   */
  readonly boidCount?: number;
}

/** A Species as the World knows it. */
interface Species {
  readonly name: string;
  readonly colour: string;
  readonly seed: Genome;
  /** The Species it split from by Speciation, or null if it was created. */
  readonly parentSpeciesId: number | null;
  /** The tick it was created or founded on. */
  readonly foundedTick: number;
  /**
   * The root Species of its Species Family: the created Species it was founded from by Speciation,
   * directly or through others, or itself if it was created. Species founded in the family are
   * named after it.
   */
  readonly rootSpeciesId: number;
  /** Whether it has ever had a Boid, which tells an Extinct Species from one not yet Spawned. */
  hasLived: boolean;
  /** Its population at every sample since it was created or founded; see `populationSampleCount`. */
  readonly populationHistory: number[];
  /** A frozen copy of `populationHistory` for snapshots, made when one asks after a new sample. */
  populationHistoryView: readonly number[] | undefined;
}

/** Where a Boid starts, which way it faces and which Species it belongs to. */
export interface BoidPlacement {
  readonly x: number;
  readonly y: number;
  readonly headingRadians: number;
  /** Defaults to the first Species. */
  readonly speciesId?: number;
  /** The Boid's own Genome. Traits it leaves out, or all of them, come from its Species' Seed. */
  readonly genome?: Partial<Genome>;
  /**
   * The Energy it starts with; a Spawned Boid's by default. At zero or below it dies on its first
   * tick. It may be more than the Boid's Energy Capacity, letting a test give it a long run of
   * Reproductions, but such a Boid gains nothing until it is back under its capacity.
   */
  readonly energy?: number;
  /**
   * The Health it starts with, as if Bites had already wounded it: whole by default, and never more
   * than whole. At zero or below it dies of its wounds on its first tick.
   */
  readonly health?: number;
}

/** User input, stamped with the tick it takes effect on (ADR 0002). */
export type Action =
  | {
      /** Creates a Species with the next free id: the number of Species the World already has. */
      readonly type: "createSpecies";
      readonly tick: number;
      readonly name: string;
      readonly colour: string;
    }
  | {
      /**
       * Spawns Boids of a Species scattered at random within `radius` of (x, y). Without `count`
       * and `radius` it Spawns one Boid exactly there. A Species the World lacks Spawns nothing.
       */
      readonly type: "spawn";
      readonly tick: number;
      readonly speciesId: number;
      readonly x: number;
      readonly y: number;
      readonly count?: number;
      readonly radius?: number;
    }
  | {
      /** Removes every Boid, of any Species, within `radius` of (x, y). */
      readonly type: "removeBoids";
      readonly tick: number;
      readonly x: number;
      readonly y: number;
      readonly radius: number;
    }
  | {
      /**
       * Places an Obstacle. Boids inside it are moved to the nearest point outside every Obstacle,
       * or removed if the World has no such point. A radius that isn't positive places nothing.
       */
      readonly type: "placeObstacle";
      readonly tick: number;
      readonly x: number;
      readonly y: number;
      readonly radius: number;
    }
  | {
      /** Removes every Obstacle that overlaps the disc of `radius` around (x, y). */
      readonly type: "removeObstacles";
      readonly tick: number;
      readonly x: number;
      readonly y: number;
      readonly radius: number;
    }
  | {
      /**
       * Puts the Player at (x, y), bringing it into the World if it was absent. Positions outside
       * the World are clamped to its edge.
       */
      readonly type: "movePlayer";
      readonly tick: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      /** Takes the Player out of the World, e.g. when the pointer leaves it. */
      readonly type: "removePlayer";
      readonly tick: number;
    }
  | {
      /**
       * Paints a Food Patch: an empty disc where Food regrows from the next tick. A radius that
       * isn't positive paints nothing.
       */
      readonly type: "paintFoodPatch";
      readonly tick: number;
      readonly x: number;
      readonly y: number;
      readonly radius: number;
      /** The Patch's Food richness, the Energy each of its Food holds; the default if left out. */
      readonly richness?: number;
    }
  | {
      /** Removes every Food Patch that overlaps the disc of `radius` around (x, y), with its Food. */
      readonly type: "eraseFoodPatches";
      readonly tick: number;
      readonly x: number;
      readonly y: number;
      readonly radius: number;
    }
  | {
      readonly type: "setWraparound";
      readonly tick: number;
      readonly wraparound: boolean;
    }
  | {
      /**
       * Changes the parts of the Environment given, each kept inside its bounds, and leaves the
       * rest as they are. No Genome changes.
       */
      readonly type: "setEnvironment";
      readonly tick: number;
      readonly environment: Partial<Environment>;
    };

type SpawnAction = Extract<Action, { type: "spawn" }>;

export interface BoidSnapshot {
  readonly speciesId: number;
  readonly x: number;
  readonly y: number;
  readonly headingRadians: number;
  readonly genome: Genome;
  /** The Boid's store of Energy. Living and moving spend it; it dies when it reaches zero. */
  readonly energy: number;
  /**
   * The Energy the Boid has eaten and not yet digested, already scaled by its Diet. It holds up to
   * the Boid's Gut capacity (`gutAndDigestionOf`), and Digestion turns it into Energy.
   */
  readonly gut: number;
  /** How full the Boid's Gut is, from 0 (empty) to 1 (full). */
  readonly gutFill: number;
  /**
   * True while the Boid is Sated: its Gut has no room for what it would keep, by its Diet, of a
   * whole Mouthful of what it keeps the most of, so it takes no Mouthful of that until Digestion
   * has made room.
   */
  readonly sated: boolean;
  /**
   * What Bites have left of the Boid's Health, up to its maximum when whole
   * (`healthAndHealingOf`). It dies of its wounds when this reaches zero, and heals over time,
   * paying for it from its Energy.
   */
  readonly health: number;
  /** How whole the Boid is, from 0 (dead of its wounds) to 1 (unwounded). */
  readonly healthFraction: number;
  /**
   * True while the Boid is eating: its Eating Time holds it still after a Mouthful of Food or a
   * Carcass. A Bite on it ends this at once.
   */
  readonly eating: boolean;
  /** What the Boid is eating while its Eating Time holds it; null when it isn't eating. */
  readonly eatingWhat: EatingWhatSnapshot | null;
  /**
   * How many Reproductions separate the Boid from the one originally Spawned: 0 for a Spawned or
   * placed Boid, its parent's plus one for a Child.
   */
  readonly lineageDepth: number;
}

/**
 * What an eating Boid is eating: Food, with the Food Richness that Food grew with, or a Carcass,
 * which a killer's Mouthful of its kill counts as.
 */
export type EatingWhatSnapshot =
  { readonly type: "food"; readonly richness: number } | { readonly type: "carcass" };

// Every Boid eating a Carcass says the same, so they share one.
const EATING_CARCASS: EatingWhatSnapshot = Object.freeze({ type: "carcass" });

export interface SpeciesSnapshot {
  readonly id: number;
  readonly name: string;
  readonly colour: string;
  /**
   * The Genome the Species' Spawned Boids start from. For a Species founded by Speciation, its
   * founder's Genome.
   */
  readonly seed: Genome;
  /** The Species it split from by Speciation, or null if it was created. */
  readonly parentSpeciesId: number | null;
  /** The tick it was created on, or founded on by Speciation. */
  readonly foundedTick: number;
  /** How many living Boids the Species has. */
  readonly population: number;
  /** Each Trait averaged over the Species' living Boids; null when it has none. */
  readonly averageTraits: Genome | null;
  /**
   * Each Trait's Spread over the Species' living Boids, the standard deviation of its values: 0 when
   * they all share one Genome, growing as Mutation and selection pull them apart. Null when it has
   * no Boids.
   */
  readonly traitSpread: Genome | null;
  /**
   * The averages over the Species' living Boids of their Mass, Health, Health fraction, Energy
   * Capacity and Gut fill; null when it has none.
   */
  readonly averages: SpeciesAverages | null;
  /** The highest Lineage Depth among the Species' living Boids; 0 when it has none. */
  readonly deepestLineageDepth: number;
  /**
   * Its population at the samples taken since it was created or founded: the samples fall at
   * ticks 0, I, 2I… where I is the snapshot's `populationSampleIntervalTicks`, and every Species'
   * history ends at the latest one, at tick ⌊tick / I⌋ × I. So a Species created later has a
   * shorter history, starting at the first sample after it was created, with nothing before it.
   */
  readonly populationHistory: readonly number[];
  /**
   * True once the Species has had Boids and has none left. It stays listed, and Spawning it again
   * brings it back. A Species that has never had a Boid isn't Extinct.
   */
  readonly extinct: boolean;
}

/** A Food Patch, with its Food richness and the most whole Food it can hold at once. */
export interface FoodPatchSnapshot extends FoodPatch {
  readonly richness: number;
  readonly foodCap: number;
}

/** One Food, a stationary resource a Boid eats in Mouthfuls for Energy. */
export interface FoodSnapshot {
  readonly x: number;
  readonly y: number;
  /** The Energy it still holds: it lasts until it has all been eaten. */
  readonly energy: number;
  /** The Energy it held when it grew, so `energy / energyWhenGrown` is how much of it is left. */
  readonly energyWhenGrown: number;
}

/** The remains a Boid leaves on Death, which fade over time and are eaten in Mouthfuls. */
export interface CarcassSnapshot {
  readonly x: number;
  readonly y: number;
  /** The Species of the Boid that died. Its own Species never eats it. */
  readonly speciesId: number;
  /** The dead Boid's size Trait, the radius its Carcass reaches. */
  readonly size: number;
  /** The Energy it still holds, which fading and Mouthfuls take away. */
  readonly energy: number;
  /** The Energy it held when it was left, so `energy / energyAtDeath` is how much of it is left. */
  readonly energyAtDeath: number;
}

/** The user's presence inside the World. It is always in Scare mode for now. */
export interface PlayerSnapshot {
  readonly x: number;
  readonly y: number;
}

export interface WorldSnapshot {
  readonly tick: number;
  readonly width: number;
  readonly height: number;
  /** True when the edges wrap around; false when they are Walls. */
  readonly wraparound: boolean;
  readonly environment: Environment;
  readonly species: readonly SpeciesSnapshot[];
  /**
   * Ticks between the samples in each Species' `populationHistory`. It doubles whenever the history
   * grows long, so the history always covers the whole run in a bounded number of samples.
   */
  readonly populationSampleIntervalTicks: number;
  readonly boids: readonly BoidSnapshot[];
  readonly obstacles: readonly Obstacle[];
  readonly foodPatches: readonly FoodPatchSnapshot[];
  readonly food: readonly FoodSnapshot[];
  readonly carcasses: readonly CarcassSnapshot[];
  /**
   * What has happened in the World since it began: Reproductions, Deaths, Mouthfuls, Bites and
   * more, for measuring balance.
   */
  readonly tallies: Tallies;
  /** Absent until the user brings the Player into the World. */
  readonly player?: PlayerSnapshot;
}

export interface World {
  /** Queues an action for its tick. Throws a RangeError if that tick has already run. */
  submit(action: Action): void;
  advance(ticks: number): void;
  snapshot(): WorldSnapshot;
}

// Room for a few Spawns before the buffers first have to grow.
const MIN_BOID_CAPACITY = 16;
// Half a second at normal speed: fine enough to show a boom or crash.
const INITIAL_POPULATION_SAMPLE_INTERVAL_TICKS = 30;
// Past this many samples the history halves its resolution, so long runs stay cheap to snapshot.
const MAX_POPULATION_SAMPLES = 600;

export function createWorld(conditions: InitialConditions): World {
  const { width, height } = conditions;
  const random = createRandom(conditions.randomSeed);
  const placements = conditions.boids ?? [];
  const speciesDefinitions: readonly SpeciesDefinition[] = conditions.species ?? [DEFAULT_SPECIES];
  const boidCount = conditions.boidCount ?? 0;
  const ownBoidCounts = speciesDefinitions.map((definition) => definition.boidCount ?? 0);
  const startingBoids =
    placements.length + boidCount + ownBoidCounts.reduce((total, count) => total + count, 0);
  const boids = createBoidBuffers(Math.max(MIN_BOID_CAPACITY, startingBoids));
  const grid = createNeighbourGrid(width, height, SIGHT_CELL_SIZE);
  const contactGrid = createNeighbourGrid(width, height, CONTACT_CELL_SIZE);
  const bites = createBiteLedger();
  const species: Species[] = speciesDefinitions.map((definition, id) =>
    createSpecies(definition, id, 0),
  );
  const speciesAverages = createSpeciesAverages(species.length);
  const tallies = createTallies();
  const obstacles: Obstacle[] = [];
  const food = createFoodSupply(width, height);
  const carcasses = createCarcassSupply(width, height);
  let bounds = createWorldBounds(width, height, conditions.wraparound ?? false);
  const foodGround: FoodGround = (x, y) => isFree(obstacles, bounds, x, y);
  const pendingActions: Action[] = [];
  let tick = 0;
  const player: PlayerState = { present: false, x: 0, y: 0 };
  let environment = changeEnvironment(DEFAULT_ENVIRONMENT, conditions.environment ?? {});
  let populationSampleIntervalTicks = INITIAL_POPULATION_SAMPLE_INTERVAL_TICKS;
  // Population samples taken so far, at ticks 0, I, 2I… Every Species' history ends at the latest.
  let populationSampleCount = 0;
  // The World only changes when a tick runs, so a snapshot holds until the next one.
  let latestSnapshot: WorldSnapshot | undefined;
  const snapshotTraitStatistics = createTraitStatistics();

  if (species.length === 0 && startingBoids > 0) {
    throw new RangeError("A World with Boids needs at least one Species");
  }
  for (const { x, y, radius } of conditions.obstacles ?? []) {
    if (!(radius > 0)) throw new RangeError("An Obstacle needs a positive radius");
    obstacles.push({ x, y, radius });
  }
  for (const placement of placements) {
    const speciesId = placement.speciesId ?? 0;
    if (!hasSpecies(speciesId)) {
      throw new RangeError(`A Boid was placed in Species ${speciesId}, which the World lacks`);
    }
    const seed = seedOf(speciesId);
    const genome = placement.genome ? constrainGenome({ ...seed, ...placement.genome }) : seed;
    addBoidOutsideObstacles(
      speciesId,
      genome,
      placement.x,
      placement.y,
      placement.headingRadians,
      placement.energy,
      placement.health,
    );
  }
  ownBoidCounts.forEach((count, speciesId) => {
    for (let i = 0; i < count; i++) scatterBoid(speciesId);
  });
  for (let i = 0; i < boidCount; i++) scatterBoid(i % species.length);

  // After the Boids, so that Food draws from the random generator without moving any of them.
  for (const patch of conditions.foodPatches ?? []) {
    if (!(patch.radius > 0)) throw new RangeError("A Food Patch needs a positive radius");
    paintFoodPatch(food, patch);
    fillFoodPatch(food, food.patches.length - 1, foodGround, random);
  }

  samplePopulations();

  /** Spawns a Boid of the Species at a random point and heading. */
  function scatterBoid(speciesId: number): void {
    addBoidOutsideObstacles(
      speciesId,
      seedOf(speciesId),
      random() * width,
      random() * height,
      random() * TWO_PI,
    );
  }

  function seedOf(speciesId: number): Genome {
    return species[speciesId]?.seed ?? DEFAULT_SEED;
  }

  function hasSpecies(speciesId: number): boolean {
    return Number.isInteger(speciesId) && speciesId >= 0 && speciesId < species.length;
  }

  /** Adds a Boid at the free point nearest (x, y), or not at all if the World has none. */
  function addBoidOutsideObstacles(
    speciesId: number,
    genome: Genome,
    x: number,
    y: number,
    headingRadians: number,
    energy?: number,
    health?: number,
  ): void {
    const point = nearestFreePoint(obstacles, bounds, clamp(x, 0, width), clamp(y, 0, height));
    if (!point) return;
    addBoid(boids, speciesId, genome, energy, point.x, point.y, headingRadians, health);
    const added = species[speciesId];
    if (added) added.hasLived = true;
  }

  function apply(action: Action): void {
    switch (action.type) {
      case "createSpecies":
        species.push(createSpecies(action, species.length, tick));
        break;
      case "spawn":
        if (hasSpecies(action.speciesId)) spawn(action);
        break;
      case "removeBoids":
        removeBoids(boids, action);
        break;
      case "placeObstacle":
        if (action.radius > 0) {
          obstacles.push({ x: action.x, y: action.y, radius: action.radius });
          moveBoidsOutOfObstacles(boids, obstacles, bounds);
        }
        break;
      case "removeObstacles":
        removeObstacles(obstacles, action);
        break;
      case "movePlayer":
        player.present = true;
        player.x = clamp(action.x, 0, width);
        player.y = clamp(action.y, 0, height);
        break;
      case "removePlayer":
        player.present = false;
        break;
      case "paintFoodPatch":
        paintFoodPatch(food, action);
        break;
      case "eraseFoodPatches":
        eraseFoodPatches(food, action);
        break;
      case "setWraparound":
        bounds = createWorldBounds(width, height, action.wraparound);
        break;
      case "setEnvironment":
        environment = changeEnvironment(environment, action.environment);
        break;
    }
  }

  /**
   * Speciation (ADR 0004): the Child founds a new Species if both it and its parent have diverged
   * past the threshold from their Species' average Traits this tick, unless the World already has
   * its most living Species. If an earlier Child of the same parent founded a Species that still
   * lives, the Child joins it instead, so a divergent parent founds one Species, not one per Child.
   */
  function speciate(parent: number, child: number): void {
    const threshold = environment.speciationThreshold;
    const speciesId = boids.species[parent] ?? 0;
    const { traits } = boids;
    if (divergenceOf(traits, child * TRAIT_COUNT, speciesAverages, speciesId) <= threshold) return;
    if (divergenceOf(traits, parent * TRAIT_COUNT, speciesAverages, speciesId) <= threshold) return;
    const sibling = boids.foundedSpeciesId[parent] ?? -1;
    if (sibling >= 0 && isLiving(sibling)) {
      boids.species[child] = sibling;
      return;
    }
    if (speciesAverages.livingSpecies >= MAX_LIVING_SPECIES) return;
    const parentSpecies = species[speciesId];
    if (!parentSpecies) return;
    const rootName = species[parentSpecies.rootSpeciesId]?.name ?? parentSpecies.name;
    const id = species.length;
    species.push({
      name: foundingName(rootName, (name) => species.some((entry) => entry.name === name)),
      colour: foundingColour(parentSpecies.colour, random),
      seed: genomeOf(boids, child),
      parentSpeciesId: speciesId,
      foundedTick: tick,
      rootSpeciesId: parentSpecies.rootSpeciesId,
      hasLived: true,
      populationHistory: [],
      populationHistoryView: undefined,
    });
    boids.species[child] = id;
    boids.foundedSpeciesId[parent] = id;
    speciesAverages.livingSpecies++;
  }

  /** Whether Species `id` has living Boids, counting one founded earlier this tick. */
  function isLiving(id: number): boolean {
    return (speciesAverages.populations[id] ?? 0) > 0 || species[id]?.foundedTick === tick;
  }

  function spawn({ speciesId, x, y, count = 1, radius = 0 }: SpawnAction): void {
    for (let i = 0; i < count; i++) {
      // Uniform over the brush's disc: the square root stops Boids bunching at its centre.
      const angle = random() * TWO_PI;
      const distance = radius * Math.sqrt(random());
      addBoidOutsideObstacles(
        speciesId,
        seedOf(speciesId),
        x + Math.cos(angle) * distance,
        y + Math.sin(angle) * distance,
        random() * TWO_PI,
      );
    }
  }

  function runTick(): void {
    latestSnapshot = undefined;
    while (pendingActions[0]?.tick === tick) {
      const action = pendingActions.shift();
      if (action) apply(action);
    }
    indexFood(food);
    indexCarcasses(carcasses);
    tallies.boidTicks += boids.count;
    tallies.turnsCutShort += steerBoids(boids, grid, obstacles, food, carcasses, player, bounds);
    moveBoids(boids, obstacles, bounds, random);
    // Before spending, so that a Boid that reaches Food on its last legs is saved by it. Food
    // first, then Carcasses: a Boid takes a Mouthful of only one thing at a time.
    eat(food, FOOD_SOURCE, boids, bounds, tallies.food);
    eat(carcasses, CARCASS_SOURCE, boids, bounds, tallies.carcasses);
    // Before this tick's Deaths, so that a new Carcass starts out holding all it was left with.
    fadeCarcasses(carcasses, environment.carcassFadeTicks);
    // After eating, so that a Bite ends the Eating Time of any Mouthful taken this tick and its
    // victim can flee next tick.
    biteBoids(boids, contactGrid, bites, bounds, tallies.bites);
    // At once, while this tick's Bites are still written down to find the killers by.
    const beforeKills = boids.count;
    eatKills(boids, bites, carcasses, tallies.killed);
    tallies.kills += beforeKills - boids.count;
    // After eating, so that what a Boid ate this tick starts turning into Energy at once, and before
    // spending, so that it can save a Boid on its last legs.
    tallies.digestionPaused += digest(boids);
    const beforeSpending = boids.count;
    spendEnergy(boids, environment, carcasses);
    tallies.starvations += beforeSpending - boids.count;
    // After this tick's Deaths, so that Divergence is measured against the living.
    averageSpeciesTraits(speciesAverages, boids, species.length);
    const beforeReproduction = boids.count;
    reproduceBoids(boids, environment, random, speciate);
    tallies.reproductions += boids.count - beforeReproduction;
    regrowFood(food, environment.foodRegrowthRate, foodGround, random);
    tick++;
    if (tick % populationSampleIntervalTicks === 0) samplePopulations();
  }

  function samplePopulations(): void {
    const populations = countPopulations(boids, species.length);
    species.forEach((entry, id) => {
      entry.populationHistory.push(populations[id] ?? 0);
      entry.populationHistoryView = undefined;
    });
    populationSampleCount++;
    if (populationSampleCount <= MAX_POPULATION_SAMPLES) return;
    // Keep the samples at even multiples of the interval, then sample half as often. A Species
    // created after tick 0 starts partway through, so its first sample's place in the run decides
    // which of its samples are the even ones.
    for (const { populationHistory } of species) {
      const firstSample = populationSampleCount - populationHistory.length;
      let kept = 0;
      for (let k = firstSample % 2; k < populationHistory.length; k += 2) {
        populationHistory[kept++] = populationHistory[k] ?? 0;
      }
      populationHistory.length = kept;
    }
    populationSampleCount = Math.ceil(populationSampleCount / 2);
    populationSampleIntervalTicks *= 2;
  }

  /**
   * The renderer takes one every display frame, so it reuses whatever hasn't changed since the
   * last one: every Boid's Genome, each Species' population history and Seed, and the Environment.
   */
  function takeSnapshot(): WorldSnapshot {
    const populations = countPopulations(boids, species.length);
    const deepestLineageDepths = species.map(() => 0);
    resetTraitStatistics(snapshotTraitStatistics, species.length);
    const snapshotBoids: BoidSnapshot[] = new Array<BoidSnapshot>(boids.count);
    for (let i = 0; i < boids.count; i++) {
      const speciesId = boids.species[i] ?? 0;
      const lineageDepth = boids.lineageDepth[i] ?? 0;
      deepestLineageDepths[speciesId] = Math.max(
        deepestLineageDepths[speciesId] ?? 0,
        lineageDepth,
      );
      gatherTraits(snapshotTraitStatistics, speciesId, boids.traits, i * TRAIT_COUNT);
      const genome = genomeOf(boids, i);
      const mass = boids.mass[i] ?? 0;
      const gut = boids.gut[i] ?? 0;
      const health = boids.health[i] ?? 0;
      const gutFill = gut / gutCapacityOf(mass);
      const healthFraction = health / maxHealthOf(mass);
      gatherAverages(
        snapshotTraitStatistics,
        speciesId,
        mass,
        health,
        healthFraction,
        energyCapacityOf(mass),
        gutFill,
      );
      const eating = (boids.eatingTicksLeft[i] ?? 0) > 0;
      snapshotBoids[i] = {
        speciesId,
        x: boids.x[i] ?? 0,
        y: boids.y[i] ?? 0,
        headingRadians: boids.heading[i] ?? 0,
        genome,
        energy: boids.energy[i] ?? 0,
        gut,
        gutFill,
        sated: isSated(boids, i, genome.diet),
        health,
        healthFraction,
        eating,
        eatingWhat: eating ? eatingWhatOf(boids.eatingFoodRichness[i] ?? 0) : null,
        lineageDepth,
      };
    }
    const snapshotSpecies = species.map((entry, id): SpeciesSnapshot => {
      const population = populations[id] ?? 0;
      entry.populationHistoryView ??= Object.freeze([...entry.populationHistory]);
      return {
        id,
        name: entry.name,
        colour: entry.colour,
        seed: entry.seed,
        parentSpeciesId: entry.parentSpeciesId,
        foundedTick: entry.foundedTick,
        population,
        averageTraits: averageTraitsOf(snapshotTraitStatistics, id),
        traitSpread: traitSpreadOf(snapshotTraitStatistics, id),
        averages: speciesAveragesOf(snapshotTraitStatistics, id),
        deepestLineageDepth: deepestLineageDepths[id] ?? 0,
        extinct: entry.hasLived && population === 0,
        populationHistory: entry.populationHistoryView,
      };
    });
    const snapshotFood: FoodSnapshot[] = new Array<FoodSnapshot>(food.count);
    for (let k = 0; k < food.count; k++) {
      snapshotFood[k] = {
        x: food.x[k] ?? 0,
        y: food.y[k] ?? 0,
        energy: food.energy[k] ?? 0,
        energyWhenGrown: food.energyWhenGrown[k] ?? 0,
      };
    }
    const snapshotCarcasses: CarcassSnapshot[] = new Array<CarcassSnapshot>(carcasses.count);
    for (let c = 0; c < carcasses.count; c++) {
      snapshotCarcasses[c] = {
        x: carcasses.x[c] ?? 0,
        y: carcasses.y[c] ?? 0,
        speciesId: carcasses.species[c] ?? 0,
        size: carcasses.size[c] ?? 0,
        energy: carcasses.energy[c] ?? 0,
        energyAtDeath: carcasses.energyAtDeath[c] ?? 0,
      };
    }
    return {
      tick,
      width,
      height,
      wraparound: bounds.wraparound,
      environment,
      species: snapshotSpecies,
      populationSampleIntervalTicks,
      boids: snapshotBoids,
      obstacles: obstacles.map(({ x, y, radius }) => ({ x, y, radius })),
      foodPatches: food.patches.map(({ x, y, radius, richness, foodCap }) => ({
        x,
        y,
        radius,
        richness,
        foodCap,
      })),
      food: snapshotFood,
      carcasses: snapshotCarcasses,
      tallies: tallySnapshotOf(tallies),
      ...(player.present && { player: { x: player.x, y: player.y } }),
    };
  }

  return {
    submit(action) {
      if (action.tick < tick) {
        throw new RangeError(`Action for tick ${action.tick} arrived after tick ${tick} began`);
      }
      // Keep the queue ordered by tick, and by submission order within a tick, so replays match.
      let index = pendingActions.length;
      while (index > 0 && (pendingActions[index - 1]?.tick ?? 0) > action.tick) index--;
      pendingActions.splice(index, 0, action);
    },

    advance(ticks) {
      for (let i = 0; i < ticks; i++) runTick();
    },

    snapshot() {
      latestSnapshot ??= takeSnapshot();
      return latestSnapshot;
    },
  };
}

/** A Species the user created, or the World started with, as Species `id` from `tick` on. */
function createSpecies(
  { name, colour, seed }: SpeciesDefinition,
  id: number,
  tick: number,
): Species {
  return {
    name,
    colour,
    seed: Object.freeze(constrainGenome(seed ?? {})),
    parentSpeciesId: null,
    foundedTick: tick,
    rootSpeciesId: id,
    hasLived: false,
    populationHistory: [],
    populationHistoryView: undefined,
  };
}

/**
 * Boid `index`'s Genome for the snapshot: made the first time it is asked for, then reused for
 * as long as the Boid lives, since its Genome never changes.
 */
function genomeOf(boids: BoidBuffers, index: number): Genome {
  let genome = boids.genomes[index];
  if (genome === undefined) {
    genome = Object.freeze(readGenome(boids.traits, index * TRAIT_COUNT));
    boids.genomes[index] = genome;
  }
  return genome;
}

/** What a Boid eating Food of `foodRichness` is eating: a Carcass when that is 0. */
function eatingWhatOf(foodRichness: number): EatingWhatSnapshot {
  return foodRichness > 0 ? { type: "food", richness: foodRichness } : EATING_CARCASS;
}

/** Removes every Boid inside `brush`. */
function removeBoids(boids: BoidBuffers, brush: Disc): void {
  const radiusSquared = brush.radius * brush.radius;
  keepBoids(boids, (i) => {
    const dx = (boids.x[i] ?? 0) - brush.x;
    const dy = (boids.y[i] ?? 0) - brush.y;
    return dx * dx + dy * dy > radiusSquared;
  });
}
