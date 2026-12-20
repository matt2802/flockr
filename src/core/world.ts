import { createRandom, type Random } from "./random";
import { createNeighbourGrid, type NeighbourGrid } from "./neighbourGrid";
import {
  ALIGNMENT_WEIGHT,
  BOID_MAX_TURN_RADIANS_PER_TICK,
  BOID_SPEED,
  BOID_WANDER_RADIANS_PER_TICK,
  COHESION_WEIGHT,
  DEFAULT_SPECIES,
  SEPARATION_RANGE,
  SEPARATION_WEIGHT,
  SIGHT_CONE_WIDTH_RADIANS,
  SIGHT_RANGE,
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
}

/** What the user chooses when creating a Species. */
export interface SpeciesDefinition {
  readonly name: string;
  /** A CSS hex colour such as "#7fd4ff" that tints the Species' Boids. */
  readonly colour: string;
}

/** Where a Boid starts, which way it faces and which Species it belongs to. */
export interface BoidPlacement {
  readonly x: number;
  readonly y: number;
  readonly headingRadians: number;
  /** Defaults to the first Species. */
  readonly speciesId?: number;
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
      readonly type: "setWraparound";
      readonly tick: number;
      readonly wraparound: boolean;
    };

type SpawnAction = Extract<Action, { type: "spawn" }>;

export interface BoidSnapshot {
  readonly speciesId: number;
  readonly x: number;
  readonly y: number;
  readonly headingRadians: number;
  /** How far the Boid can see, in World units. */
  readonly sightRange: number;
  /** Full width of the Boid's forward-facing Sight cone. */
  readonly sightConeWidthRadians: number;
}

export interface SpeciesSnapshot extends SpeciesDefinition {
  readonly id: number;
  /** How many living Boids the Species has. */
  readonly population: number;
}

export interface WorldSnapshot {
  readonly tick: number;
  readonly width: number;
  readonly height: number;
  /** True when the edges wrap around; false when they are Walls. */
  readonly wraparound: boolean;
  readonly species: readonly SpeciesSnapshot[];
  readonly boids: readonly BoidSnapshot[];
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

export function createWorld(conditions: InitialConditions): World {
  const { width, height } = conditions;
  const random = createRandom(conditions.randomSeed);
  const placements = conditions.boids ?? [];
  const boidCount = conditions.boidCount ?? 0;
  const boids = createBoidBuffers(Math.max(MIN_BOID_CAPACITY, placements.length + boidCount));
  const grid = createNeighbourGrid(width, height, SIGHT_RANGE);
  const species: SpeciesDefinition[] = (conditions.species ?? [DEFAULT_SPECIES]).map(
    ({ name, colour }) => ({ name, colour }),
  );
  const pendingActions: Action[] = [];
  let tick = 0;
  let wraparound = conditions.wraparound ?? false;

  if (species.length === 0 && placements.length + boidCount > 0) {
    throw new RangeError("A World with Boids needs at least one Species");
  }
  for (const placement of placements) {
    const speciesId = placement.speciesId ?? 0;
    if (!hasSpecies(speciesId)) {
      throw new RangeError(`A Boid was placed in Species ${speciesId}, which the World lacks`);
    }
    addBoid(
      boids,
      speciesId,
      clamp(placement.x, 0, width),
      clamp(placement.y, 0, height),
      placement.headingRadians,
    );
  }
  for (let i = 0; i < boidCount; i++) {
    addBoid(boids, i % species.length, random() * width, random() * height, random() * TWO_PI);
  }

  function hasSpecies(speciesId: number): boolean {
    return Number.isInteger(speciesId) && speciesId >= 0 && speciesId < species.length;
  }

  function apply(action: Action): void {
    switch (action.type) {
      case "createSpecies":
        species.push({ name: action.name, colour: action.colour });
        break;
      case "spawn":
        if (hasSpecies(action.speciesId)) spawn(action);
        break;
      case "removeBoids":
        removeBoids(boids, action.x, action.y, action.radius);
        break;
      case "setWraparound":
        wraparound = action.wraparound;
        break;
    }
  }

  function spawn({ speciesId, x, y, count = 1, radius = 0 }: SpawnAction): void {
    for (let i = 0; i < count; i++) {
      // Uniform over the brush's disc: the square root stops Boids bunching at its centre.
      const angle = random() * TWO_PI;
      const distance = radius * Math.sqrt(random());
      addBoid(
        boids,
        speciesId,
        clamp(x + Math.cos(angle) * distance, 0, width),
        clamp(y + Math.sin(angle) * distance, 0, height),
        random() * TWO_PI,
      );
    }
  }

  function step(): void {
    while (pendingActions[0]?.tick === tick) {
      const action = pendingActions.shift();
      if (action) apply(action);
    }
    steerBoids(boids, grid, width, height, wraparound);
    moveBoids(boids, width, height, wraparound, random);
    tick++;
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
      const snapshotBoids: BoidSnapshot[] = [];
      for (let i = 0; i < boids.count; i++) {
        const speciesId = boids.species[i] ?? 0;
        populations[speciesId] = (populations[speciesId] ?? 0) + 1;
        snapshotBoids.push({
          speciesId,
          x: boids.x[i] ?? 0,
          y: boids.y[i] ?? 0,
          headingRadians: boids.heading[i] ?? 0,
          sightRange: SIGHT_RANGE,
          sightConeWidthRadians: SIGHT_CONE_WIDTH_RADIANS,
        });
      }
      const snapshotSpecies = species.map((definition, id) => ({
        id,
        ...definition,
        population: populations[id] ?? 0,
      }));
      return { tick, width, height, wraparound, species: snapshotSpecies, boids: snapshotBoids };
    },
  };
}

// Boids live in parallel typed arrays, reused across ticks, to keep the hot path allocation-free.
interface BoidBuffers {
  count: number;
  species: Int32Array;
  x: Float64Array;
  y: Float64Array;
  heading: Float64Array;
  /** How far the Flocking Rules turn each Boid this tick, worked out before any Boid moves. */
  turn: Float64Array;
  // Unit vectors of each Boid's heading at the start of the tick, so neighbours reuse them.
  forwardX: Float64Array;
  forwardY: Float64Array;
}

function createBoidBuffers(capacity: number): BoidBuffers {
  return {
    count: 0,
    species: new Int32Array(capacity),
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    heading: new Float64Array(capacity),
    turn: new Float64Array(capacity),
    forwardX: new Float64Array(capacity),
    forwardY: new Float64Array(capacity),
  };
}

function addBoid(
  boids: BoidBuffers,
  speciesId: number,
  x: number,
  y: number,
  headingRadians: number,
): void {
  if (boids.count === boids.x.length) {
    const capacity = boids.x.length * 2;
    boids.species = growSpecies(boids.species, capacity);
    boids.x = grow(boids.x, capacity);
    boids.y = grow(boids.y, capacity);
    boids.heading = grow(boids.heading, capacity);
    boids.turn = grow(boids.turn, capacity);
    boids.forwardX = grow(boids.forwardX, capacity);
    boids.forwardY = grow(boids.forwardY, capacity);
  }
  boids.species[boids.count] = speciesId;
  boids.x[boids.count] = x;
  boids.y[boids.count] = y;
  boids.heading[boids.count] = headingRadians;
  boids.count++;
}

/** Removes every Boid within `radius` of (x, y), keeping the rest in order so replays match. */
function removeBoids(boids: BoidBuffers, x: number, y: number, radius: number): void {
  const radiusSquared = radius * radius;
  let kept = 0;
  for (let i = 0; i < boids.count; i++) {
    const dx = (boids.x[i] ?? 0) - x;
    const dy = (boids.y[i] ?? 0) - y;
    if (dx * dx + dy * dy <= radiusSquared) continue;
    boids.species[kept] = boids.species[i] ?? 0;
    boids.x[kept] = boids.x[i] ?? 0;
    boids.y[kept] = boids.y[i] ?? 0;
    boids.heading[kept] = boids.heading[i] ?? 0;
    kept++;
  }
  boids.count = kept;
}

function growSpecies(buffer: Int32Array, capacity: number): Int32Array {
  const grown = new Int32Array(capacity);
  grown.set(buffer);
  return grown;
}

function grow(buffer: Float64Array, capacity: number): Float64Array {
  const grown = new Float64Array(capacity);
  grown.set(buffer);
  return grown;
}

// Another Boid is inside the Sight cone when the angle to it is at most half the cone width.
const SIGHT_CONE_MIN_COSINE = Math.cos(SIGHT_CONE_WIDTH_RADIANS / 2);
const SIGHT_RANGE_SQUARED = SIGHT_RANGE * SIGHT_RANGE;

/**
 * Works out how far separation, alignment and cohesion turn each Boid, from the flockmates (Boids
 * of its own Species) in its Sight. Every Boid steers from the same start-of-tick state, so the
 * order Boids are visited in never changes the outcome.
 */
function steerBoids(
  boids: BoidBuffers,
  grid: NeighbourGrid,
  width: number,
  height: number,
  wraparound: boolean,
): void {
  const {
    species: speciesIds,
    x: xs,
    y: ys,
    heading: headings,
    turn: turns,
    forwardX: forwardXs,
    forwardY: forwardYs,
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

    let seen = 0;
    let separationX = 0;
    let separationY = 0;
    let headingSumX = 0;
    let headingSumY = 0;
    let offsetSumX = 0;
    let offsetSumY = 0;

    const candidates = grid.collectNear(x, y, wraparound);
    for (let c = 0; c < candidates; c++) {
      const j = found[c] ?? 0;
      // Flocking Rules apply only towards a Boid's own Species.
      if (j === i || speciesIds[j] !== speciesId) continue;
      let dx = (xs[j] ?? 0) - x;
      let dy = (ys[j] ?? 0) - y;
      if (wraparound) {
        // The nearest copy of a flockmate may be across the edge.
        if (dx > width / 2) dx -= width;
        else if (dx < -width / 2) dx += width;
        if (dy > height / 2) dy -= height;
        else if (dy < -height / 2) dy += height;
      }
      const distanceSquared = dx * dx + dy * dy;
      if (distanceSquared > SIGHT_RANGE_SQUARED || distanceSquared === 0) continue;
      const distance = Math.sqrt(distanceSquared);
      if ((dx * forwardX + dy * forwardY) / distance < SIGHT_CONE_MIN_COSINE) continue;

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

    // A Boid with no flockmates in Sight keeps its heading exactly, rather than whatever rounding
    // in the steering maths would give it.
    if (seen === 0) {
      turns[i] = 0;
      continue;
    }

    const desiredX =
      forwardX +
      SEPARATION_WEIGHT * separationX +
      ALIGNMENT_WEIGHT * (headingSumX / seen - forwardX) +
      (COHESION_WEIGHT * offsetSumX) / seen / SIGHT_RANGE;
    const desiredY =
      forwardY +
      SEPARATION_WEIGHT * separationY +
      ALIGNMENT_WEIGHT * (headingSumY / seen - forwardY) +
      (COHESION_WEIGHT * offsetSumY) / seen / SIGHT_RANGE;
    const turn = wrapAngle(Math.atan2(desiredY, desiredX) - heading);
    turns[i] = clamp(turn, -BOID_MAX_TURN_RADIANS_PER_TICK, BOID_MAX_TURN_RADIANS_PER_TICK);
  }
}

function moveBoids(
  boids: BoidBuffers,
  width: number,
  height: number,
  wraparound: boolean,
  random: Random,
): void {
  const { x: xs, y: ys, heading: headings, turn: turns } = boids;
  for (let i = 0; i < boids.count; i++) {
    let heading =
      (headings[i] ?? 0) + (turns[i] ?? 0) + (random() - 0.5) * 2 * BOID_WANDER_RADIANS_PER_TICK;
    let x = (xs[i] ?? 0) + Math.cos(heading) * BOID_SPEED;
    let y = (ys[i] ?? 0) + Math.sin(heading) * BOID_SPEED;

    if (wraparound) {
      xs[i] = wrapCoordinate(x, width);
      ys[i] = wrapCoordinate(y, height);
      headings[i] = wrapAngle(heading);
      continue;
    }

    // Walls reflect a Boid back in, mirroring its heading like a ball off a cushion.
    if (x < 0 || x > width) {
      x = clamp(x < 0 ? -x : 2 * width - x, 0, width);
      heading = Math.PI - heading;
    }
    if (y < 0 || y > height) {
      y = clamp(y < 0 ? -y : 2 * height - y, 0, height);
      heading = -heading;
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
