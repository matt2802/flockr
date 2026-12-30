import { growFloat64, growInt32, growUint8 } from "./buffers";
import { readGenome, TRAIT_COUNT, TRAIT_INDEX, writeGenome, type Genome } from "./genome";
import { NO_KILLERS } from "./carcasses";
import { cacheMassLaws, maxHealthOf, reproductionEnergyOf, type MassLawCache } from "./mass";
import type { MovingBoids } from "./movement";
import { powerOfTraits, quantityOf, sightConeWidthOf, sightRangeOf } from "./ratings";

/**
 * The physical quantities each Boid's Ratings and Sight shape give (`physiqueOf`), and its Power,
 * worked out once when it is added, since its Genome never changes, so the hot path reads them
 * rather than working them out from the Ratings every tick.
 */
export interface PhysiqueCache {
  /** World units each Boid moves per tick while it sprints, before Thicket slows it. */
  readonly sprintSpeed: Float64Array;
  /** Ticks of sprinting each Boid's full Stamina pool lasts. */
  readonly staminaTicks: Float64Array;
  /** How far each Boid sees, in World units, before Thicket cuts it. */
  readonly sightRange: Float64Array;
  /** The full width of each Boid's forward-facing Sight cone. */
  readonly sightConeWidthRadians: Float64Array;
  /** The Health each Boid's Bite takes per tick from a target of no Toughness. */
  readonly bite: Float64Array;
  /** How much each Boid cuts every Bite on it, and how much Mass that adds (ADR 0006). */
  readonly toughness: Float64Array;
  /** Each Boid's Power: the sum of its Ratings' prices (ADR 0010). */
  readonly power: Float64Array;
}

/**
 * Every Boid in the World. Boids live in parallel typed arrays, reused across ticks, to keep the
 * hot path allocation-free. A new per-Boid buffer must be grown in `appendBoid` and copied in
 * `keepBoids`.
 */
export interface BoidBuffers extends MassLawCache, PhysiqueCache, MovingBoids {
  count: number;
  species: Int32Array;
  /** Each Boid's Genome: TRAIT_COUNT values per Boid, in TRAIT_NAMES order. */
  traits: Float64Array;
  energy: Float64Array;
  // What each Boid's Ratings give, cached per Boid: `PhysiqueCache` says what each holds.
  sprintSpeed: Float64Array;
  staminaTicks: Float64Array;
  sightRange: Float64Array;
  sightConeWidthRadians: Float64Array;
  bite: Float64Array;
  toughness: Float64Array;
  power: Float64Array;
  // The laws through Mass the hot path caches per Boid: `MassLawCache` says which, and why.
  livingEnergyPerTick: Float64Array;
  mass: Float64Array;
  sprintMaxTurnRadiansPerTick: Float64Array;
  cruiseMaxTurnRadiansPerTick: Float64Array;
  digestionEnergyPerTick: Float64Array;
  // How each Boid moves (`MovingBoids` says what each holds): its cruising speed, worked out from
  // its Genome with the rest, then its Stamina pool and this tick's choice to sprint.
  cruisingSpeed: Float64Array;
  stamina: Float64Array;
  tired: Uint8Array;
  sprinting: Uint8Array;
  /** Each Boid's Alarm, from 0 to 1: 0 at birth, renewed by what it sees and fading by a half-life. */
  alarm: Float64Array;
  /** 1 for each Boid that fled last tick: sprinted for a flight from other Boids, or for its Alarm. */
  fleeing: Uint8Array;
  /** 1 for each Boid Bitten last tick, so the flockmates that see it are alarmed. */
  bitten: Uint8Array;
  /**
   * 1 for each Boid swallowed this tick, until it is removed; cleared when the next tick's
   * Swallowing starts.
   */
  swallowed: Uint8Array;
  /**
   * The Species of the drinker that took the most from each Boid this tick, or `NO_KILLERS` if
   * none drank from it, and how many of that Species' Boids drank from it: what names the killer of
   * a Boid drunk dry. Reset when the next tick's Biting starts, and copied by `keepBoids`, since
   * Deaths by wounds and Swallows compact the Boids before starvation reads them.
   */
  drunkBy: Int32Array;
  drunkByDrinkers: Int32Array;
  /**
   * Scratch for settling drinks: the Energy each Boid asks to drink this tick in all, and is asked
   * for. Grown with the rest but not copied by `keepBoids`: Biting zeroes them for every Boid in a
   * Bite before reading them.
   */
  drinkAskedBy: Float64Array;
  drinkAskedOf: Float64Array;
  /**
   * Scratch for steering: each Boid's Alarm and fleeing worked out this tick, committed to `alarm`
   * and `fleeing` once every Boid has steered, so each reads the others' as they stood at the start
   * of the tick. Grown with the rest but not copied by `keepBoids`: steering writes them afresh for
   * every Boid before reading them.
   */
  nextAlarm: Float64Array;
  nextFleeing: Uint8Array;
  healthHealedPerTick: Float64Array;
  /**
   * The Energy each Boid has eaten and not yet digested, already scaled by its Diet (ADR 0005). It
   * holds up to the Boid's Gut capacity, in proportion to its Mass.
   */
  gut: Float64Array;
  /**
   * What Bites have left of each Boid's Health, up to its maximum in proportion to its Mass
   * (ADR 0006). It dies of its wounds at 0.
   */
  health: Float64Array;
  // Each Boid's Eating Time (ADR 0005), which only the eating module changes: `EatingTimes` says
  // what these hold, and other mechanics ask it whether a Boid is held.
  eatingTicksLeft: Float64Array;
  stoodStill: Uint8Array;
  /** The Food Richness of the Food each Boid is eating, or 0 for a Carcass (`MouthfulEaters`). */
  eatingFoodRichness: Float64Array;
  lineageDepth: Int32Array;
  /**
   * The ticks each Boid has left of its Gestation before it can reproduce: 0 for a placed or
   * Spawned Boid, its gestation time for a parent and its Child just after Reproduction.
   */
  gestationTicksLeft: Float64Array;
  x: Float64Array;
  y: Float64Array;
  heading: Float64Array;
  /** How far the Flocking Rules turn each Boid this tick, worked out before any Boid moves. */
  turn: Float64Array;
  /** 1 for each Boid that starts this tick in Thicket, found as it steers, for moving it. */
  inThicket: Uint8Array;
  // Unit vectors of each Boid's heading at the start of the tick, so neighbours reuse them.
  forwardX: Float64Array;
  forwardY: Float64Array;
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
    sprintSpeed: new Float64Array(capacity),
    staminaTicks: new Float64Array(capacity),
    sightRange: new Float64Array(capacity),
    sightConeWidthRadians: new Float64Array(capacity),
    bite: new Float64Array(capacity),
    toughness: new Float64Array(capacity),
    power: new Float64Array(capacity),
    livingEnergyPerTick: new Float64Array(capacity),
    mass: new Float64Array(capacity),
    sprintMaxTurnRadiansPerTick: new Float64Array(capacity),
    cruiseMaxTurnRadiansPerTick: new Float64Array(capacity),
    cruisingSpeed: new Float64Array(capacity),
    stamina: new Float64Array(capacity),
    tired: new Uint8Array(capacity),
    sprinting: new Uint8Array(capacity),
    alarm: new Float64Array(capacity),
    fleeing: new Uint8Array(capacity),
    bitten: new Uint8Array(capacity),
    swallowed: new Uint8Array(capacity),
    drunkBy: new Int32Array(capacity),
    drunkByDrinkers: new Int32Array(capacity),
    drinkAskedBy: new Float64Array(capacity),
    drinkAskedOf: new Float64Array(capacity),
    nextAlarm: new Float64Array(capacity),
    nextFleeing: new Uint8Array(capacity),
    gut: new Float64Array(capacity),
    digestionEnergyPerTick: new Float64Array(capacity),
    health: new Float64Array(capacity),
    healthHealedPerTick: new Float64Array(capacity),
    eatingTicksLeft: new Float64Array(capacity),
    eatingFoodRichness: new Float64Array(capacity),
    stoodStill: new Uint8Array(capacity),
    lineageDepth: new Int32Array(capacity),
    gestationTicksLeft: new Float64Array(capacity),
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    heading: new Float64Array(capacity),
    turn: new Float64Array(capacity),
    inThicket: new Uint8Array(capacity),
    forwardX: new Float64Array(capacity),
    forwardY: new Float64Array(capacity),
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
 * written: what its Ratings give (`PhysiqueCache`) and the speed it cruises at, then the laws
 * through Mass the hot path caches (`MassLawCache`), which read them. Its Genome never changes, so
 * this runs once, when it is added, and so it also starts the Boid at full Health, as every Boid is
 * born or Spawned (ADR 0006), and with a full Stamina pool. It runs for every Child, in the hot
 * path, so it reads the Trait buffer and allocates nothing.
 */
export function deriveFromGenome(boids: BoidBuffers, i: number): void {
  const { traits } = boids;
  const base = i * TRAIT_COUNT;
  const sprintSpeed = quantityOf("sprintRating", traits[base + TRAIT_INDEX.sprintRating] ?? 0);
  const cruisingSpeed = (traits[base + TRAIT_INDEX.cruiseSpeed] ?? 0) * sprintSpeed;
  const staminaTicks = quantityOf("staminaRating", traits[base + TRAIT_INDEX.staminaRating] ?? 0);
  const cone = sightConeWidthOf(traits[base + TRAIT_INDEX.sightShape] ?? 0);
  const toughness = quantityOf("toughnessRating", traits[base + TRAIT_INDEX.toughnessRating] ?? 0);
  const power = powerOfTraits(traits, base);
  boids.sprintSpeed[i] = sprintSpeed;
  boids.cruisingSpeed[i] = cruisingSpeed;
  boids.staminaTicks[i] = staminaTicks;
  boids.sightConeWidthRadians[i] = cone;
  boids.sightRange[i] = sightRangeOf(traits[base + TRAIT_INDEX.sightRating] ?? 0, cone);
  boids.bite[i] = quantityOf("biteRating", traits[base + TRAIT_INDEX.biteRating] ?? 0);
  boids.toughness[i] = toughness;
  boids.power[i] = power;
  cacheMassLaws(
    boids,
    i,
    traits[base + TRAIT_INDEX.size] ?? 0,
    toughness,
    sprintSpeed,
    cruisingSpeed,
    power,
  );
  boids.health[i] = maxHealthOf(boids.mass[i] ?? 0);
  boids.stamina[i] = staminaTicks;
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
    boids.sprintSpeed = growFloat64(boids.sprintSpeed, capacity);
    boids.staminaTicks = growFloat64(boids.staminaTicks, capacity);
    boids.sightRange = growFloat64(boids.sightRange, capacity);
    boids.sightConeWidthRadians = growFloat64(boids.sightConeWidthRadians, capacity);
    boids.bite = growFloat64(boids.bite, capacity);
    boids.toughness = growFloat64(boids.toughness, capacity);
    boids.power = growFloat64(boids.power, capacity);
    boids.livingEnergyPerTick = growFloat64(boids.livingEnergyPerTick, capacity);
    boids.mass = growFloat64(boids.mass, capacity);
    boids.sprintMaxTurnRadiansPerTick = growFloat64(boids.sprintMaxTurnRadiansPerTick, capacity);
    boids.cruiseMaxTurnRadiansPerTick = growFloat64(boids.cruiseMaxTurnRadiansPerTick, capacity);
    boids.cruisingSpeed = growFloat64(boids.cruisingSpeed, capacity);
    boids.stamina = growFloat64(boids.stamina, capacity);
    boids.tired = growUint8(boids.tired, capacity);
    boids.sprinting = growUint8(boids.sprinting, capacity);
    boids.alarm = growFloat64(boids.alarm, capacity);
    boids.fleeing = growUint8(boids.fleeing, capacity);
    boids.bitten = growUint8(boids.bitten, capacity);
    boids.swallowed = growUint8(boids.swallowed, capacity);
    boids.drunkBy = growInt32(boids.drunkBy, capacity);
    boids.drunkByDrinkers = growInt32(boids.drunkByDrinkers, capacity);
    boids.drinkAskedBy = growFloat64(boids.drinkAskedBy, capacity);
    boids.drinkAskedOf = growFloat64(boids.drinkAskedOf, capacity);
    boids.nextAlarm = growFloat64(boids.nextAlarm, capacity);
    boids.nextFleeing = growUint8(boids.nextFleeing, capacity);
    boids.gut = growFloat64(boids.gut, capacity);
    boids.digestionEnergyPerTick = growFloat64(boids.digestionEnergyPerTick, capacity);
    boids.health = growFloat64(boids.health, capacity);
    boids.healthHealedPerTick = growFloat64(boids.healthHealedPerTick, capacity);
    boids.eatingTicksLeft = growFloat64(boids.eatingTicksLeft, capacity);
    boids.eatingFoodRichness = growFloat64(boids.eatingFoodRichness, capacity);
    boids.stoodStill = growUint8(boids.stoodStill, capacity);
    boids.lineageDepth = growInt32(boids.lineageDepth, capacity);
    boids.gestationTicksLeft = growFloat64(boids.gestationTicksLeft, capacity);
    boids.x = growFloat64(boids.x, capacity);
    boids.y = growFloat64(boids.y, capacity);
    boids.heading = growFloat64(boids.heading, capacity);
    boids.turn = growFloat64(boids.turn, capacity);
    boids.inThicket = growUint8(boids.inThicket, capacity);
    boids.forwardX = growFloat64(boids.forwardX, capacity);
    boids.forwardY = growFloat64(boids.forwardY, capacity);
  }
  const i = boids.count;
  boids.species[i] = speciesId;
  boids.energy[i] = energy;
  // Every Boid starts with nothing in its Gut, a Child included: its parent keeps its own.
  boids.gut[i] = 0;
  boids.eatingTicksLeft[i] = 0;
  boids.eatingFoodRichness[i] = 0;
  boids.stoodStill[i] = 0;
  // Its Stamina pool is filled by `deriveFromGenome`, once its Genome says how deep it is.
  boids.tired[i] = 0;
  boids.sprinting[i] = 0;
  boids.alarm[i] = 0;
  boids.fleeing[i] = 0;
  boids.bitten[i] = 0;
  boids.swallowed[i] = 0;
  boids.drunkBy[i] = NO_KILLERS;
  boids.drunkByDrinkers[i] = 0;
  boids.lineageDepth[i] = lineageDepth;
  // A placed or Spawned Boid can reproduce at once; Reproduction sets a Child's own Gestation.
  boids.gestationTicksLeft[i] = 0;
  boids.x[i] = x;
  boids.y[i] = y;
  boids.heading[i] = headingRadians;
  // The Genome object is a cache, built on first read by `genomeOf`.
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
    boids.sprintSpeed[kept] = boids.sprintSpeed[i] ?? 0;
    boids.staminaTicks[kept] = boids.staminaTicks[i] ?? 0;
    boids.sightRange[kept] = boids.sightRange[i] ?? 0;
    boids.sightConeWidthRadians[kept] = boids.sightConeWidthRadians[i] ?? 0;
    boids.bite[kept] = boids.bite[i] ?? 0;
    boids.toughness[kept] = boids.toughness[i] ?? 0;
    boids.power[kept] = boids.power[i] ?? 0;
    boids.livingEnergyPerTick[kept] = boids.livingEnergyPerTick[i] ?? 0;
    boids.mass[kept] = boids.mass[i] ?? 0;
    boids.sprintMaxTurnRadiansPerTick[kept] = boids.sprintMaxTurnRadiansPerTick[i] ?? 0;
    boids.cruiseMaxTurnRadiansPerTick[kept] = boids.cruiseMaxTurnRadiansPerTick[i] ?? 0;
    boids.cruisingSpeed[kept] = boids.cruisingSpeed[i] ?? 0;
    boids.stamina[kept] = boids.stamina[i] ?? 0;
    boids.tired[kept] = boids.tired[i] ?? 0;
    boids.sprinting[kept] = boids.sprinting[i] ?? 0;
    boids.alarm[kept] = boids.alarm[i] ?? 0;
    boids.fleeing[kept] = boids.fleeing[i] ?? 0;
    boids.bitten[kept] = boids.bitten[i] ?? 0;
    boids.swallowed[kept] = boids.swallowed[i] ?? 0;
    boids.drunkBy[kept] = boids.drunkBy[i] ?? NO_KILLERS;
    boids.drunkByDrinkers[kept] = boids.drunkByDrinkers[i] ?? 0;
    boids.gut[kept] = boids.gut[i] ?? 0;
    boids.digestionEnergyPerTick[kept] = boids.digestionEnergyPerTick[i] ?? 0;
    boids.health[kept] = boids.health[i] ?? 0;
    boids.healthHealedPerTick[kept] = boids.healthHealedPerTick[i] ?? 0;
    boids.eatingTicksLeft[kept] = boids.eatingTicksLeft[i] ?? 0;
    boids.eatingFoodRichness[kept] = boids.eatingFoodRichness[i] ?? 0;
    boids.stoodStill[kept] = boids.stoodStill[i] ?? 0;
    boids.lineageDepth[kept] = boids.lineageDepth[i] ?? 0;
    boids.gestationTicksLeft[kept] = boids.gestationTicksLeft[i] ?? 0;
    boids.x[kept] = boids.x[i] ?? 0;
    boids.y[kept] = boids.y[i] ?? 0;
    boids.heading[kept] = boids.heading[i] ?? 0;
    boids.genomes[kept] = boids.genomes[i];
    kept++;
  }
  boids.count = kept;
  boids.genomes.length = kept;
}

/**
 * Boid `index`'s Genome as the snapshot and Speciation give it out: made the first time it is asked
 * for, then reused for as long as the Boid lives, since its Genome never changes.
 */
export function genomeOf(boids: BoidBuffers, index: number): Genome {
  let genome = boids.genomes[index];
  if (genome === undefined) {
    genome = Object.freeze(readGenome(boids.traits, index * TRAIT_COUNT));
    boids.genomes[index] = genome;
  }
  return genome;
}
