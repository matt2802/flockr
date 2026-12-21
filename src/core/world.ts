import { createRandom, type Random } from "./random";
import { attitudeTowardsBoid } from "./attitudes";
import { biteBoids, CONTACT_CELL_SIZE, createBiteLedger } from "./bites";
import {
  biteCarcasses,
  createCarcassSupply,
  fadeCarcasses,
  indexCarcasses,
  leaveCarcass,
  type CarcassSupply,
} from "./carcasses";
import { nearestOffset } from "./geometry";
import { createNeighbourGrid, type NeighbourGrid } from "./neighbourGrid";
import { findNearestInSight, type Sighting } from "./sight";
import { changeEnvironment, type Environment } from "./environment";
import {
  createFoodSupply,
  eatFood,
  eraseFoodPatches,
  fillFoodPatch,
  indexFood,
  paintFoodPatch,
  regrowFood,
  type FoodGround,
  type FoodPatch,
  type FoodSupply,
} from "./food";
import {
  constrainGenome,
  mutateGenome,
  TRAIT_COUNT,
  TRAIT_INDEX,
  TRAIT_NAMES,
  type Genome,
} from "./genome";
import {
  AVOIDANCE_LOOKAHEAD,
  BOID_MAX_TURN_RADIANS_PER_TICK,
  BOID_WANDER_RADIANS_PER_TICK,
  DEFAULT_ENVIRONMENT,
  DEFAULT_SEED,
  DEFAULT_SPECIES,
  GROUP_RANGE,
  INITIAL_ENERGY,
  BASE_LIVING_ENERGY_PER_TICK,
  MOVEMENT_ENERGY_PER_UNIT,
  OBSTACLE_CLEARANCE,
  REPRODUCTION_ENERGY,
  SEPARATION_RANGE,
  TRAIT_ENERGY_PER_TICK,
  WALL_AVOIDANCE_WEIGHT,
} from "./tunables";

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
  /** How many Boids to scatter at random positions and headings, shared in turn between Species. */
  readonly boidCount?: number;
  /** Boids placed exactly, added before the scattered ones. */
  readonly boids?: readonly BoidPlacement[];
  /** Whether Boids leaving one edge reappear on the opposite one. Off by default: the edges are Walls. */
  readonly wraparound?: boolean;
  /** Obstacles the World starts with. Boids that would start inside one are moved out of it. */
  readonly obstacles?: readonly Obstacle[];
  /** The Environment the World starts with. Settings it leaves out take their defaults. */
  readonly environment?: Partial<Environment>;
  /** Food Patches the World starts with, already full of Food so that it opens alive. */
  readonly foodPatches?: readonly FoodPatch[];
}

/**
 * A solid disc that Boids steer around and never enter. Drawing overlapping discs builds larger
 * shapes. Obstacles don't wrap: with wraparound on, the part of one beyond an edge is simply gone.
 */
export interface Obstacle {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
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
}

/** A Species as the World knows it. */
interface Species {
  readonly name: string;
  readonly colour: string;
  readonly seed: Genome;
  /** Whether it has ever had a Boid, which tells an Extinct Species from one not yet Spawned. */
  hasLived: boolean;
  /** Its population at every population sample so far; see `populationSampleIntervalTicks`. */
  readonly populationHistory: number[];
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
  /** The Energy it starts with; a Spawned Boid's by default. At zero or below it dies on its first tick. */
  readonly energy?: number;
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
       * Changes the Environment settings given, each kept inside its bounds, and leaves the rest
       * as they are. No Genome changes.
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
  /** The Boid's store of life. Living and moving spend it; it dies when it reaches zero. */
  readonly energy: number;
  /**
   * How many Reproductions separate the Boid from the one originally Spawned: 0 for a Spawned or
   * placed Boid, its parent's plus one for a Child.
   */
  readonly lineageDepth: number;
}

export interface SpeciesSnapshot {
  readonly id: number;
  readonly name: string;
  readonly colour: string;
  /** The Genome the Species' Spawned Boids start from. */
  readonly seed: Genome;
  /** How many living Boids the Species has. */
  readonly population: number;
  /** Each Trait averaged over the Species' living Boids; null when it has none. */
  readonly averageTraits: Genome | null;
  /** The highest Lineage Depth among the Species' living Boids; 0 when it has none. */
  readonly deepestLineageDepth: number;
  /**
   * Its population at ticks 0, I, 2I… up to the latest sample, where I is the snapshot's
   * `populationSampleIntervalTicks`. Zero for samples taken before the Species was created.
   */
  readonly populationHistory: readonly number[];
  /**
   * True once the Species has had Boids and has none left. It stays listed, and Spawning it again
   * brings it back. A Species that has never had a Boid isn't Extinct.
   */
  readonly extinct: boolean;
}

/** A Food Patch, with the most Food it can hold at once. */
export interface FoodPatchSnapshot extends FoodPatch {
  readonly foodCap: number;
}

/** One Food, a stationary resource a Boid eats for Energy. */
export interface FoodSnapshot {
  readonly x: number;
  readonly y: number;
}

/** The remains a Boid leaves on Death, which fade over time and are eaten by Biting. */
export interface CarcassSnapshot {
  readonly x: number;
  readonly y: number;
  /** The Species of the Boid that died. Its own Species never Bites it. */
  readonly speciesId: number;
  /** The dead Boid's size Trait, the radius its Carcass reaches. */
  readonly size: number;
  /** The Energy it still holds, which fading and Bites take away. */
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
  /** Absent until the user brings the Player into the World. */
  readonly player?: PlayerSnapshot;
}

export interface World {
  /** Queues an action for its tick. Throws a RangeError if that tick has already run. */
  submit(action: Action): void;
  advance(ticks: number): void;
  snapshot(): WorldSnapshot;
}

const TWO_PI = Math.PI * 2;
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
  const boidCount = conditions.boidCount ?? 0;
  const boids = createBoidBuffers(Math.max(MIN_BOID_CAPACITY, placements.length + boidCount));
  // Cells sized to a typical Sight range keep most lookups to the nine cells around a Boid.
  const grid = createNeighbourGrid(width, height, DEFAULT_SEED.sightRange);
  const contactGrid = createNeighbourGrid(width, height, CONTACT_CELL_SIZE);
  const bites = createBiteLedger();
  const carcassBites = createBiteLedger();
  const species: Species[] = (conditions.species ?? [DEFAULT_SPECIES]).map(createSpecies);
  const obstacles: Obstacle[] = [];
  const food = createFoodSupply(width, height);
  const carcasses = createCarcassSupply(width, height);
  const foodGround: FoodGround = (x, y) => isFree(obstacles, width, height, x, y);
  const pendingActions: Action[] = [];
  let tick = 0;
  let wraparound = conditions.wraparound ?? false;
  const player: PlayerState = { present: false, x: 0, y: 0 };
  let environment = changeEnvironment(DEFAULT_ENVIRONMENT, conditions.environment ?? {});
  let populationSampleIntervalTicks = INITIAL_POPULATION_SAMPLE_INTERVAL_TICKS;

  if (species.length === 0 && placements.length + boidCount > 0) {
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
    );
  }
  for (let i = 0; i < boidCount; i++) {
    const speciesId = i % species.length;
    addBoidOutsideObstacles(
      speciesId,
      seedOf(speciesId),
      random() * width,
      random() * height,
      random() * TWO_PI,
    );
  }

  // After the Boids, so that Food draws from the random generator without moving any of them.
  for (const patch of conditions.foodPatches ?? []) {
    if (!(patch.radius > 0)) throw new RangeError("A Food Patch needs a positive radius");
    paintFoodPatch(food, patch);
    fillFoodPatch(food, food.patches.length - 1, foodGround, random);
  }

  samplePopulations();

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
    energy = INITIAL_ENERGY,
  ): void {
    const point = nearestFreePoint(
      obstacles,
      width,
      height,
      clamp(x, 0, width),
      clamp(y, 0, height),
    );
    if (!point) return;
    addBoid(boids, speciesId, genome, energy, point.x, point.y, headingRadians);
    const added = species[speciesId];
    if (added) added.hasLived = true;
  }

  function apply(action: Action): void {
    switch (action.type) {
      case "createSpecies": {
        const created = createSpecies(action);
        // It had no Boids at the samples taken before it existed.
        const samplesSoFar = species[0]?.populationHistory.length ?? 0;
        for (let k = 0; k < samplesSoFar; k++) created.populationHistory.push(0);
        species.push(created);
        break;
      }
      case "spawn":
        if (hasSpecies(action.speciesId)) spawn(action);
        break;
      case "removeBoids":
        removeBoids(boids, action.x, action.y, action.radius);
        break;
      case "placeObstacle":
        if (action.radius > 0) {
          obstacles.push({ x: action.x, y: action.y, radius: action.radius });
          moveBoidsOutOfObstacles(boids, obstacles, width, height);
        }
        break;
      case "removeObstacles":
        removeObstacles(obstacles, action.x, action.y, action.radius);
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
        eraseFoodPatches(food, action.x, action.y, action.radius);
        break;
      case "setWraparound":
        wraparound = action.wraparound;
        break;
      case "setEnvironment":
        environment = changeEnvironment(environment, action.environment);
        break;
    }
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

  function step(): void {
    while (pendingActions[0]?.tick === tick) {
      const action = pendingActions.shift();
      if (action) apply(action);
    }
    indexFood(food);
    indexCarcasses(carcasses);
    steerBoids(boids, grid, obstacles, food, carcasses, player, width, height, wraparound);
    moveBoids(boids, obstacles, width, height, wraparound, random);
    // Before spending, so that a Boid that reaches Food on its last legs is saved by it.
    eatFood(food, boids, wraparound);
    // Also before spending, so that a Boid drained to nothing by Bites dies this tick.
    biteBoids(boids, contactGrid, bites, width, height, wraparound);
    biteCarcasses(carcasses, boids, carcassBites, wraparound);
    // Before this tick's Deaths, so that a new Carcass starts out holding all it was left with.
    fadeCarcasses(carcasses, environment.carcassFadeTicks);
    spendEnergy(boids, environment, carcasses);
    reproduceBoids(boids, environment, random);
    regrowFood(food, environment.foodRegrowthRate, foodGround, random);
    tick++;
    if (tick % populationSampleIntervalTicks === 0) samplePopulations();
  }

  function samplePopulations(): void {
    const populations = countPopulations(boids, species.length);
    species.forEach((entry, id) => entry.populationHistory.push(populations[id] ?? 0));
    if ((species[0]?.populationHistory.length ?? 0) <= MAX_POPULATION_SAMPLES) return;
    // Keep the samples at even multiples of the interval, then sample half as often.
    for (const { populationHistory } of species) {
      let kept = 0;
      for (let k = 0; k < populationHistory.length; k += 2) {
        populationHistory[kept++] = populationHistory[k] ?? 0;
      }
      populationHistory.length = kept;
    }
    populationSampleIntervalTicks *= 2;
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
      for (let i = 0; i < ticks; i++) step();
    },

    snapshot() {
      const populations = species.map(() => 0);
      const deepestLineageDepths = species.map(() => 0);
      // Running Trait totals per Species, in TRAIT_NAMES order, for the averages.
      const traitTotals = species.map(() => new Float64Array(TRAIT_COUNT));
      const snapshotBoids: BoidSnapshot[] = [];
      for (let i = 0; i < boids.count; i++) {
        const speciesId = boids.species[i] ?? 0;
        populations[speciesId] = (populations[speciesId] ?? 0) + 1;
        const lineageDepth = boids.lineageDepth[i] ?? 0;
        deepestLineageDepths[speciesId] = Math.max(
          deepestLineageDepths[speciesId] ?? 0,
          lineageDepth,
        );
        const totals = traitTotals[speciesId];
        for (let t = 0; totals && t < TRAIT_COUNT; t++) {
          totals[t] = (totals[t] ?? 0) + (boids.traits[i * TRAIT_COUNT + t] ?? 0);
        }
        snapshotBoids.push({
          speciesId,
          x: boids.x[i] ?? 0,
          y: boids.y[i] ?? 0,
          headingRadians: boids.heading[i] ?? 0,
          genome: genomeOf(boids, i),
          energy: boids.energy[i] ?? 0,
          lineageDepth,
        });
      }
      const snapshotSpecies = species.map(
        ({ name, colour, seed, hasLived, populationHistory }, id) => {
          const population = populations[id] ?? 0;
          return {
            id,
            name,
            colour,
            seed: { ...seed },
            population,
            averageTraits:
              population === 0
                ? null
                : averageGenome(traitTotals[id] ?? new Float64Array(), population),
            deepestLineageDepth: deepestLineageDepths[id] ?? 0,
            extinct: hasLived && population === 0,
            populationHistory: [...populationHistory],
          };
        },
      );
      return {
        tick,
        width,
        height,
        wraparound,
        environment: { ...environment },
        species: snapshotSpecies,
        populationSampleIntervalTicks,
        boids: snapshotBoids,
        obstacles: obstacles.map(({ x, y, radius }) => ({ x, y, radius })),
        foodPatches: food.patches.map(({ x, y, radius, foodCap }) => ({ x, y, radius, foodCap })),
        food: Array.from({ length: food.count }, (_, k) => ({
          x: food.x[k] ?? 0,
          y: food.y[k] ?? 0,
        })),
        carcasses: Array.from({ length: carcasses.count }, (_, c) => ({
          x: carcasses.x[c] ?? 0,
          y: carcasses.y[c] ?? 0,
          speciesId: carcasses.species[c] ?? 0,
          size: carcasses.size[c] ?? 0,
          energy: carcasses.energy[c] ?? 0,
          energyAtDeath: carcasses.energyAtDeath[c] ?? 0,
        })),
        ...(player.present && { player: { x: player.x, y: player.y } }),
      };
    },
  };
}

function createSpecies({ name, colour, seed }: SpeciesDefinition): Species {
  return {
    name,
    colour,
    seed: constrainGenome(seed ?? {}),
    hasLived: false,
    populationHistory: [],
  };
}

/** How many living Boids each of the first `speciesCount` Species has, by Species id. */
function countPopulations(boids: BoidBuffers, speciesCount: number): number[] {
  const populations = new Array<number>(speciesCount).fill(0);
  for (let i = 0; i < boids.count; i++) {
    const speciesId = boids.species[i] ?? 0;
    populations[speciesId] = (populations[speciesId] ?? 0) + 1;
  }
  return populations;
}

/** Where the Player is, kept as plain fields the hot path can read without allocating. */
interface PlayerState {
  present: boolean;
  x: number;
  y: number;
}

// Boids live in parallel typed arrays, reused across ticks, to keep the hot path allocation-free.
interface BoidBuffers {
  count: number;
  species: Int32Array;
  /** Each Boid's Genome: TRAIT_COUNT values per Boid, in TRAIT_NAMES order. */
  traits: Float64Array;
  energy: Float64Array;
  /**
   * The Energy each Boid spends per tick on living and on its physical Traits, worked out once
   * when it is added, since its Genome never changes. Moving is charged separately, because the
   * Environment's movement cost can change while it lives.
   */
  livingEnergyPerTick: Float64Array;
  lineageDepth: Int32Array;
  x: Float64Array;
  y: Float64Array;
  heading: Float64Array;
  /** How far the Flocking Rules turn each Boid this tick, worked out before any Boid moves. */
  turn: Float64Array;
  // Unit vectors of each Boid's heading at the start of the tick, so neighbours reuse them.
  forwardX: Float64Array;
  forwardY: Float64Array;
  /**
   * How many Boids each Boid's group holds, itself included, for the group size Cue. Counted
   * during steering into `nextGroupSize` and swapped in afterwards, so it is a tick old when read:
   * every Boid then reads the same counts whatever order Boids are visited in.
   */
  groupSize: Float64Array;
  nextGroupSize: Float64Array;
}

function createBoidBuffers(capacity: number): BoidBuffers {
  return {
    count: 0,
    species: new Int32Array(capacity),
    traits: new Float64Array(capacity * TRAIT_COUNT),
    energy: new Float64Array(capacity),
    livingEnergyPerTick: new Float64Array(capacity),
    lineageDepth: new Int32Array(capacity),
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    heading: new Float64Array(capacity),
    turn: new Float64Array(capacity),
    forwardX: new Float64Array(capacity),
    forwardY: new Float64Array(capacity),
    groupSize: new Float64Array(capacity),
    nextGroupSize: new Float64Array(capacity),
  };
}

function addBoid(
  boids: BoidBuffers,
  speciesId: number,
  genome: Genome,
  energy: number,
  x: number,
  y: number,
  headingRadians: number,
  lineageDepth = 0,
): void {
  if (boids.count === boids.x.length) {
    const capacity = boids.x.length * 2;
    boids.species = growInt32(boids.species, capacity);
    boids.traits = grow(boids.traits, capacity * TRAIT_COUNT);
    boids.energy = grow(boids.energy, capacity);
    boids.livingEnergyPerTick = grow(boids.livingEnergyPerTick, capacity);
    boids.lineageDepth = growInt32(boids.lineageDepth, capacity);
    boids.x = grow(boids.x, capacity);
    boids.y = grow(boids.y, capacity);
    boids.heading = grow(boids.heading, capacity);
    boids.turn = grow(boids.turn, capacity);
    boids.forwardX = grow(boids.forwardX, capacity);
    boids.forwardY = grow(boids.forwardY, capacity);
    boids.groupSize = grow(boids.groupSize, capacity);
    boids.nextGroupSize = grow(boids.nextGroupSize, capacity);
  }
  boids.species[boids.count] = speciesId;
  const base = boids.count * TRAIT_COUNT;
  TRAIT_NAMES.forEach((name, t) => {
    boids.traits[base + t] = genome[name];
  });
  boids.energy[boids.count] = energy;
  boids.livingEnergyPerTick[boids.count] = livingEnergyPerTickOf(genome);
  boids.lineageDepth[boids.count] = lineageDepth;
  boids.x[boids.count] = x;
  boids.y[boids.count] = y;
  boids.heading[boids.count] = headingRadians;
  // Counted properly from its first tick of steering; until then it reads as alone.
  boids.groupSize[boids.count] = 1;
  boids.count++;
}

/** The Energy a Boid with `genome` spends per tick on living and on its physical Traits. */
function livingEnergyPerTickOf(genome: Genome): number {
  let energyPerTick = BASE_LIVING_ENERGY_PER_TICK;
  for (const name of TRAIT_NAMES)
    energyPerTick += genome[name] * (TRAIT_ENERGY_PER_TICK[name] ?? 0);
  return energyPerTick;
}

/**
 * Charges every Boid for living, for its physical Traits and for moving, then removes each Boid
 * whose Energy has run out (Death), leaving its Carcass where it died. Every Boid moves at its full
 * speed each tick, so its movement charge depends on its Genome and the Environment alone, never
 * on where it went.
 */
function spendEnergy(boids: BoidBuffers, environment: Environment, carcasses: CarcassSupply): void {
  const { energy, livingEnergyPerTick, traits } = boids;
  const energyPerUnitMoved = MOVEMENT_ENERGY_PER_UNIT * environment.movementCost;
  let deaths = 0;
  for (let i = 0; i < boids.count; i++) {
    const speed = traits[i * TRAIT_COUNT + SPEED] ?? 0;
    const left = (energy[i] ?? 0) - (livingEnergyPerTick[i] ?? 0) - speed * energyPerUnitMoved;
    energy[i] = left;
    if (left <= 0) deaths++;
  }
  // Deaths are rare next to ticks, so the closure that compacts the buffers is made only then.
  if (deaths === 0) return;
  keepBoids(boids, (i) => {
    const left = energy[i] ?? 0;
    if (left > 0) return true;
    leaveCarcass(
      carcasses,
      boids.x[i] ?? 0,
      boids.y[i] ?? 0,
      boids.species[i] ?? 0,
      traits[i * TRAIT_COUNT + SIZE] ?? 0,
      left,
    );
    return false;
  });
}

/**
 * Splits every Boid with enough Energy into itself and a Child of its Species, sharing the Energy
 * evenly so none is made or lost. The Child's Genome is its parent's with Mutations at the
 * Environment's mutation rate. It starts where its parent is, facing a random way so the two part.
 * Children made this tick wait until the next to reproduce in turn.
 */
function reproduceBoids(boids: BoidBuffers, environment: Environment, random: Random): void {
  const parents = boids.count;
  for (let i = 0; i < parents; i++) {
    const energy = boids.energy[i] ?? 0;
    if (energy < REPRODUCTION_ENERGY) continue;
    const shared = energy / 2;
    boids.energy[i] = shared;
    addBoid(
      boids,
      boids.species[i] ?? 0,
      mutateGenome(genomeOf(boids, i), environment.mutationRate, random),
      shared,
      boids.x[i] ?? 0,
      boids.y[i] ?? 0,
      random() * TWO_PI,
      (boids.lineageDepth[i] ?? 0) + 1,
    );
  }
}

/** A copy of Boid `index`'s Genome, for the snapshot. */
function genomeOf(boids: BoidBuffers, index: number): Genome {
  const base = index * TRAIT_COUNT;
  const genome = { ...DEFAULT_SEED };
  TRAIT_NAMES.forEach((name, t) => {
    genome[name] = boids.traits[base + t] ?? 0;
  });
  return genome;
}

/** The Genome whose Traits are `totals`, in TRAIT_NAMES order, divided by `count`. */
function averageGenome(totals: Float64Array, count: number): Genome {
  const genome = { ...DEFAULT_SEED };
  TRAIT_NAMES.forEach((name, t) => {
    genome[name] = (totals[t] ?? 0) / count;
  });
  return genome;
}

/** Removes every Boid within `radius` of (x, y). */
function removeBoids(boids: BoidBuffers, x: number, y: number, radius: number): void {
  const radiusSquared = radius * radius;
  keepBoids(boids, (i) => {
    const dx = (boids.x[i] ?? 0) - x;
    const dy = (boids.y[i] ?? 0) - y;
    return dx * dx + dy * dy > radiusSquared;
  });
}

/**
 * Moves each Boid inside an Obstacle to the nearest point outside them all, removing any Boid
 * that has nowhere to go because Obstacles fill the World.
 */
function moveBoidsOutOfObstacles(
  boids: BoidBuffers,
  obstacles: readonly Obstacle[],
  width: number,
  height: number,
): void {
  keepBoids(boids, (i) => {
    const point = nearestFreePoint(obstacles, width, height, boids.x[i] ?? 0, boids.y[i] ?? 0);
    if (!point) return false;
    boids.x[i] = point.x;
    boids.y[i] = point.y;
    return true;
  });
}

/** Keeps the Boids `keep` accepts, visited once each, and their order so replays match. */
function keepBoids(boids: BoidBuffers, keep: (index: number) => boolean): void {
  let kept = 0;
  for (let i = 0; i < boids.count; i++) {
    if (!keep(i)) continue;
    boids.species[kept] = boids.species[i] ?? 0;
    boids.traits.copyWithin(kept * TRAIT_COUNT, i * TRAIT_COUNT, (i + 1) * TRAIT_COUNT);
    boids.energy[kept] = boids.energy[i] ?? 0;
    boids.livingEnergyPerTick[kept] = boids.livingEnergyPerTick[i] ?? 0;
    boids.lineageDepth[kept] = boids.lineageDepth[i] ?? 0;
    boids.x[kept] = boids.x[i] ?? 0;
    boids.y[kept] = boids.y[i] ?? 0;
    boids.heading[kept] = boids.heading[i] ?? 0;
    boids.groupSize[kept] = boids.groupSize[i] ?? 1;
    kept++;
  }
  boids.count = kept;
}

/** Removes every Obstacle that overlaps the disc of `radius` around (x, y), keeping the rest in order. */
function removeObstacles(obstacles: Obstacle[], x: number, y: number, radius: number): void {
  let kept = 0;
  for (const obstacle of obstacles) {
    if (Math.hypot(obstacle.x - x, obstacle.y - y) < obstacle.radius + radius) continue;
    obstacles[kept++] = obstacle;
  }
  obstacles.length = kept;
}

// How far outside an Obstacle's edge a Boid is put when pushed out, so rounding can't leave it a
// hair inside.
const OBSTACLE_EDGE_GAP = 0.01;
// Points tried around each Obstacle's edge when the nearest edge point lies inside another.
const EDGE_SAMPLES = 32;

/** The first Obstacle with (x, y) strictly inside it, if any. */
function obstacleContaining(
  obstacles: readonly Obstacle[],
  x: number,
  y: number,
): Obstacle | undefined {
  for (let k = 0; k < obstacles.length; k++) {
    const obstacle = obstacles[k];
    if (!obstacle) continue;
    const dx = x - obstacle.x;
    const dy = y - obstacle.y;
    if (dx * dx + dy * dy < obstacle.radius * obstacle.radius) return obstacle;
  }
  return undefined;
}

function isFree(
  obstacles: readonly Obstacle[],
  width: number,
  height: number,
  x: number,
  y: number,
): boolean {
  return (
    x >= 0 &&
    x <= width &&
    y >= 0 &&
    y <= height &&
    obstacleContaining(obstacles, x, y) === undefined
  );
}

/**
 * The point nearest (x, y), itself if it qualifies, that lies inside the World and outside every
 * Obstacle; undefined if there is none. Outside the hot path, so it searches simply: just past the
 * edge of each Obstacle, straight out from (x, y) and at evenly spaced points around it.
 */
function nearestFreePoint(
  obstacles: readonly Obstacle[],
  width: number,
  height: number,
  x: number,
  y: number,
): { x: number; y: number } | undefined {
  if (isFree(obstacles, width, height, x, y)) return { x, y };
  let nearest: { x: number; y: number } | undefined;
  let nearestDistance = Infinity;
  const consider = (candidateX: number, candidateY: number) => {
    const distance = Math.hypot(candidateX - x, candidateY - y);
    if (distance < nearestDistance && isFree(obstacles, width, height, candidateX, candidateY)) {
      nearest = { x: candidateX, y: candidateY };
      nearestDistance = distance;
    }
  };
  for (const obstacle of obstacles) {
    const reach = obstacle.radius + OBSTACLE_EDGE_GAP;
    const dx = x - obstacle.x;
    const dy = y - obstacle.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 0) {
      consider(obstacle.x + (dx / distance) * reach, obstacle.y + (dy / distance) * reach);
    }
    for (let s = 0; s < EDGE_SAMPLES; s++) {
      const angle = (s / EDGE_SAMPLES) * TWO_PI;
      consider(obstacle.x + Math.cos(angle) * reach, obstacle.y + Math.sin(angle) * reach);
    }
  }
  return nearest;
}

function growInt32(buffer: Int32Array, capacity: number): Int32Array {
  const grown = new Int32Array(capacity);
  grown.set(buffer);
  return grown;
}

function grow(buffer: Float64Array, capacity: number): Float64Array {
  const grown = new Float64Array(capacity);
  grown.set(buffer);
  return grown;
}

// Where each Trait the hot path reads sits within a Boid's stretch of the Trait buffer.
const SPEED = TRAIT_INDEX.speed;
const SIZE = TRAIT_INDEX.size;
const SIGHT_RANGE = TRAIT_INDEX.sightRange;
const SIGHT_CONE_WIDTH = TRAIT_INDEX.sightConeWidthRadians;
const SEPARATION_WEIGHT = TRAIT_INDEX.separationWeight;
const ALIGNMENT_WEIGHT = TRAIT_INDEX.alignmentWeight;
const COHESION_WEIGHT = TRAIT_INDEX.cohesionWeight;
const PLAYER_ATTITUDE = TRAIT_INDEX.playerAttitude;
const FOOD_ATTITUDE = TRAIT_INDEX.foodAttitude;
const CARCASS_ATTITUDE = TRAIT_INDEX.carcassAttitude;
const GROUP_RANGE_SQUARED = GROUP_RANGE * GROUP_RANGE;

/**
 * Works out how far each Boid turns this tick: separation, alignment and cohesion from the
 * flockmates (Boids of its own Species) in its Sight, its Attitudes towards the other Boids, the
 * nearest Food, the nearest Carcass and the Player it sees, pushed away from nearby Walls, and
 * overruled by an Obstacle in its path. Every Boid steers from the same start-of-tick state, so
 * the order Boids are visited in never changes the outcome.
 */
function steerBoids(
  boids: BoidBuffers,
  grid: NeighbourGrid,
  obstacles: readonly Obstacle[],
  food: FoodSupply,
  carcasses: CarcassSupply,
  player: Readonly<PlayerState>,
  width: number,
  height: number,
  wraparound: boolean,
): void {
  const sighting: Sighting = { dx: 0, dy: 0, distance: 0 };
  const {
    species: speciesIds,
    x: xs,
    y: ys,
    heading: headings,
    turn: turns,
    forwardX: forwardXs,
    forwardY: forwardYs,
    nextGroupSize,
    traits,
  } = boids;
  for (let i = 0; i < boids.count; i++) {
    const heading = headings[i] ?? 0;
    forwardXs[i] = Math.cos(heading);
    forwardYs[i] = Math.sin(heading);
  }
  grid.rebuild(xs, ys, boids.count);
  // Read after rebuilding, which may have replaced the buffer to fit more Boids.
  const found = grid.found;

  for (let i = 0; i < boids.count; i++) {
    const x = xs[i] ?? 0;
    const y = ys[i] ?? 0;
    const heading = headings[i] ?? 0;
    const forwardX = forwardXs[i] ?? 0;
    const forwardY = forwardYs[i] ?? 0;
    const speciesId = speciesIds[i];
    const traitBase = i * TRAIT_COUNT;
    const sightRange = traits[traitBase + SIGHT_RANGE] ?? 0;
    const sightRangeSquared = sightRange * sightRange;
    // Another Boid is inside the Sight cone when the angle to it is at most half the cone width.
    const sightConeMinCosine = Math.cos((traits[traitBase + SIGHT_CONE_WIDTH] ?? 0) / 2);

    let seen = 0;
    let separationX = 0;
    let separationY = 0;
    let headingSumX = 0;
    let headingSumY = 0;
    let offsetSumX = 0;
    let offsetSumY = 0;

    // The pull of the other Species' Boids in Sight, each by the Boid's Attitude towards it.
    let attitudeX = 0;
    let attitudeY = 0;

    let groupSize = 1;

    // Reach far enough for both Sight and the Boid's group, which ignores Sight.
    const reach = sightRange > GROUP_RANGE ? sightRange : GROUP_RANGE;
    const candidates = grid.collectNear(x, y, reach, wraparound);
    for (let c = 0; c < candidates; c++) {
      const j = found[c] ?? 0;
      if (j === i) continue;
      let dx = (xs[j] ?? 0) - x;
      let dy = (ys[j] ?? 0) - y;
      if (wraparound) {
        // The nearest copy of another Boid may be across the edge.
        dx = nearestOffset(dx, width);
        dy = nearestOffset(dy, height);
      }
      const distanceSquared = dx * dx + dy * dy;
      const ownSpecies = speciesIds[j] === speciesId;
      if (ownSpecies && distanceSquared <= GROUP_RANGE_SQUARED) groupSize++;
      if (distanceSquared > sightRangeSquared || distanceSquared === 0) continue;
      const distance = Math.sqrt(distanceSquared);
      if ((dx * forwardX + dy * forwardY) / distance < sightConeMinCosine) continue;

      if (!ownSpecies) {
        // Another Species: a Boid recognises only its own, so it responds to this one's Cues.
        const attitude = attitudeTowardsBoid(boids, i, j, dx, dy, distance);
        attitudeX += (attitude * dx) / distance;
        attitudeY += (attitude * dy) / distance;
        continue;
      }

      // Flocking Rules apply only towards a Boid's own Species.
      seen++;
      if (distance < SEPARATION_RANGE) {
        // Push away harder the closer the flockmate is, fading to nothing at the separation range.
        const push = (1 - distance / SEPARATION_RANGE) / distance;
        separationX -= dx * push;
        separationY -= dy * push;
      }
      headingSumX += forwardXs[j] ?? 0;
      headingSumY += forwardYs[j] ?? 0;
      offsetSumX += dx;
      offsetSumY += dy;
    }
    nextGroupSize[i] = groupSize;

    const avoidHeading = obstacleAvoidanceHeading(obstacles, x, y, forwardX, forwardY);
    let desiredHeading: number;
    if (!Number.isNaN(avoidHeading)) {
      // An Obstacle dead ahead outranks the flock: hitting it would be worse than straying.
      desiredHeading = avoidHeading;
    } else {
      let desiredX = forwardX;
      let desiredY = forwardY;
      let steered = false;
      if (seen > 0) {
        const separationWeight = traits[traitBase + SEPARATION_WEIGHT] ?? 0;
        const alignmentWeight = traits[traitBase + ALIGNMENT_WEIGHT] ?? 0;
        const cohesionWeight = traits[traitBase + COHESION_WEIGHT] ?? 0;
        desiredX +=
          separationWeight * separationX +
          alignmentWeight * (headingSumX / seen - forwardX) +
          (cohesionWeight * offsetSumX) / seen / sightRange;
        desiredY +=
          separationWeight * separationY +
          alignmentWeight * (headingSumY / seen - forwardY) +
          (cohesionWeight * offsetSumY) / seen / sightRange;
        steered = true;
      }
      if (attitudeX !== 0 || attitudeY !== 0) {
        desiredX += attitudeX;
        desiredY += attitudeY;
        steered = true;
      }
      const foodAttitude = traits[traitBase + FOOD_ATTITUDE] ?? 0;
      if (
        foodAttitude !== 0 &&
        findNearestInSight(
          food,
          x,
          y,
          forwardX,
          forwardY,
          sightRange,
          sightConeMinCosine,
          wraparound,
          sighting,
        )
      ) {
        // Only the nearest Food pulls, so a Boid heads for one at a time rather than for the
        // middle of a Patch, and a full Patch pulls no harder than a single Food.
        const { dx, dy, distance } = sighting;
        desiredX += (foodAttitude * dx) / distance;
        desiredY += (foodAttitude * dy) / distance;
        steered = true;
      }
      const carcassAttitude = traits[traitBase + CARCASS_ATTITUDE] ?? 0;
      if (
        carcassAttitude !== 0 &&
        findNearestInSight(
          carcasses,
          x,
          y,
          forwardX,
          forwardY,
          sightRange,
          sightConeMinCosine,
          wraparound,
          sighting,
          speciesId,
        )
      ) {
        // Like Food, only the nearest pulls. Carcasses of its own Species are skipped, since it
        // never Bites them.
        const { dx, dy, distance } = sighting;
        desiredX += (carcassAttitude * dx) / distance;
        desiredY += (carcassAttitude * dy) / distance;
        steered = true;
      }
      if (player.present) {
        let dx = player.x - x;
        let dy = player.y - y;
        if (wraparound) {
          dx = nearestOffset(dx, width);
          dy = nearestOffset(dy, height);
        }
        const distanceSquared = dx * dx + dy * dy;
        if (distanceSquared <= sightRangeSquared && distanceSquared > 0) {
          const distance = Math.sqrt(distanceSquared);
          const playerAttitude = traits[traitBase + PLAYER_ATTITUDE] ?? 0;
          if (
            playerAttitude !== 0 &&
            (dx * forwardX + dy * forwardY) / distance >= sightConeMinCosine
          ) {
            desiredX += (playerAttitude * dx) / distance;
            desiredY += (playerAttitude * dy) / distance;
            steered = true;
          }
        }
      }
      if (!wraparound) {
        // Each Wall within the lookahead pushes inwards, harder the closer it is.
        const pushX = wallPush(x) - wallPush(width - x);
        const pushY = wallPush(y) - wallPush(height - y);
        if (pushX !== 0 || pushY !== 0) {
          desiredX += WALL_AVOIDANCE_WEIGHT * pushX;
          desiredY += WALL_AVOIDANCE_WEIGHT * pushY;
          steered = true;
        }
      }
      // A Boid with nothing to steer by keeps its heading exactly, rather than whatever rounding
      // in the steering maths would give it.
      if (!steered) {
        turns[i] = 0;
        continue;
      }
      desiredHeading = Math.atan2(desiredY, desiredX);
    }

    const turn = wrapAngle(desiredHeading - heading);
    turns[i] = clamp(turn, -BOID_MAX_TURN_RADIANS_PER_TICK, BOID_MAX_TURN_RADIANS_PER_TICK);
  }

  // Every Boid has read last tick's group sizes; this tick's counts take over from the next.
  boids.nextGroupSize = boids.groupSize;
  boids.groupSize = nextGroupSize;
}

/** How hard a Wall `distance` away pushes a Boid: 0 beyond the lookahead, rising to 1 at the Wall. */
function wallPush(distance: number): number {
  return distance < AVOIDANCE_LOOKAHEAD ? 1 - distance / AVOIDANCE_LOOKAHEAD : 0;
}

/**
 * The heading that takes a Boid just clear of the nearest Obstacle its path runs into within the
 * lookahead, or NaN when its path is clear. Steering for the edge rather than straight away from
 * the Obstacle sends the Boid round it instead of back the way it came.
 */
function obstacleAvoidanceHeading(
  obstacles: readonly Obstacle[],
  x: number,
  y: number,
  forwardX: number,
  forwardY: number,
): number {
  let nearestEntry = Infinity;
  let heading = NaN;
  for (let k = 0; k < obstacles.length; k++) {
    const obstacle = obstacles[k];
    if (!obstacle) continue;
    const dx = obstacle.x - x;
    const dy = obstacle.y - y;
    const ahead = dx * forwardX + dy * forwardY;
    if (ahead <= 0) continue;
    const clearance = obstacle.radius + OBSTACLE_CLEARANCE;
    // Positive when the Obstacle's centre lies on the side the Boid turns to with a positive turn.
    const side = dy * forwardX - dx * forwardY;
    if (side >= clearance || side <= -clearance) continue;
    const entry = ahead - Math.sqrt(clearance * clearance - side * side);
    if (entry > AVOIDANCE_LOOKAHEAD || entry >= nearestEntry) continue;
    nearestEntry = entry;
    const distance = Math.sqrt(dx * dx + dy * dy);
    // The angle between the centre and a line just grazing the clearance circle; already inside
    // that circle, the best a Boid can do is run along it.
    const offset = distance > clearance ? Math.asin(clearance / distance) : Math.PI / 2;
    heading = Math.atan2(dy, dx) + (side > 0 ? -offset : offset);
  }
  return heading;
}

function moveBoids(
  boids: BoidBuffers,
  obstacles: readonly Obstacle[],
  width: number,
  height: number,
  wraparound: boolean,
  random: Random,
): void {
  const { x: xs, y: ys, heading: headings, turn: turns, traits } = boids;
  for (let i = 0; i < boids.count; i++) {
    let heading =
      (headings[i] ?? 0) + (turns[i] ?? 0) + (random() - 0.5) * 2 * BOID_WANDER_RADIANS_PER_TICK;
    const speed = traits[i * TRAIT_COUNT + SPEED] ?? 0;
    let x = (xs[i] ?? 0) + Math.cos(heading) * speed;
    let y = (ys[i] ?? 0) + Math.sin(heading) * speed;

    if (wraparound) {
      x = wrapCoordinate(x, width);
      y = wrapCoordinate(y, height);
    } else {
      // Walls reflect a Boid back in, mirroring its heading like a ball off a cushion.
      if (x < 0 || x > width) {
        x = clamp(x < 0 ? -x : 2 * width - x, 0, width);
        heading = Math.PI - heading;
      }
      if (y < 0 || y > height) {
        y = clamp(y < 0 ? -y : 2 * height - y, 0, height);
        heading = -heading;
      }
    }

    // Steering normally keeps Boids clear of Obstacles; this is the guarantee for when it can't.
    const obstacle = obstacleContaining(obstacles, x, y);
    if (obstacle) {
      // Slide along the Obstacle's edge: put the Boid just outside it, heading along the edge.
      const dx = x - obstacle.x;
      const dy = y - obstacle.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const normalX = distance > 0 ? dx / distance : 1;
      const normalY = distance > 0 ? dy / distance : 0;
      const reach = obstacle.radius + OBSTACLE_EDGE_GAP;
      const edgeX = obstacle.x + normalX * reach;
      const edgeY = obstacle.y + normalY * reach;
      if (isFree(obstacles, width, height, edgeX, edgeY)) {
        x = edgeX;
        y = edgeY;
        // Of the two directions along the edge, keep the one nearer the Boid's heading.
        const along = Math.sin(heading) * normalX - Math.cos(heading) * normalY;
        heading = along >= 0 ? Math.atan2(normalX, -normalY) : Math.atan2(-normalX, normalY);
      } else {
        // Wedged between Obstacles or against a Wall: stay put, where it is known to be free, and
        // turn back the way it came.
        x = xs[i] ?? 0;
        y = ys[i] ?? 0;
        heading += Math.PI;
      }
    }

    xs[i] = x;
    ys[i] = y;
    headings[i] = wrapAngle(heading);
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Brings a coordinate that has left the World back in from the opposite edge. */
function wrapCoordinate(value: number, size: number): number {
  if (value < 0) return value + size;
  if (value >= size) return value - size;
  return value;
}

function wrapAngle(radians: number): number {
  return radians - TWO_PI * Math.floor((radians + Math.PI) / TWO_PI);
}
