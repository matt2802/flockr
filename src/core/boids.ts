import { growFloat64, growInt32, growUint8 } from "./buffers";
import {
  livingEnergyPerTickOf,
  TRAIT_COUNT,
  TRAIT_INDEX,
  writeGenome,
  type Genome,
} from "./genome";
import { reproductionEnergyOf } from "./energyCapacity";
import { digestionEnergyPerTickOf } from "./gut";
import { healthHealedPerTickOf, maxHealthOf } from "./health";
import { massOf, maxTurnRadiansPerTickOf } from "./mass";

/**
 * Every Boid in the World. Boids live in parallel typed arrays, reused across ticks, to keep the
 * hot path allocation-free. A new per-Boid buffer must be grown in `appendBoid` and copied in
 * `keepBoids`.
 */
export interface BoidBuffers {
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
  /** Each Boid's Mass, worked out once when it is added, since its Genome never changes. */
  mass: Float64Array;
  /**
   * The most each Boid can turn in one tick, which sets its Turning Circle. Worked out once when it
   * is added, like its Mass.
   */
  maxTurnRadiansPerTick: Float64Array;
  /**
   * The Energy each Boid has eaten and not yet digested, already scaled by its Diet (ADR 0005). It
   * holds up to the Boid's Gut capacity, in proportion to its Mass.
   */
  gut: Float64Array;
  /** How much each Boid digests per tick, worked out once when it is added, like its Mass. */
  digestionEnergyPerTick: Float64Array;
  /**
   * What Bites have left of each Boid's Health, up to its maximum in proportion to its Mass
   * (ADR 0006). It dies of its wounds at 0.
   */
  health: Float64Array;
  /** How much Health each Boid heals per tick, worked out once when it is added, like its Mass. */
  healthHealedPerTick: Float64Array;
  /**
   * The ticks each Boid's Eating Time still holds it still: 0 when it isn't eating (ADR 0005). A
   * Bite on it sets this back to 0 at once.
   */
  eatingTicksLeft: Float64Array;
  /**
   * 1 for each Boid its Eating Time held still this tick, so it didn't move and pays nothing for
   * moving; 0 for the rest.
   */
  stoodStill: Uint8Array;
  lineageDepth: Int32Array;
  /**
   * The Species each Boid's Child founded by Speciation, or -1 if none has. A divergent parent's
   * later Children join that Species rather than each founding another (ADR 0004).
   */
  foundedSpeciesId: Int32Array;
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
  /**
   * Each Boid's Genome as the snapshot hands it out, made the first time a snapshot asks and kept
   * while the Boid lives, since its Genome never changes. Undefined until then.
   */
  genomes: (Genome | undefined)[];
}

export function createBoidBuffers(capacity: number): BoidBuffers {
  return {
    count: 0,
    species: new Int32Array(capacity),
    traits: new Float64Array(capacity * TRAIT_COUNT),
    energy: new Float64Array(capacity),
    livingEnergyPerTick: new Float64Array(capacity),
    mass: new Float64Array(capacity),
    maxTurnRadiansPerTick: new Float64Array(capacity),
    gut: new Float64Array(capacity),
    digestionEnergyPerTick: new Float64Array(capacity),
    health: new Float64Array(capacity),
    healthHealedPerTick: new Float64Array(capacity),
    eatingTicksLeft: new Float64Array(capacity),
    stoodStill: new Uint8Array(capacity),
    lineageDepth: new Int32Array(capacity),
    foundedSpeciesId: new Int32Array(capacity),
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    heading: new Float64Array(capacity),
    turn: new Float64Array(capacity),
    forwardX: new Float64Array(capacity),
    forwardY: new Float64Array(capacity),
    groupSize: new Float64Array(capacity),
    nextGroupSize: new Float64Array(capacity),
    genomes: [],
  };
}

/**
 * Adds a Boid with `genome`, after every Boid already there. With no `energy` it starts as a Spawned
 * Boid does: like a Child of its Mass, with half what its Reproduction needs. With no `health` it
 * starts whole, as every Spawned Boid does; it never starts with more Health than when whole.
 */
export function addBoid(
  boids: BoidBuffers,
  speciesId: number,
  genome: Genome,
  energy: number | undefined,
  x: number,
  y: number,
  headingRadians: number,
  health?: number,
): void {
  const i = appendBoid(boids, speciesId, energy ?? 0, x, y, headingRadians, 0);
  writeGenome(boids.traits, i * TRAIT_COUNT, genome);
  deriveFromGenome(boids, i);
  if (energy === undefined) boids.energy[i] = reproductionEnergyOf(boids.mass[i] ?? 0) / 2;
  if (health !== undefined) boids.health[i] = Math.min(health, boids.health[i] ?? 0);
}

/**
 * Works out everything about Boid `i` that follows from its Genome alone, once its Traits are
 * written: what living costs it, its Mass, its Turning Circle, how fast it digests and heals. Its
 * Genome never changes, so this runs once, when it is added, and so it also starts the Boid at full
 * Health, as every Boid is born or Spawned (ADR 0006).
 */
export function deriveFromGenome(boids: BoidBuffers, i: number): void {
  const base = i * TRAIT_COUNT;
  const { traits } = boids;
  const mass = massOf(
    traits[base + TRAIT_INDEX.size] ?? 0,
    traits[base + TRAIT_INDEX.toughness] ?? 0,
  );
  boids.livingEnergyPerTick[i] = livingEnergyPerTickOf(traits, base, mass);
  boids.mass[i] = mass;
  boids.maxTurnRadiansPerTick[i] = maxTurnRadiansPerTickOf(
    traits[base + TRAIT_INDEX.speed] ?? 0,
    mass,
  );
  boids.digestionEnergyPerTick[i] = digestionEnergyPerTickOf(mass);
  boids.healthHealedPerTick[i] = healthHealedPerTickOf(mass);
  boids.health[i] = maxHealthOf(mass);
}

/**
 * Makes room for one more Boid after every Boid already there and fills in all but its Traits,
 * which the caller writes to its stretch of `boids.traits` (read it afresh: growing replaces it),
 * then passes to `deriveFromGenome`. Returns its index.
 */
export function appendBoid(
  boids: BoidBuffers,
  speciesId: number,
  energy: number,
  x: number,
  y: number,
  headingRadians: number,
  lineageDepth: number,
): number {
  if (boids.count === boids.x.length) {
    const capacity = boids.x.length * 2;
    boids.species = growInt32(boids.species, capacity);
    boids.traits = growFloat64(boids.traits, capacity * TRAIT_COUNT);
    boids.energy = growFloat64(boids.energy, capacity);
    boids.livingEnergyPerTick = growFloat64(boids.livingEnergyPerTick, capacity);
    boids.mass = growFloat64(boids.mass, capacity);
    boids.maxTurnRadiansPerTick = growFloat64(boids.maxTurnRadiansPerTick, capacity);
    boids.gut = growFloat64(boids.gut, capacity);
    boids.digestionEnergyPerTick = growFloat64(boids.digestionEnergyPerTick, capacity);
    boids.health = growFloat64(boids.health, capacity);
    boids.healthHealedPerTick = growFloat64(boids.healthHealedPerTick, capacity);
    boids.eatingTicksLeft = growFloat64(boids.eatingTicksLeft, capacity);
    boids.stoodStill = growUint8(boids.stoodStill, capacity);
    boids.lineageDepth = growInt32(boids.lineageDepth, capacity);
    boids.foundedSpeciesId = growInt32(boids.foundedSpeciesId, capacity);
    boids.x = growFloat64(boids.x, capacity);
    boids.y = growFloat64(boids.y, capacity);
    boids.heading = growFloat64(boids.heading, capacity);
    boids.turn = growFloat64(boids.turn, capacity);
    boids.forwardX = growFloat64(boids.forwardX, capacity);
    boids.forwardY = growFloat64(boids.forwardY, capacity);
    boids.groupSize = growFloat64(boids.groupSize, capacity);
    boids.nextGroupSize = growFloat64(boids.nextGroupSize, capacity);
  }
  const i = boids.count;
  boids.species[i] = speciesId;
  boids.energy[i] = energy;
  // Every Boid starts with nothing in its Gut, a Child included: its parent keeps its own.
  boids.gut[i] = 0;
  boids.eatingTicksLeft[i] = 0;
  boids.stoodStill[i] = 0;
  boids.lineageDepth[i] = lineageDepth;
  boids.foundedSpeciesId[i] = -1;
  boids.x[i] = x;
  boids.y[i] = y;
  boids.heading[i] = headingRadians;
  // Counted properly from its first tick of steering; until then it reads as alone.
  boids.groupSize[i] = 1;
  boids.genomes[i] = undefined;
  boids.count++;
  return i;
}

/** Keeps the Boids `keep` accepts, visited once each, and their order so replays match. */
export function keepBoids(boids: BoidBuffers, keep: (index: number) => boolean): void {
  let kept = 0;
  for (let i = 0; i < boids.count; i++) {
    if (!keep(i)) continue;
    boids.species[kept] = boids.species[i] ?? 0;
    boids.traits.copyWithin(kept * TRAIT_COUNT, i * TRAIT_COUNT, (i + 1) * TRAIT_COUNT);
    boids.energy[kept] = boids.energy[i] ?? 0;
    boids.livingEnergyPerTick[kept] = boids.livingEnergyPerTick[i] ?? 0;
    boids.mass[kept] = boids.mass[i] ?? 0;
    boids.maxTurnRadiansPerTick[kept] = boids.maxTurnRadiansPerTick[i] ?? 0;
    boids.gut[kept] = boids.gut[i] ?? 0;
    boids.digestionEnergyPerTick[kept] = boids.digestionEnergyPerTick[i] ?? 0;
    boids.health[kept] = boids.health[i] ?? 0;
    boids.healthHealedPerTick[kept] = boids.healthHealedPerTick[i] ?? 0;
    boids.eatingTicksLeft[kept] = boids.eatingTicksLeft[i] ?? 0;
    boids.stoodStill[kept] = boids.stoodStill[i] ?? 0;
    boids.lineageDepth[kept] = boids.lineageDepth[i] ?? 0;
    boids.foundedSpeciesId[kept] = boids.foundedSpeciesId[i] ?? -1;
    boids.x[kept] = boids.x[i] ?? 0;
    boids.y[kept] = boids.y[i] ?? 0;
    boids.heading[kept] = boids.heading[i] ?? 0;
    boids.groupSize[kept] = boids.groupSize[i] ?? 1;
    boids.genomes[kept] = boids.genomes[i];
    kept++;
  }
  boids.count = kept;
  boids.genomes.length = kept;
}

/** How many living Boids each of the first `speciesCount` Species has, by Species id. */
export function countPopulations(boids: BoidBuffers, speciesCount: number): number[] {
  const populations = new Array<number>(speciesCount).fill(0);
  for (let i = 0; i < boids.count; i++) {
    const speciesId = boids.species[i] ?? 0;
    populations[speciesId] = (populations[speciesId] ?? 0) + 1;
  }
  return populations;
}
