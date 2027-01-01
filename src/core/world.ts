import { hungerOf } from "./drives";
import { createSwallowLedger } from "./swallowing";
import { createTallies, growFoodWeb, tallySnapshotOf, type Tallies } from "./tallies";
import { addBoid, createBoidBuffers, genomeOf, keepBoids, type BoidBuffers } from "./boids";
import { createBiteLedger } from "./bites";
import { CONTACT_CELL_SIZE, createContactLedger } from "./contacts";
import { createWorldBounds } from "./bounds";
import { createCarcassSupply } from "./carcasses";
import { changeEnvironment, type Environment } from "./environment";
import {
  createFoodSupply,
  eraseFoodPatches,
  fillFoodPatch,
  isFertileGround,
  paintFoodPatch,
  type FoodGround,
  type FoodPatch,
} from "./food";
import { constrainGenome, jitterGenome, TRAIT_COUNT, type Genome, type Traits } from "./genome";
import { clamp, hasPositiveDiscs, TWO_PI, type Disc, type KeptBlob } from "./geometry";
import { energyCapacityOf, gutCapacityOf, maxHealthOf } from "./mass";
import { isHeld } from "./eating";
import { isSated } from "./gut";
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
import { createSpeciesRegistry } from "./speciesRegistry";
import {
  createThickets,
  eraseThickets,
  isInThicket,
  paintThicket,
  sightRangeWhere,
  type Thicket,
} from "./thicket";
import type { PlayerState } from "./steering";
import { newcomerSeed, type NewcomerKind } from "./newcomers";
import { runTick, type TickWorld } from "./tick";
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
import { DEFAULT_ENVIRONMENT, DEFAULT_SPECIES, STARTING_JITTER_IN_MUTATIONS } from "./tunables";

export type { Obstacle } from "./obstacles";
export type { Thicket } from "./thicket";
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
  /** Thickets the World starts with. They may overlap Food Patches, Obstacles and each other. */
  readonly thickets?: readonly Thicket[];
}

/** What the user chooses when creating a Species. */
export interface SpeciesDefinition {
  readonly name: string;
  /** A CSS hex colour such as "#7fd4ff" that tints the Species' Boids. */
  readonly colour: string;
  /**
   * The Genome its Spawned Boids start from. Traits it leaves out, or all of them when it is
   * missing, come from the default Seed, and so does its Diet, which is its Species' for good.
   */
  readonly seed?: Partial<Genome>;
  /**
   * How many of its Boids to scatter at random positions and headings when the World starts, so
   * that Species can start with different populations.
   */
  readonly boidCount?: number;
}

/** Where a Boid starts, which way it faces and which Species it belongs to. */
export interface BoidPlacement {
  readonly x: number;
  readonly y: number;
  readonly headingRadians: number;
  /** Defaults to the first Species. */
  readonly speciesId?: number;
  /**
   * The Boid's own Genome, kept exactly: Traits it leaves out come from its Species' Seed, and its
   * Diet can only be its Species'. Left out altogether, the Boid is Spawned like a scattered one:
   * its Species' Seed, jittered.
   */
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
      /**
       * The kind of Plain Seed its Seed is drawn near, by the World's generator (ADR 0009).
       * Without one its Seed is the default Seed.
       */
      readonly kind?: NewcomerKind;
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
      /**
       * Removes every Food Patch that overlaps the disc of `radius` around (x, y), with its Food,
       * but never Fertile Ground.
       */
      readonly type: "eraseFoodPatches";
      readonly tick: number;
      readonly x: number;
      readonly y: number;
      readonly radius: number;
    }
  | {
      /** Paints a Thicket: a disc of it. A radius that isn't positive paints nothing. */
      readonly type: "paintThicket";
      readonly tick: number;
      readonly x: number;
      readonly y: number;
      readonly radius: number;
    }
  | {
      /** Removes every Thicket that overlaps the disc of `radius` around (x, y), whole. */
      readonly type: "eraseThickets";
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
  /**
   * How far the Boid sees from where it is: the range its Sight Rating and Sight shape give, cut
   * while it is in Thicket.
   */
  readonly sightRange: number;
  /** The full width of the Boid's Sight cone, from its Sight shape, whatever the ground. */
  readonly sightConeWidthRadians: number;
  /** The Boid's Power: the sum of its Ratings' prices, 100 for a plain Boid (ADR 0010). */
  readonly power: number;
  /** The Boid's store of Energy. Living and moving spend it; it dies when it reaches zero. */
  readonly energy: number;
  /**
   * The Energy the Boid has eaten and not yet digested. It holds up to the Boid's Gut capacity
   * (`massLawsOf`), and Digestion turns it into Energy.
   */
  readonly gut: number;
  /** How full the Boid's Gut is, from 0 (empty) to 1 (full). */
  readonly gutFill: number;
  /**
   * True while the Boid is Sated: its Gut has no room for a whole Mouthful, whatever it eats, so it
   * takes no Mouthful until Digestion has made room. The same test a Mouthful asks, with no kinds of
   * target.
   */
  readonly sated: boolean;
  /**
   * What Bites have left of the Boid's Health, up to its maximum when whole
   * (`massLawsOf`). It dies of its wounds when this reaches zero, and heals over time,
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
  /**
   * The ticks the Boid has left of its Gestation before it can reproduce: 0 for a placed or
   * Spawned Boid, and its gestation time (`massLawsOf`) for a parent and its Child just after
   * Reproduction.
   */
  readonly gestationTicksLeft: number;
  /**
   * True if the Boid sprinted this tick, at its Sprint speed, because another Boid's pull or its
   * Alarm made it; false if it cruised.
   */
  readonly sprinting: boolean;
  /** The Boid's Alarm, from 0 (calm) to 1 (it has just seen a flockmate Bitten). */
  readonly alarm: number;
  /** The Boid's Hunger, from 0 (fed to the Energy Reproduction needs) to 1; the Gut counts. */
  readonly hunger: number;
  /** How full the Boid's Stamina pool is, from 0 (run dry) to 1 (full). */
  readonly stamina: number;
}

/**
 * What an eating Boid is eating: Food, with the Food Richness that Food grew with, or a Carcass, a
 * kill's included.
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
   * The Genome the Species' Spawned Boids start from. For a Species founded by Speciation, the
   * Genome of its group's Boid nearest the group's average at the split.
   */
  readonly seed: Genome;
  /** The Species it split from by Speciation, or null if it was created. */
  readonly parentSpeciesId: number | null;
  /** The tick it was created on, or founded on by Speciation. */
  readonly foundedTick: number;
  /** How many Boids it was founded with by a split; null for a created Species. */
  readonly foundingPopulation: number | null;
  /** How many living Boids the Species has. */
  readonly population: number;
  /** Each Trait averaged over the Species' living Boids; null when it has none. */
  readonly averageTraits: Traits | null;
  /**
   * Each Trait's Spread over the Species' living Boids, the standard deviation of its values: 0 when
   * they all share one Genome, growing as Mutation and selection pull them apart. Null when it has
   * no Boids.
   */
  readonly traitSpread: Traits | null;
  /**
   * The averages over the Species' living Boids of their Mass, Health, Health fraction, Energy
   * Capacity, Gut fill and Power; null when it has none.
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

/**
 * A Food Patch, with its Food richness and the most whole Food it can hold at once. The same array
 * of them comes back in every snapshot until a Patch is painted or erased, so a renderer can keep
 * what it worked out from them.
 */
export interface FoodPatchSnapshot extends FoodPatch {
  /**
   * Its discs after the first, at (x, y): none for a Patch of one disc. Each Patch's array is the
   * same one in every snapshot for as long as that Patch exists, so a renderer can key what it
   * worked out from a Patch's shape on it.
   */
  readonly moreDiscs: readonly Disc[];
  readonly richness: number;
  readonly foodCap: number;
}

/**
 * Fertile Ground: a small, temporary Food Patch of crumbs on the spot where a Carcass faded away,
 * which grows Food holding the Energy the Carcass faded and goes once that has all been grown and
 * eaten. It is never one of `foodPatches`, and the Food it grows is among `food`.
 */
export interface FertileGroundSnapshot extends Disc {
  /** The Energy it has still to grow, and what its Food still holds: none left, and it goes. */
  readonly energy: number;
  /**
   * The Energy its Carcass faded away, all of which it grows, so `energy / energyFaded` is how much
   * of it is left.
   */
  readonly energyFaded: number;
}

/**
 * A Thicket. The same array of them comes back in every snapshot until one is painted or erased,
 * and each one's `moreDiscs` is the same array for as long as it exists, so a renderer can keep
 * what it worked out from their shapes.
 */
export type ThicketSnapshot = KeptBlob;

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
  /** The Food Patches painted or laid out: never Fertile Ground, which `fertileGround` holds. */
  readonly foodPatches: readonly FoodPatchSnapshot[];
  readonly fertileGround: readonly FertileGroundSnapshot[];
  readonly thickets: readonly ThicketSnapshot[];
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
  let tick = 0;
  const registry = createSpeciesRegistry(speciesDefinitions, {
    boids,
    random,
    tick: () => tick,
    speciationThreshold: () => tickWorld.environment.speciationThreshold,
  });
  const tallies = createTallies();
  const obstacles: Obstacle[] = [];
  const food = createFoodSupply(width, height);
  const carcasses = createCarcassSupply(width, height);
  const thickets = createThickets(width, height);
  const foodGround: FoodGround = (x, y) => isFree(obstacles, tickWorld.bounds, x, y);
  const pendingActions: Action[] = [];
  const player: PlayerState = { present: false, x: 0, y: 0 };
  // The bounds and the Environment live here alone, so an action that changes them changes what
  // the next Tick reads.
  const tickWorld: TickWorld = {
    boids,
    sightGrid: createNeighbourGrid(width, height, SIGHT_CELL_SIZE),
    contactGrid: createNeighbourGrid(width, height, CONTACT_CELL_SIZE),
    contacts: createContactLedger(),
    swallowCandidates: createSwallowLedger(),
    bites: createBiteLedger(),
    food,
    foodGround,
    carcasses,
    obstacles,
    thickets,
    player,
    species: registry,
    random,
    tallies,
    bounds: createWorldBounds(width, height, conditions.wraparound ?? false),
    environment: changeEnvironment(DEFAULT_ENVIRONMENT, conditions.environment ?? {}),
  };
  // The World only changes when a tick runs, so a snapshot holds until the next one.
  let latestSnapshot: WorldSnapshot | undefined;
  // Painted Food Patches change only when painted or erased, so their snapshots last until then.
  let foodPatchSnapshots: readonly FoodPatchSnapshot[] | undefined;
  const snapshotTraitStatistics = createTraitStatistics();

  if (registry.species.length === 0 && startingBoids > 0) {
    throw new RangeError("A World with Boids needs at least one Species");
  }
  for (const { x, y, radius } of conditions.obstacles ?? []) {
    if (!(radius > 0)) throw new RangeError("An Obstacle needs a positive radius");
    obstacles.push({ x, y, radius });
  }
  // Thicket draws nothing from the random generator, so where it is laid out moves nothing else.
  for (const thicket of conditions.thickets ?? []) {
    if (!hasPositiveDiscs(thicket)) {
      throw new RangeError("Every disc of a Thicket needs a positive radius");
    }
    paintThicket(thickets, thicket);
  }
  for (const placement of placements) {
    const speciesId = placement.speciesId ?? 0;
    if (!registry.has(speciesId)) {
      throw new RangeError(`A Boid was placed in Species ${speciesId}, which the World lacks`);
    }
    const seed = registry.seedOf(speciesId);
    if ((placement.genome?.diet ?? seed.diet) !== seed.diet) {
      throw new RangeError("A placed Boid's Diet is its Species'");
    }
    const genome = placement.genome
      ? constrainGenome({ ...seed, ...placement.genome, diet: seed.diet })
      : spawnedGenome(speciesId);
    addBoidOutsideObstacles(
      speciesId,
      genome,
      placement.x,
      placement.y,
      placement.headingRadians,
      0,
      placement.energy,
      placement.health,
    );
  }
  ownBoidCounts.forEach((count, speciesId) => {
    for (let i = 0; i < count; i++) scatterBoid(speciesId);
  });
  for (let i = 0; i < boidCount; i++) scatterBoid(i % registry.species.length);

  // After the Boids, so that Food draws from the random generator without moving any of them.
  for (const patch of conditions.foodPatches ?? []) {
    if (!hasPositiveDiscs(patch)) {
      throw new RangeError("Every disc of a Food Patch needs a positive radius");
    }
    paintFoodPatch(food, patch);
    fillFoodPatch(food, food.patches.length - 1, foodGround, random);
  }

  registry.samplePopulations();

  /**
   * Spawns a Boid of the Species at a random point and heading, overlapping no Obstacle: its centre
   * at least its size outside each, so that it doesn't start wedged against one.
   */
  function scatterBoid(speciesId: number): void {
    const genome = spawnedGenome(speciesId);
    addBoidOutsideObstacles(
      speciesId,
      genome,
      random() * width,
      random() * height,
      random() * TWO_PI,
      genome.size,
    );
  }

  /**
   * A Genome for a Spawned Boid: its Species' Seed jittered as far as a couple of Mutations, which
   * gives its Species a starting Spread, so that selection has variation to work on before
   * Reproduction makes any. A Boid placed without a Genome gets one too; a Boid placed with a Genome
   * skips this and keeps it. With no Mutation there is nothing to jitter, so the Boid takes the Seed
   * without moving the random generator on, and Boids placed in such a World leave every other draw
   * where it was.
   */
  function spawnedGenome(speciesId: number): Genome {
    const jitter = STARTING_JITTER_IN_MUTATIONS * tickWorld.environment.mutationRate;
    return jitterGenome(registry.seedOf(speciesId), jitter, random);
  }

  /**
   * Adds a Boid at the point nearest (x, y) whose centre is inside the World and at least
   * `clearance` outside every Obstacle, or not at all if the World has none. A Boid placed or
   * Spawned by the user needs no clearance: it goes as near where it was put as its centre allows.
   */
  function addBoidOutsideObstacles(
    speciesId: number,
    genome: Genome,
    x: number,
    y: number,
    headingRadians: number,
    clearance: number,
    energy?: number,
    health?: number,
  ): void {
    const point = nearestFreePoint(
      obstacles,
      tickWorld.bounds,
      clamp(x, 0, width),
      clamp(y, 0, height),
      clearance,
    );
    if (!point) return;
    addBoid(boids, speciesId, genome, energy, point.x, point.y, headingRadians, health);
    registry.boidAdded(speciesId);
  }

  function apply(action: Action): void {
    switch (action.type) {
      case "createSpecies": {
        const { name, colour, kind } = action;
        // Drawn here, as the action applies, so that it replays from the World's generator.
        const seed = kind && newcomerSeed(kind, random);
        registry.add(seed ? { name, colour, seed } : { name, colour });
        break;
      }
      case "spawn":
        if (registry.has(action.speciesId)) spawn(action);
        break;
      case "removeBoids":
        removeBoids(boids, action, registry.boidRemoved);
        break;
      case "placeObstacle":
        if (action.radius > 0) {
          obstacles.push({ x: action.x, y: action.y, radius: action.radius });
          moveBoidsOutOfObstacles(boids, obstacles, tickWorld.bounds, registry.boidRemoved);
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
        foodPatchSnapshots = undefined;
        break;
      case "eraseFoodPatches":
        eraseFoodPatches(food, action);
        foodPatchSnapshots = undefined;
        break;
      case "paintThicket":
        if (action.radius > 0) paintThicket(thickets, action);
        break;
      case "eraseThickets":
        eraseThickets(thickets, action);
        break;
      case "setWraparound":
        tickWorld.bounds = createWorldBounds(width, height, action.wraparound);
        break;
      case "setEnvironment":
        tickWorld.environment = changeEnvironment(tickWorld.environment, action.environment);
        break;
    }
  }

  function spawn({ speciesId, x, y, count = 1, radius = 0 }: SpawnAction): void {
    for (let i = 0; i < count; i++) {
      const genome = spawnedGenome(speciesId);
      // Uniform over the brush's disc: the square root stops Boids bunching at its centre.
      const angle = random() * TWO_PI;
      const distance = radius * Math.sqrt(random());
      addBoidOutsideObstacles(
        speciesId,
        genome,
        x + Math.cos(angle) * distance,
        y + Math.sin(angle) * distance,
        random() * TWO_PI,
        0,
      );
    }
  }

  function nextTick(): void {
    latestSnapshot = undefined;
    while (pendingActions[0]?.tick === tick) {
      const action = pendingActions.shift();
      if (action) apply(action);
    }
    // Species are added by actions, here, or by Speciation, in the last Phase of a Tick, so
    // growing the Food Web before each Tick keeps the hot path from ever indexing past it.
    growFoodWeb(tallies.foodWeb, registry.species.length);
    runTick(tickWorld);
    tick++;
    registry.samplePopulations();
  }

  /**
   * The renderer takes one every display frame, so it reuses whatever hasn't changed since the
   * last one: every Boid's Genome, each Species' population history and Seed, and the Environment.
   */
  function takeSnapshot(): WorldSnapshot {
    const speciesCount = registry.species.length;
    // A Species Speciation founded in the last Tick has its row, all zeros, before it eats.
    growFoodWeb(tallies.foodWeb, speciesCount);
    const deepestLineageDepths = new Array<number>(speciesCount).fill(0);
    resetTraitStatistics(snapshotTraitStatistics, speciesCount);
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
      const power = boids.power[i] ?? 0;
      gatherAverages(snapshotTraitStatistics, speciesId, {
        mass,
        health,
        healthFraction,
        energyCapacity: energyCapacityOf(mass),
        gutFill,
        power,
      });
      const eating = isHeld(boids, i);
      snapshotBoids[i] = {
        speciesId,
        x: boids.x[i] ?? 0,
        y: boids.y[i] ?? 0,
        headingRadians: boids.heading[i] ?? 0,
        genome,
        sightRange: sightRangeWhere(
          isInThicket(thickets, boids.x[i] ?? 0, boids.y[i] ?? 0),
          boids.sightRange[i] ?? 0,
        ),
        sightConeWidthRadians: boids.sightConeWidthRadians[i] ?? 0,
        power,
        energy: boids.energy[i] ?? 0,
        gut,
        gutFill,
        sated: isSated(boids, i),
        health,
        healthFraction,
        eating,
        eatingWhat: eating ? eatingWhatOf(boids.eatingFoodRichness[i] ?? 0) : null,
        lineageDepth,
        gestationTicksLeft: boids.gestationTicksLeft[i] ?? 0,
        sprinting: boids.sprinting[i] === 1,
        alarm: boids.alarm[i] ?? 0,
        hunger: hungerOf(boids.energy[i] ?? 0, gut, mass),
        stamina: (boids.stamina[i] ?? 0) / (boids.staminaTicks[i] ?? 1),
      };
    }
    const snapshotSpecies = registry.species.map((entry, id): SpeciesSnapshot => {
      return {
        id,
        name: entry.name,
        colour: entry.colour,
        seed: entry.seed,
        parentSpeciesId: entry.parentSpeciesId,
        foundedTick: entry.foundedTick,
        foundingPopulation: entry.foundingPopulation,
        population: registry.populationOf(id),
        averageTraits: averageTraitsOf(snapshotTraitStatistics, id),
        traitSpread: traitSpreadOf(snapshotTraitStatistics, id),
        averages: speciesAveragesOf(snapshotTraitStatistics, id),
        deepestLineageDepth: deepestLineageDepths[id] ?? 0,
        extinct: registry.isExtinct(id),
        populationHistory: registry.populationHistoryOf(id),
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
      wraparound: tickWorld.bounds.wraparound,
      environment: tickWorld.environment,
      species: snapshotSpecies,
      populationSampleIntervalTicks: registry.populationSampleIntervalTicks,
      boids: snapshotBoids,
      obstacles: obstacles.map(({ x, y, radius }) => ({ x, y, radius })),
      foodPatches: (foodPatchSnapshots ??= food.patches
        .filter((patch) => !isFertileGround(patch))
        .map(({ x, y, radius, moreDiscs, richness, foodCap }) => ({
          x,
          y,
          radius,
          moreDiscs,
          richness,
          foodCap,
        }))),
      fertileGround: food.patches.filter(isFertileGround).map((ground) => ({
        x: ground.x,
        y: ground.y,
        radius: ground.radius,
        energy: ground.energyToGrow + ground.energy,
        energyFaded: ground.energyFaded,
      })),
      thickets: thickets.shapes,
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
      for (let i = 0; i < ticks; i++) nextTick();
    },

    snapshot() {
      latestSnapshot ??= takeSnapshot();
      return latestSnapshot;
    },
  };
}

/** What a Boid eating Food of `foodRichness` is eating: a Carcass when that is 0. */
function eatingWhatOf(foodRichness: number): EatingWhatSnapshot {
  return foodRichness > 0 ? { type: "food", richness: foodRichness } : EATING_CARCASS;
}

/** Removes every Boid inside `brush`, telling `removed` of each one's Species. */
function removeBoids(boids: BoidBuffers, brush: Disc, removed: (speciesId: number) => void): void {
  const radiusSquared = brush.radius * brush.radius;
  keepBoids(boids, (i) => {
    const dx = (boids.x[i] ?? 0) - brush.x;
    const dy = (boids.y[i] ?? 0) - brush.y;
    if (dx * dx + dy * dy > radiusSquared) return true;
    removed(boids.species[i] ?? 0);
    return false;
  });
}
