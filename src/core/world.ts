import { createRandom, type Random } from "./random";
import { BOID_SPEED, BOID_WANDER_RADIANS_PER_TICK } from "./tunables";

export interface InitialConditions {
  /** Seeds the World's random generator; the same value replays the same World. */
  readonly randomSeed: number;
  readonly width: number;
  readonly height: number;
  readonly boidCount: number;
  /** Whether Boids leaving one edge reappear on the opposite one. Off by default: the edges are Walls. */
  readonly wraparound?: boolean;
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
  const boids = createBoidBuffers(Math.max(MIN_BOID_CAPACITY, conditions.boidCount));
  const pendingActions: Action[] = [];
  let tick = 0;
  let wraparound = conditions.wraparound ?? false;

  for (let i = 0; i < conditions.boidCount; i++) {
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
}

function createBoidBuffers(capacity: number): BoidBuffers {
  return {
    count: 0,
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    heading: new Float64Array(capacity),
  };
}

function addBoid(boids: BoidBuffers, x: number, y: number, headingRadians: number): void {
  if (boids.count === boids.x.length) {
    const capacity = boids.x.length * 2;
    boids.x = grow(boids.x, capacity);
    boids.y = grow(boids.y, capacity);
    boids.heading = grow(boids.heading, capacity);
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

function moveBoids(
  boids: BoidBuffers,
  width: number,
  height: number,
  wraparound: boolean,
  random: Random,
): void {
  const { x: xs, y: ys, heading: headings } = boids;
  for (let i = 0; i < boids.count; i++) {
    let heading = (headings[i] ?? 0) + (random() - 0.5) * 2 * BOID_WANDER_RADIANS_PER_TICK;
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
