import { TRAIT_COUNT, TRAIT_INDEX, TRAIT_NAMES, type Genome } from "./genome";
import {
  CARCASS_ENERGY_PER_MASS,
  DIGESTION_ENERGY_PER_MASS,
  DIGESTION_MASS_EXPONENT,
  EATING_TIME_MASS_EXPONENT,
  EATING_TIME_TICKS_PER_MASS,
  ENERGY_CAPACITY_PER_REPRODUCTION_ENERGY,
  GUT_CAPACITY_PER_MASS,
  HEALING_ENERGY_PER_HEALTH,
  HEALING_MASS_EXPONENT,
  HEALTH_HEALED_PER_MASS,
  HEALTH_PER_MASS,
  LIGHTEST_TURN_RADIANS_PER_TICK,
  LIVING_ENERGY_PER_MASS,
  LIVING_MASS_EXPONENT,
  MASS_PER_SQUARE_SIZE,
  MASS_PER_TOUGHNESS,
  MOUTHFUL_ENERGY_PER_MASS,
  REPRODUCTION_ENERGY_PER_MASS,
  SPEED_MASS_HALVING_TURN,
  TRAIT_ENERGY_PER_TICK,
} from "./tunables";

// The laws through Mass: every quantity a Boid's Mass sets, each defined here and nowhere else
// (ADR 0003, with ADR 0005's Gut, Digestion, Mouthful and Eating Time, and ADR 0006's Health,
// healing and the Energy a Boid is worth at Death). None is stored in the Genome. The mechanics
// read them through the scalar laws, which allocate nothing, or from the per-Boid cache
// (`MassLawCache`); the renderer and the UI through the Genome views at the end.

// Each Trait's Energy cost per tick in TRAIT_NAMES order, so the living cost loops by index.
const TRAIT_ENERGY = Float64Array.from(TRAIT_NAMES, (name) => TRAIT_ENERGY_PER_TICK[name] ?? 0);

/**
 * A Boid's Mass, from its size and Toughness: 1 at the default Seed's size with no Toughness, and
 * 1.25 for a default Seed's Boid, with its Toughness of 1.
 */
export function massOf(size: number, toughness: number): number {
  return MASS_PER_SQUARE_SIZE * size * size + MASS_PER_TOUGHNESS * toughness;
}

/**
 * The most, in radians, a Boid moving at `speed` with `mass` can turn in one tick. It shrinks as
 * speed × Mass grows, so heavier and faster Boids have a wider Turning Circle. It is the limit
 * all steering obeys, Wall and Obstacle avoidance included.
 */
export function maxTurnRadiansPerTickOf(speed: number, mass: number): number {
  return LIGHTEST_TURN_RADIANS_PER_TICK / (1 + (speed * mass) / SPEED_MASS_HALVING_TURN);
}

/**
 * The Energy a Boid with the Traits at `base` and `mass` spends per tick on living, before moving:
 * its Mass's upkeep, which grows more slowly than its Mass (ADR 0003), and the costs of its
 * Sight and Bite.
 */
export function livingEnergyPerTickOf(traits: Float64Array, base: number, mass: number): number {
  let energyPerTick = LIVING_ENERGY_PER_MASS * mass ** LIVING_MASS_EXPONENT;
  for (let t = 0; t < TRAIT_COUNT; t++) {
    energyPerTick += (traits[base + t] ?? 0) * (TRAIT_ENERGY[t] ?? 0);
  }
  return energyPerTick;
}

/**
 * The Energy at which a Boid of `mass` reproduces. Small Boids breed fast on little Energy; big
 * ones breed slowly but store more against a famine.
 */
export function reproductionEnergyOf(mass: number): number {
  return REPRODUCTION_ENERGY_PER_MASS * mass;
}

/** The most Energy a Boid of `mass` can hold: always above what its Reproduction needs. */
export function energyCapacityOf(mass: number): number {
  return ENERGY_CAPACITY_PER_REPRODUCTION_ENERGY * reproductionEnergyOf(mass);
}

/**
 * The most Energy the Gut of a Boid of `mass` can hold. It grows in proportion to Mass and
 * Digestion more slowly, so a big Boid can take in a big meal but takes longer to digest it, and a
 * small one fills up fast and must stop (ADR 0005).
 */
export function gutCapacityOf(mass: number): number {
  return GUT_CAPACITY_PER_MASS * mass;
}

/** The most Energy Digestion moves from the Gut of a Boid of `mass` into its Energy each tick. */
export function digestionEnergyPerTickOf(mass: number): number {
  return DIGESTION_ENERGY_PER_MASS * mass ** DIGESTION_MASS_EXPONENT;
}

/**
 * The Energy of Food or Carcass a Boid of `mass` takes in a whole Mouthful. It grows in proportion
 * to Mass and Eating Time more slowly, so a big Boid takes in more per tick of eating but stands
 * still longer each time (ADR 0005).
 */
export function mouthfulOf(mass: number): number {
  return MOUTHFUL_ENERGY_PER_MASS * mass;
}

/** The ticks a whole Mouthful holds a Boid of `mass` still. */
export function eatingTicksOf(mass: number): number {
  return EATING_TIME_TICKS_PER_MASS * mass ** EATING_TIME_MASS_EXPONENT;
}

/** The Health a Boid of `mass` has when whole (ADR 0006). */
export function maxHealthOf(mass: number): number {
  return HEALTH_PER_MASS * mass;
}

/**
 * The most Health a wounded Boid of `mass` heals in one tick: more slowly than in proportion to its
 * Mass, so a big Boid heals more per tick but more slowly for its size (ADR 0006).
 */
export function healthHealedPerTickOf(mass: number): number {
  return HEALTH_HEALED_PER_MASS * mass ** HEALING_MASS_EXPONENT;
}

/**
 * The Energy a Boid of `mass` that dies with `energyLeft` and `gut` in its Gut is worth: its meat,
 * in proportion to its Mass, plus what was in its Gut (a full Gut makes a richer meal), plus
 * whatever Energy it had left, which is nothing after starvation but may be plenty after Death by
 * wounds (ADR 0006). The same for every Death.
 */
export function worthAtDeathOf(mass: number, energyLeft: number, gut: number): number {
  return mass * CARCASS_ENERGY_PER_MASS + Math.max(0, gut) + Math.max(0, energyLeft);
}

/**
 * The laws through Mass the hot path keeps per Boid, worked out once when a Boid is added, since
 * its Genome never changes. A law is cached when it is read for every Boid every tick and costs
 * more than one multiplication of Mass:
 *
 * - Mass itself, which nearly every law and mechanic reads;
 * - its Turning Circle, which steering reads every tick (a division);
 * - its living cost, charged every tick (a power of Mass plus a sum over its Traits);
 * - its Digestion, run every tick it has anything in its Gut (a power of Mass);
 * - its healing, run every tick it is wounded (a power of Mass).
 *
 * The rest are worked out from the cached Mass where they are read. Most are one multiplication
 * (Reproduction Energy, Energy Capacity, Gut capacity, the Mouthful, maximum Health, the Energy it
 * is worth at Death), which costs about what reading a buffer does, and every cached buffer has to
 * be grown and copied as Boids are added and die. Eating Time is a power but is read once per
 * Mouthful, not every tick. Either way a law gives the same number cached or not, since both are
 * worked out by the same law from the same Mass.
 */
export interface MassLawCache {
  readonly mass: Float64Array;
  /** The most each Boid can turn in one tick, which sets its Turning Circle. */
  readonly maxTurnRadiansPerTick: Float64Array;
  /**
   * The Energy each Boid spends per tick on living and on its physical Traits. Moving is charged
   * separately, because the Environment's movement cost can change while it lives.
   */
  readonly livingEnergyPerTick: Float64Array;
  /** How much each Boid digests per tick. */
  readonly digestionEnergyPerTick: Float64Array;
  /** How much Health each Boid heals per tick. */
  readonly healthHealedPerTick: Float64Array;
}

/** Works out and caches the laws `MassLawCache` holds for Boid `i`, whose Traits are at `base`. */
export function cacheMassLaws(
  cache: MassLawCache,
  i: number,
  traits: Float64Array,
  base: number,
): void {
  const mass = massOf(
    traits[base + TRAIT_INDEX.size] ?? 0,
    traits[base + TRAIT_INDEX.toughness] ?? 0,
  );
  cache.livingEnergyPerTick[i] = livingEnergyPerTickOf(traits, base, mass);
  cache.mass[i] = mass;
  cache.maxTurnRadiansPerTick[i] = maxTurnRadiansPerTickOf(
    traits[base + TRAIT_INDEX.speed] ?? 0,
    mass,
  );
  cache.digestionEnergyPerTick[i] = digestionEnergyPerTickOf(mass);
  cache.healthHealedPerTick[i] = healthHealedPerTickOf(mass);
}

// The Genome views: the laws as the renderer and the UI read them, from a Boid's Genome or a
// Species' average Traits. They allocate, so they stay out of the hot path.

/** A Boid's Mass and Turning Circle, as derived from its Genome. */
export interface MassAndTurningCircle {
  readonly mass: number;
  /** The most the Boid can turn in one tick, in radians. */
  readonly maxTurnRadiansPerTick: number;
  /**
   * The radius, in World units, of the tightest circle the Boid can fly: turning as hard as it can
   * each tick at its speed. Wander can tighten or widen it a little from tick to tick.
   */
  readonly turningCircleRadius: number;
}

/**
 * The Mass and Turning Circle of a Boid with `genome`. Pure, so the renderer and the UI derive them
 * exactly as the core does, from a Boid's Genome or a Species' average Traits.
 */
export function massAndTurningCircleOf(
  genome: Pick<Genome, "speed" | "size" | "toughness">,
): MassAndTurningCircle {
  const mass = massOf(genome.size, genome.toughness);
  const maxTurnRadiansPerTick = maxTurnRadiansPerTickOf(genome.speed, mass);
  return {
    mass,
    maxTurnRadiansPerTick,
    // Each tick the Boid turns, then moves `speed` in a straight line: a chord of the circle that
    // subtends the turn.
    turningCircleRadius: genome.speed / (2 * Math.sin(maxTurnRadiansPerTick / 2)),
  };
}

/** The Energy a Boid reproduces at, and its Energy Capacity, as derived from its Genome. */
export interface ReproductionAndCapacity {
  readonly reproductionEnergy: number;
  readonly energyCapacity: number;
}

/**
 * The Energy a Boid with `genome` reproduces at, and its Energy Capacity. Pure, so the UI derives
 * them exactly as the core does, from a Boid's Genome.
 */
export function reproductionAndCapacityOf(
  genome: Pick<Genome, "size" | "toughness">,
): ReproductionAndCapacity {
  const mass = massOf(genome.size, genome.toughness);
  return {
    reproductionEnergy: reproductionEnergyOf(mass),
    energyCapacity: energyCapacityOf(mass),
  };
}

/** A Boid's Gut capacity, Digestion rate and Mouthful, as derived from its Genome. */
export interface GutAndDigestion {
  /** The most Energy its Gut can hold. */
  readonly gutCapacity: number;
  /** The most Energy Digestion moves from its Gut into its Energy each tick. */
  readonly digestionEnergyPerTick: number;
  /**
   * The Energy of Food or Carcass it takes in a whole Mouthful. It starts one only when its Gut has
   * room for what it keeps of it.
   */
  readonly mouthful: number;
}

/**
 * The Gut capacity, Digestion rate and Mouthful of a Boid with `genome`. Pure, so the UI derives them
 * exactly as the core does, from a Boid's Genome.
 */
export function gutAndDigestionOf(genome: Pick<Genome, "size" | "toughness">): GutAndDigestion {
  const mass = massOf(genome.size, genome.toughness);
  return {
    gutCapacity: gutCapacityOf(mass),
    digestionEnergyPerTick: digestionEnergyPerTickOf(mass),
    mouthful: mouthfulOf(mass),
  };
}

/** A Boid's Health when whole and how it heals, as derived from its Genome. */
export interface HealthAndHealing {
  /** The Health it has when whole, and at birth. */
  readonly maxHealth: number;
  /** The most Health it heals in one tick while wounded. */
  readonly healthHealedPerTick: number;
  /** The Energy it spends on healing in a tick it heals as much as it can. */
  readonly healingEnergyPerTick: number;
}

/**
 * The Health a Boid with `genome` has when whole, and how fast it heals and at what cost. Pure, so
 * the renderer and UI derive them exactly as the core does, from a Boid's Genome.
 */
export function healthAndHealingOf(genome: Pick<Genome, "size" | "toughness">): HealthAndHealing {
  const mass = massOf(genome.size, genome.toughness);
  const healthHealedPerTick = healthHealedPerTickOf(mass);
  return {
    maxHealth: maxHealthOf(mass),
    healthHealedPerTick,
    healingEnergyPerTick: healthHealedPerTick * HEALING_ENERGY_PER_HEALTH,
  };
}
