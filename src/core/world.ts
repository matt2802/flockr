import { createRandom, type Random } from "./random";
import { createNeighbourGrid, type NeighbourGrid } from "./neighbourGrid";
import {
  ALIGNMENT_WEIGHT,
  BOID_MAX_TURN_RADIANS_PER_TICK,
  BOID_SPEED,
  BOID_WANDER_RADIANS_PER_TICK,
  COHESION_WEIGHT,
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
  /** How many Boids to scatter at random positions and headings. */
  readonly boidCount?: number;
  /** Boids placed exactly, added before the scattered ones. */
  readonly boids?: readonly BoidPlacement[];
  /** Whether Boids leaving one edge reappear on the opposite one. Off by default: the edges are Walls. */
  readonly wraparound?: boolean;
}

/** Where a Boid starts and which way it faces. */
export interface BoidPlacement {
  readonly x: number;
  readonly y: number;
  readonly headingRadians: number;
}

/** User input, stamped with the tick it takes effect on (ADR 0002). */
export type Action =
  | {
      readonly type: "spawn";
      readonly tick: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: "setWraparound";
      readonly tick: number;
      readonly wraparound: boolean;
    };

export interface BoidSnapshot {
  readonly x: number;
  readonly y: number;
  readonly headingRadians: number;
  /** How far the Boid can see, in World units. */
  readonly sightRange: number;
  /** Full width of the Boid's forward-facing Sight cone. */
  readonly sightConeWidthRadians: number;
}

export interface WorldSnapshot {
  readonly tick: number;
  readonly width: number;
  readonly height: number;
  /** True when the edges wrap around; false when they are Walls. */
  readonly wraparound: boolean;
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
  const pendingActions: Action[] = [];
  let tick = 0;
  let wraparound = conditions.wraparound ?? false;

  for (const placement of placements) {
    addBoid(
      boids,
      clamp(placement.x, 0, width),
      clamp(placement.y, 0, height),
      placement.headingRadians,
    );
  }
  for (let i = 0; i < boidCount; i++) {
    addBoid(boids, random() * width, random() * height, random() * TWO_PI);
  }

  function apply(action: Action): void {
    switch (action.type) {
      case "spawn":
        addBoid(boids, clamp(action.x, 0, width), clamp(action.y, 0, height), random() * TWO_PI);
        break;
      case "setWraparound":
        wraparound = action.wraparound;
        break;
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
      const snapshotBoids: BoidSnapshot[] = [];
      for (let i = 0; i < boids.count; i++) {
        snapshotBoids.push({
          x: boids.x[i] ?? 0,
          y: boids.y[i] ?? 0,
          headingRadians: boids.heading[i] ?? 0,
          sightRange: SIGHT_RANGE,
          sightConeWidthRadians: SIGHT_CONE_WIDTH_RADIANS,
        });
      }
      return { tick, width, height, wraparound, boids: snapshotBoids };
    },
  };
}

// Boids live in parallel typed arrays, reused across ticks, to keep the hot path allocation-free.
interface BoidBuffers {
  count: number;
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
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    heading: new Float64Array(capacity),
    turn: new Float64Array(capacity),
    forwardX: new Float64Array(capacity),
    forwardY: new Float64Array(capacity),
  };
}

function addBoid(boids: BoidBuffers, x: number, y: number, headingRadians: number): void {
  if (boids.count === boids.x.length) {
    const capacity = boids.x.length * 2;
    boids.x = grow(boids.x, capacity);
    boids.y = grow(boids.y, capacity);
    boids.heading = grow(boids.heading, capacity);
    boids.turn = grow(boids.turn, capacity);
    boids.forwardX = grow(boids.forwardX, capacity);
    boids.forwardY = grow(boids.forwardY, capacity);
  }
  boids.x[boids.count] = x;
  boids.y[boids.count] = y;
  boids.heading[boids.count] = headingRadians;
  boids.count++;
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
 * Works out how far separation, alignment and cohesion turn each Boid, from the flockmates in its
 * Sight. Every Boid steers from the same start-of-tick state, so the order Boids are visited in
 * never changes the outcome.
 */
function steerBoids(
  boids: BoidBuffers,
  grid: NeighbourGrid,
  width: number,
  height: number,
  wraparound: boolean,
): void {
  const {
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
      if (j === i) continue;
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
