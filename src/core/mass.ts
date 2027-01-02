import type { Genome } from "./genome";
import { physiqueOf, type RatingName } from "./ratings";
import {
  CARCASS_ENERGY_PER_MASS,
  CRUISE_SPEED,
  DEFAULT_ENVIRONMENT,
  DEFAULT_SEED,
  DIGESTION_MASS_EXPONENT,
  DIGESTION_PER_UPKEEP,
  EATING_TIME_FIXED_SHARE,
  EATING_TIME_MASS_EXPONENT,
  EATING_TIME_TICKS_PER_MASS,
  ENERGY_CAPACITY_PER_REPRODUCTION_ENERGY,
  GESTATION_MASS_EXPONENT,
  GESTATION_PER_CAPACITY_FILL,
  GUT_CAPACITY_DIGESTION_TICKS,
  HEALING_ENERGY_PER_HEALTH,
  HEALING_MASS_EXPONENT,
  HEALTH_HEALED_PER_MASS,
  HEALTH_MASS_EXPONENT,
  HEALTH_PER_MASS,
  INTAKE_PER_DIGESTION,
  LIGHTEST_TURN_RADIANS_PER_TICK,
  LIVING_ENERGY_PER_MASS,
  LIVING_MASS_EXPONENT,
  POWER_MASS_EXPONENT,
  MASS_PER_SQUARE_SIZE,
  MASS_PER_TOUGHNESS,
  MOVEMENT_ENERGY_PER_MASS_SPEED_SQUARED,
  PLAIN_PHYSIQUE,
  PLAIN_POWER,
  POWER_SHARE_OF_LIVING,
  REPRODUCTION_ENERGY_PER_MASS,
  REPRODUCTION_MASS_EXPONENT,
  SPEED_MASS_HALVING_TURN,
  THICKET_HALF_SLOWING_MASS,
  THICKET_MOST_SLOWING,
} from "./tunables";

// The laws through Mass: every quantity a Boid's Mass sets, each defined here and nowhere else
// (ADR 0003's Upkeep among them, with ADR 0005's Gut, Digestion, Mouthful and Eating Time, and ADR
// 0006's Health, healing and the Energy a Boid is worth at Death). None is stored in the Genome.
// The mechanics read them through the scalar laws, which allocate nothing, or from the per-Boid
// cache (`MassLawCache`); a Genome not yet in a World through the Genome query at the end.

/**
 * A Boid's Mass, from its size and Toughness: 1 at the default Seed's size with no Toughness, and
 * a little more for a default Seed's own Boid, with its Toughness.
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
 * The fraction of its speed a Boid of `mass` keeps while it is in Thicket: Thicket takes more of it
 * the more Mass the Boid has, rising towards THICKET_MOST_SLOWING. It slows whichever speed the
 * Boid moves at, sprint or cruise. Only how far it moves changes: its Upkeep and its Turning Circle
 * stay those of the speed it chose.
 */
export function thicketSpeedFractionOf(mass: number): number {
  return 1 - (THICKET_MOST_SLOWING * mass) / (mass + THICKET_HALF_SLOWING_MASS);
}

/**
 * The part of a Boid's Upkeep that is set by its Genome alone: living, which grows more slowly than
 * its Mass (ADR 0003), plus a share (POWER_SHARE_OF_LIVING) that grows with its Power (ADR 0010).
 * Power's share is priced in absolute Energy (ADR 0011): it grows with Mass only to
 * POWER_MASS_EXPONENT, 0 by default, since the speed, Sight and Bite Power buys are the same at any
 * size, so a small Boid pays as much for a Rating as a big one. At Mass 1 this is today's cost. It is the first term of `upkeepEnergyPerTickOf`, kept
 * apart only so the cache can hold it.
 */
function livingEnergyPerTickOf(mass: number, power: number): number {
  return (
    LIVING_ENERGY_PER_MASS *
    ((1 - POWER_SHARE_OF_LIVING) * mass ** LIVING_MASS_EXPONENT +
      (POWER_SHARE_OF_LIVING * mass ** POWER_MASS_EXPONENT * power) / PLAIN_POWER)
  );
}

/**
 * Upkeep: the Energy a Boid spends in one tick living and moving, before healing. `living` is its
 * living cost, as `MassLawCache` holds it. Moving costs Mass × speed² at the Environment's
 * `movementCost` (ADR 0003), for the `speed` it moved at this tick: its sprint or cruise speed, or
 * none if its Eating Time held it still (ADR 0005). Speed costs Energy only here, so a movement
 * cost of 0 makes it free. The foraging rates are scaled from this same law, through
 * `MASS_1_UPKEEP`.
 */
export function upkeepEnergyPerTickOf(
  living: number,
  mass: number,
  speed: number,
  movementCost: number,
): number {
  return living + mass * speed * speed * (MOVEMENT_ENERGY_PER_MASS_SPEED_SQUARED * movementCost);
}

/**
 * The Upkeep of a Boid of Mass 1, the default Seed's size with no Toughness Mass, at a plain Boid's
 * Power and Sprint speed, moving at the default movement cost. It is worked out at the Sprint
 * speed, though a plain Boid cruises a little slower, so the foraging rates stay anchored where
 * they were before Boids cruised. The foraging rates below are scaled from it (ADR 0005), so
 * Digestion, Mouthfuls, the Gut and Food richness follow Upkeep however living and moving costs are
 * tuned, and stay put when Power's share of living is. It is worked out by the same Upkeep law the
 * World charges, so it can't differ from what such a Boid pays. A default Seed's own Boid, with its
 * Toughness, is a little heavier.
 */
const MASS_1_UPKEEP = (() => {
  const mass = massOf(DEFAULT_SEED.size, 0);
  return upkeepEnergyPerTickOf(
    livingEnergyPerTickOf(mass, PLAIN_POWER),
    mass,
    PLAIN_PHYSIQUE.sprintSpeed,
    DEFAULT_ENVIRONMENT.movementCost,
  );
})();

/**
 * The Energy Digestion moves from a Boid's Gut into its Energy each tick, per unit of Mass raised to
 * DIGESTION_MASS_EXPONENT (ADR 0005): DIGESTION_PER_UPKEEP times a Mass 1 Boid's Upkeep.
 */
const DIGESTION_ENERGY_PER_MASS = DIGESTION_PER_UPKEEP * MASS_1_UPKEEP;

/**
 * The Energy of Food or Carcass a Boid takes in one Mouthful, per unit of Mass (ADR 0005): what a
 * Mass 1 Boid takes in over one Eating Time at INTAKE_PER_DIGESTION times its Digestion.
 */
const MOUTHFUL_ENERGY_PER_MASS =
  INTAKE_PER_DIGESTION * DIGESTION_ENERGY_PER_MASS * EATING_TIME_TICKS_PER_MASS;

/**
 * The Energy a Boid's Gut holds per unit of Mass (ADR 0005): GUT_CAPACITY_DIGESTION_TICKS of a
 * Mass 1 Boid's Digestion.
 */
const GUT_CAPACITY_PER_MASS = GUT_CAPACITY_DIGESTION_TICKS * DIGESTION_ENERGY_PER_MASS;

/**
 * The Energy at which a Boid of `mass` reproduces. It grows with Mass to REPRODUCTION_MASS_EXPONENT,
 * as Digestion and the Mass-scaled part of living cost do (ADR 0011), so a small Boid needs less
 * Energy in absolute terms but takes about as long to earn it as a big one, and breeds no faster
 * for its size. A big Boid needs and stores more Energy, and its store lasts longer against a
 * famine: Power's share of living cost is the same at any Mass, so it weighs more on a small Boid's
 * store.
 */
export function reproductionEnergyOf(mass: number): number {
  return REPRODUCTION_ENERGY_PER_MASS * mass ** REPRODUCTION_MASS_EXPONENT;
}

/** The most Energy a Boid of `mass` can hold: always above what its Reproduction needs. */
export function energyCapacityOf(mass: number): number {
  return ENERGY_CAPACITY_PER_REPRODUCTION_ENERGY * reproductionEnergyOf(mass);
}

/**
 * The spec's GESTATION_TICKS: a Mass-1 Boid's gestation time, GESTATION_PER_CAPACITY_FILL times the
 * ticks it takes to go from the half of its Reproduction Energy a parent keeps to its Energy
 * Capacity, digesting flat out while it cruises. It cruises at a herbivore's Cruise speed with
 * a plain Boid's Power, at the default movement cost, and pays its Upkeep by the same law the
 * World charges, so the design ratio holds however living, moving and Digestion are tuned.
 */
const GESTATION_TICKS = (() => {
  const mass = massOf(DEFAULT_SEED.size, 0);
  const cruisingUpkeep = upkeepEnergyPerTickOf(
    livingEnergyPerTickOf(mass, PLAIN_POWER),
    mass,
    CRUISE_SPEED.herbivore * PLAIN_PHYSIQUE.sprintSpeed,
    DEFAULT_ENVIRONMENT.movementCost,
  );
  const energyToFill =
    (ENERGY_CAPACITY_PER_REPRODUCTION_ENERGY - 0.5) * REPRODUCTION_ENERGY_PER_MASS;
  return (
    (GESTATION_PER_CAPACITY_FILL * energyToFill) / (DIGESTION_ENERGY_PER_MASS - cruisingUpkeep)
  );
})();

/**
 * The ticks a Boid of `mass` waits after it reproduces or is born before it can reproduce:
 * GESTATION_TICKS × mass^GESTATION_MASS_EXPONENT. Read once per Reproduction, so not cached.
 */
export function gestationTicksOf(mass: number): number {
  return GESTATION_TICKS * mass ** GESTATION_MASS_EXPONENT;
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

/** The Energy of a Mass 1 Boid's whole Mouthful. */
const MASS_1_MOUTHFUL = mouthfulOf(1);

/**
 * The Food Richness, in Energy, of Food that holds `mouthfuls` of a Mass 1 Boid's whole Mouthfuls.
 * The tunables count Food richness in these, so "rich" and "poor" stay relative to how Boids eat
 * however the foraging rates are tuned.
 */
export function foodRichnessOfMouthfuls(mouthfuls: number): number {
  return mouthfuls * MASS_1_MOUTHFUL;
}

/** The fixed part of every Mouthful's Eating Time, in ticks: EATING_TIME_FIXED_SHARE of a Mass-1 Boid's whole one. */
const EATING_TIME_FIXED_TICKS = EATING_TIME_FIXED_SHARE * EATING_TIME_TICKS_PER_MASS;

/** The ticks a whole Mouthful holds a Boid of `mass` still: the fixed part, and the rest growing with Mass. Unchanged at Mass 1. */
export function eatingTicksOf(mass: number): number {
  return (
    EATING_TIME_FIXED_TICKS +
    (EATING_TIME_TICKS_PER_MASS - EATING_TIME_FIXED_TICKS) * mass ** EATING_TIME_MASS_EXPONENT
  );
}

/** The ticks a Mouthful of `taken`, out of a whole one of `mouthful`, holds a Boid of `mass` still: the whole fixed part, and its share of the rest. */
export function heldTicksOf(mass: number, taken: number, mouthful: number): number {
  const scaling = eatingTicksOf(mass) - EATING_TIME_FIXED_TICKS;
  return EATING_TIME_FIXED_TICKS + (scaling * taken) / mouthful;
}

/**
 * The Health a Boid of `mass` has when whole (ADR 0006). It grows faster than Mass, so a big Boid is
 * harder to kill for its size (ADR 0018).
 */
export function maxHealthOf(mass: number): number {
  return HEALTH_PER_MASS * mass ** HEALTH_MASS_EXPONENT;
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
 * in proportion to its Mass, less the Energy it has `burnt` from its Health while starving and not
 * healed back (ADR 0018), plus what was in its Gut (a full Gut makes a richer meal), plus whatever
 * Energy it had left, which is nothing after starvation but may be plenty after Death by wounds
 * (ADR 0006). The same for every Death.
 */
export function worthAtDeathOf(
  mass: number,
  energyLeft: number,
  gut: number,
  burnt: number,
): number {
  const meat = Math.max(0, mass * CARCASS_ENERGY_PER_MASS - burnt);
  return meat + Math.max(0, gut) + Math.max(0, energyLeft);
}

/** The buffers that say what a Boid is worth when it dies. */
interface WorthBuffers {
  readonly mass: Float64Array;
  readonly energy: Float64Array;
  readonly gut: Float64Array;
  readonly burnt: Float64Array;
}

/**
 * What Boid `i` is worth if it dies as it stands (`worthAtDeathOf`). A Death and a Swallow both
 * read it here, so a Swallow's check for room in the Gut and what it then takes can't disagree.
 */
export function worthOfBoid(boids: WorthBuffers, i: number): number {
  return worthAtDeathOf(
    boids.mass[i] ?? 0,
    boids.energy[i] ?? 0,
    boids.gut[i] ?? 0,
    boids.burnt[i] ?? 0,
  );
}

/**
 * The laws through Mass the hot path keeps per Boid, worked out once when a Boid is added, since
 * its Genome never changes. A law is cached when it is read for every Boid every tick and costs
 * more than one multiplication of Mass:
 *
 * - Mass itself, which nearly every law and mechanic reads;
 * - its Turning Circle at each of its two speeds, which steering reads every tick (a division);
 * - its living cost, the part of its Upkeep its Genome sets, charged every tick (a power of Mass,
 *   scaled by its Power);
 * - its Digestion, run every tick it has anything in its Gut (a power of Mass);
 * - its maximum Health, checked every tick to see whether it is wounded (a power of Mass);
 * - its healing, run every tick it is wounded (a power of Mass).
 *
 * The rest are worked out from the cached Mass where they are read. Most are one multiplication
 * (Gut capacity, the Mouthful, the Energy it is worth at Death), which costs about what reading a
 * buffer does, and every cached buffer has to be grown and copied as Boids are added and die.
 * Reproduction Energy and Energy Capacity are the exception: since ADR 0011 each is a power of
 * Mass, worked out every tick for every Boid (Reproduction checks each one, Digestion each with
 * anything in its Gut), yet they are not cached, so they break the rule above until a profile shows
 * the cost matters. Eating Time and gestation time are powers but are read once per Mouthful or
 * Reproduction, not every tick, and Thicket's slowing is read only for the Boids in Thicket. Either
 * way a law gives the same number cached or not, since both are worked out by the same law from the
 * same Mass.
 */
export interface MassLawCache {
  readonly mass: Float64Array;
  /** The most each Boid can turn in one tick while it sprints, which sets its widest Turning Circle. */
  readonly sprintMaxTurnRadiansPerTick: Float64Array;
  /** The most each Boid can turn in one tick while it cruises, which sets its tightest Turning Circle. */
  readonly cruiseMaxTurnRadiansPerTick: Float64Array;
  /**
   * The Energy each Boid spends per tick on living, with Power's share: the first term of its
   * Upkeep. `upkeepEnergyPerTickOf` adds moving each tick, because the Environment's movement cost
   * can change while it lives, and Eating Time can hold it still.
   */
  readonly livingEnergyPerTick: Float64Array;
  /** How much each Boid digests per tick. */
  readonly digestionEnergyPerTick: Float64Array;
  /** The Health each Boid has when whole. */
  readonly maxHealth: Float64Array;
  /** How much Health each Boid heals per tick. */
  readonly healthHealedPerTick: Float64Array;
}

/**
 * Works out and caches the laws `MassLawCache` holds for Boid `i`, from its size, the Toughness,
 * Sprint speed and Power its Ratings give (as `PhysiqueCache` holds them), and the speed it cruises
 * at.
 */
export function cacheMassLaws(
  cache: MassLawCache,
  i: number,
  size: number,
  toughness: number,
  sprintSpeed: number,
  cruisingSpeed: number,
  power: number,
): void {
  const mass = massOf(size, toughness);
  cache.livingEnergyPerTick[i] = livingEnergyPerTickOf(mass, power);
  cache.mass[i] = mass;
  cache.sprintMaxTurnRadiansPerTick[i] = maxTurnRadiansPerTickOf(sprintSpeed, mass);
  cache.cruiseMaxTurnRadiansPerTick[i] = maxTurnRadiansPerTickOf(cruisingSpeed, mass);
  cache.digestionEnergyPerTick[i] = digestionEnergyPerTickOf(mass);
  cache.maxHealth[i] = maxHealthOf(mass);
  cache.healthHealedPerTick[i] = healthHealedPerTickOf(mass);
}

// The Genome query: the laws as read for a Genome not yet in a World, such as a test's expected
// Mouthful. A Boid in a World is read from the snapshot. It allocates, so it stays out of the hot
// path.

/** Everything Mass sets for a Genome, by the laws above. */
export interface MassLaws {
  readonly mass: number;
  /**
   * The most the Boid can turn in one tick while it sprints, in radians: the least it can turn at
   * either of its speeds.
   */
  readonly maxTurnRadiansPerTick: number;
  /** The most the Boid can turn in one tick while it cruises, in radians: more, as it moves slower. */
  readonly cruiseMaxTurnRadiansPerTick: number;
  /**
   * The radius, in World units, of the tightest circle the Boid can fly while it sprints: turning as
   * hard as it can each tick at its Sprint speed. It is its widest Turning Circle; cruising, it turns
   * tighter. Wander can tighten or widen it a little from tick to tick.
   */
  readonly turningCircleRadius: number;
  /** The Energy at which it reproduces. */
  readonly reproductionEnergy: number;
  /** The most Energy it can hold. */
  readonly energyCapacity: number;
  /** The most Energy its Gut can hold. */
  readonly gutCapacity: number;
  /** The most Energy Digestion moves from its Gut into its Energy each tick. */
  readonly digestionEnergyPerTick: number;
  /**
   * The Energy of Food or Carcass it takes in a whole Mouthful. It starts one only when its Gut has
   * room for all of it.
   */
  readonly mouthful: number;
  /** The ticks a whole Mouthful holds it still. */
  readonly eatingTicks: number;
  /** The ticks it waits after it reproduces or is born before it can reproduce (Gestation). */
  readonly gestationTicks: number;
  /** The Health it has when whole, and at birth. */
  readonly maxHealth: number;
  /** The most Health it heals in one tick while wounded. */
  readonly healthHealedPerTick: number;
  /** The Energy it spends on healing in a tick it heals as much as it can. */
  readonly healingEnergyPerTick: number;
}

/**
 * Everything Mass sets for a Boid with `genome`, worked out by the same laws the core runs, so it
 * can't disagree with a Boid in a World. It needs only what those laws read: size, the Ratings its
 * Toughness and Sprint speed come from, and the Diet that sets its Cruise speed.
 */
export function massLawsOf(genome: Pick<Genome, "size" | "diet" | RatingName>): MassLaws {
  const { sprintSpeed, toughness } = physiqueOf(genome);
  const mass = massOf(genome.size, toughness);
  const cruisingSpeed = CRUISE_SPEED[genome.diet] * sprintSpeed;
  const maxTurnRadiansPerTick = maxTurnRadiansPerTickOf(sprintSpeed, mass);
  const healthHealedPerTick = healthHealedPerTickOf(mass);
  return {
    mass,
    maxTurnRadiansPerTick,
    cruiseMaxTurnRadiansPerTick: maxTurnRadiansPerTickOf(cruisingSpeed, mass),
    // Each tick the Boid turns, then moves its Sprint speed in a straight line: a chord of the
    // circle that subtends the turn.
    turningCircleRadius: sprintSpeed / (2 * Math.sin(maxTurnRadiansPerTick / 2)),
    reproductionEnergy: reproductionEnergyOf(mass),
    energyCapacity: energyCapacityOf(mass),
    gutCapacity: gutCapacityOf(mass),
    digestionEnergyPerTick: digestionEnergyPerTickOf(mass),
    mouthful: mouthfulOf(mass),
    eatingTicks: eatingTicksOf(mass),
    gestationTicks: gestationTicksOf(mass),
    maxHealth: maxHealthOf(mass),
    healthHealedPerTick,
    healingEnergyPerTick: healthHealedPerTick * HEALING_ENERGY_PER_HEALTH,
  };
}
