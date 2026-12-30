import type { Environment } from "./environment";
import type { Genome, TraitName } from "./genome";
import type { Disc } from "./geometry";
import type { Range } from "./random";
import type { Thicket } from "./thicket";
import type { Obstacle, SpeciesDefinition } from "./world";

/**
 * A plain Boid's physical quantities, the quantities at Rating 10: speed and Sight range are in
 * World units (per tick for speed), cone width in radians, Bite in Health per Bite before
 * Toughness. The default Seed's Ratings, all at 10, give these.
 */
export const PLAIN_PHYSIQUE = {
  sprintSpeed: 1.5,
  // Ticks of sprinting a plain Boid's full Stamina pool lasts: a second and a half at normal
  // speed, a burst rather than a run. At three seconds 15 of 17 hunters shed Stamina below a
  // plain Boid's for its Power, and carnivores died out at 2× Food regrowth in most seeds of
  // Archipelago and Canyons (the stage 3 retune).
  staminaTicks: 90,
  sightRange: 50,
  sightConeWidthRadians: (Math.PI * 4) / 3,
  bite: 1,
  toughness: 1,
} as const;

/** The area, in square World units, a plain Boid's Sight spans (range² × cone width / 2). */
export const PLAIN_SIGHT_AREA =
  (PLAIN_PHYSIQUE.sightRange ** 2 * PLAIN_PHYSIQUE.sightConeWidthRadians) / 2;

/** The lowest and highest a Rating can be. */
export const RATING_BOUNDS = { min: 0, max: 20 } as const;

/**
 * Each Rating's quantity at Rating 0, 10 and 20, mapped piecewise-linearly through those points.
 * Sight's quantity is its area in square World units. The quantities at 10 are a plain Boid's.
 */
export const RATING_SCALES = {
  // Relative to a plain Boid's speed: a fifth of it at 0, twice it at 20.
  sprintRating: {
    atZero: 0.2 * PLAIN_PHYSIQUE.sprintSpeed,
    atTen: PLAIN_PHYSIQUE.sprintSpeed,
    atTwenty: 2 * PLAIN_PHYSIQUE.sprintSpeed,
  },
  // Relative to a plain Boid's Stamina pool: a quarter of it at 0, three times it at 20.
  staminaRating: {
    atZero: 0.25 * PLAIN_PHYSIQUE.staminaTicks,
    atTen: PLAIN_PHYSIQUE.staminaTicks,
    atTwenty: 3 * PLAIN_PHYSIQUE.staminaTicks,
  },
  // Relative to a plain Boid's Sight area: a quarter of it at 0, twice it at 20.
  sightRating: {
    atZero: 0.25 * PLAIN_SIGHT_AREA,
    atTen: PLAIN_SIGHT_AREA,
    atTwenty: 2 * PLAIN_SIGHT_AREA,
  },
  // Relative to a plain Boid's Bite: none at 0, four times it at 20.
  biteRating: { atZero: 0, atTen: PLAIN_PHYSIQUE.bite, atTwenty: 4 * PLAIN_PHYSIQUE.bite },
  // Relative to a plain Boid's Toughness: none at 0, five times it at 20.
  toughnessRating: {
    atZero: 0,
    atTen: PLAIN_PHYSIQUE.toughness,
    atTwenty: 5 * PLAIN_PHYSIQUE.toughness,
  },
} as const;

/** The power of a Rating its Power price rises with: above 1, so each point costs more than the last. */
export const POWER_PRICE_EXPONENT = 1.5;

/**
 * The share of the way to a plain Boid's Power (100) that a Child's Power moves in Reproduction at
 * the default Mutation rate. It scales with the Mutation rate, to a whole pull at most.
 */
export const POWER_PULL_AT_DEFAULT_MUTATION = 0.1;

/** The Power of a plain Boid, every Rating at 10: the Power the Ratings' prices are scaled to. */
export const PLAIN_POWER = 100;

/** The lowest and highest Sight shape: 0 sees narrow and far, 1 wide and near. */
export const SIGHT_SHAPE_BOUNDS = { min: 0, max: 1 } as const;

/** The narrowest and widest Sight cone, in radians. */
export const SIGHT_CONE_BOUNDS = { min: Math.PI / 6, max: Math.PI * 2 } as const;

/** The shortest and longest Sight range, in World units, whatever the Sight Rating and shape. */
export const SIGHT_RANGE_BOUNDS = { min: 10, max: 150 } as const;

/** The Sight shape that gives a plain Boid's cone width. */
export const PLAIN_SIGHT_SHAPE =
  (PLAIN_PHYSIQUE.sightConeWidthRadians - SIGHT_CONE_BOUNDS.min) /
  (SIGHT_CONE_BOUNDS.max - SIGHT_CONE_BOUNDS.min);

/**
 * The Seed a Species starts from when it is given none, and the Traits a partial Seed leaves out:
 * a plain Boid, every Rating at 10 (Power 100) and the Sight shape that gives a plain Boid's Sight.
 */
export const DEFAULT_SEED: Genome = {
  sprintRating: 10,
  size: 4,
  sightRating: 10,
  sightShape: PLAIN_SIGHT_SHAPE,
  // A herbivore chases nothing, so its Bite serves only to Bite back at what attacks it.
  biteRating: 10,
  // Some Toughness from the start, so that its first units already count against Bites (ADR 0006).
  // It makes a default Seed's Boid a little heavier than Mass 1, the Boid the foraging rates are
  // scaled from.
  toughnessRating: 10,
  staminaRating: 10,
  // The Movement and Drives Traits start near their neutral values, not on them, so every
  // mechanism is In Play and evolution can move them. Neutral is cruise speed 1, Hunger threshold
  // 0, and Alarm and Confidence response 0. PLAIN_CARNIVORE_SEED inherits them but its Cruise speed.
  cruiseSpeed: 0.9,
  hungerThreshold: 0.1,
  alarmResponse: 0.2,
  confidenceResponse: 0.1,
  herding: 1,
  diet: 0,
  // Near the kill end and not on it, so evolution has a slope towards drinking.
  feedingStyle: 0.95,
  smallerAttitude: 0,
  similarAttitude: 0,
  largerAttitude: 0,
  dietAttitude: 0,
  // A default Boid is a herbivore, so it heads for Food it sees, small or rich alike, and leaves
  // Carcasses alone. Its two Food bands start equal, so it treats all Food as one Food Attitude did,
  // and Mutation gives each a gradient to evolve along.
  smallFoodAttitude: 1,
  richFoodAttitude: 1,
  carcassAttitude: 0,
  // Boids start wary of the Player, as the Scare mode suggests; evolution may teach them otherwise.
  playerAttitude: -2,
  // Boids start indifferent to Thicket, so evolution discovers whether to seek it out.
  thicketAttitude: 0,
};

/** The bounds of every Attitude, from chasing hard to fleeing hard. */
const ATTITUDE_BOUNDS = { min: -5, max: 5 };

/** The bounds of the Alarm response: 0 ignores Alarm, 2 doubles what it adds to a flight. */
export const ALARM_RESPONSE_BOUNDS = { min: 0, max: 2 } as const;

/**
 * The bounds of the Confidence response. Capped at 1 so Confidence can scale an Attitude to
 * nothing but never flip its sign.
 */
export const CONFIDENCE_RESPONSE_BOUNDS = { min: 0, max: 1 } as const;

/** The lowest and highest value each Trait can take, whatever a Seed asks for. */
export const TRAIT_BOUNDS: { readonly [Name in TraitName]: { min: number; max: number } } = {
  sprintRating: RATING_BOUNDS,
  size: { min: 1, max: 15 },
  sightRating: RATING_BOUNDS,
  sightShape: SIGHT_SHAPE_BOUNDS,
  biteRating: RATING_BOUNDS,
  toughnessRating: RATING_BOUNDS,
  staminaRating: RATING_BOUNDS,
  cruiseSpeed: { min: 0, max: 1 },
  hungerThreshold: { min: 0, max: 1 },
  alarmResponse: ALARM_RESPONSE_BOUNDS,
  confidenceResponse: CONFIDENCE_RESPONSE_BOUNDS,
  herding: ATTITUDE_BOUNDS,
  diet: { min: 0, max: 1 },
  feedingStyle: { min: 0, max: 1 },
  smallerAttitude: ATTITUDE_BOUNDS,
  similarAttitude: ATTITUDE_BOUNDS,
  largerAttitude: ATTITUDE_BOUNDS,
  dietAttitude: ATTITUDE_BOUNDS,
  smallFoodAttitude: ATTITUDE_BOUNDS,
  richFoodAttitude: ATTITUDE_BOUNDS,
  carcassAttitude: ATTITUDE_BOUNDS,
  playerAttitude: ATTITUDE_BOUNDS,
  thicketAttitude: ATTITUDE_BOUNDS,
};

/** The Environment a World starts with when it is given none, and the parts a partial one leaves out. */
export const DEFAULT_ENVIRONMENT: Environment = {
  movementCost: 1,
  foodRegrowthRate: 1,
  // Lively enough that Traits visibly evolve and Species split within ten minutes, with the
  // default World's herbivores and carnivores both still alive at the end (npm run balance).
  mutationRate: 0.05,
  // 90 seconds at normal speed.
  carcassFadeTicks: 5400,
  // Below the Divergence of two groups a quarter of size's range apart and alike in every other
  // Trait (0.08, ADR 0012), so groups apart in Feeding style or Diet as well as size can split.
  // With many Traits, two-means finds false gaps in small single-peaked Species, and at 0.08 this,
  // not the gap test, kept plain Species from splitting falsely (ADR 0012). That guard was measured
  // at 0.08, with 22 Traits; it was not re-measured at 0.06, nor with Feeding style as a 23rd. The
  // stage 4 retune lowered it from 0.08: more Species ended in different Niches.
  speciationThreshold: 0.06,
};

/**
 * How far each Trait of a Spawned Boid may start from its Species' Seed, in Mutations at the
 * Environment's rate: its jitter, the most a Trait may move either way as a share of the Trait's
 * range, is this many times the Mutation rate. That jitter is what gives a Species its starting
 * Spread. A couple of Mutations gives selection variation to work on from the first tick, as a
 * single peak, which the Speciation threshold keeps from splitting (see SPECIATION_GAP_MULTIPLE).
 * With no Mutation, Spawned Boids start as exact copies of the Seed.
 */
export const STARTING_JITTER_IN_MUTATIONS = 2;

/** The lowest and highest value each part of the Environment can take, whatever the user asks for. */
export const ENVIRONMENT_BOUNDS: {
  readonly [Name in keyof Environment]: { min: number; max: number };
} = {
  movementCost: { min: 0, max: 5 },
  foodRegrowthRate: { min: 0, max: 5 },
  mutationRate: { min: 0, max: 0.5 },
  // From 5 seconds to 5 minutes at normal speed. Never 0: every Carcass lasts at least a while.
  carcassFadeTicks: { min: 300, max: 18000 },
  // Divergence never exceeds 1, so a threshold of 1 turns Speciation off.
  speciationThreshold: { min: 0.02, max: 1 },
};

/**
 * The Energy a Food Patch holds when full, per square World unit of its area, whatever its Food
 * richness: 10 Energy per 20 × 20 units, so a richer Patch holds fewer, bigger Food. It also sets how
 * fast a Patch regrows, so Food regrowth stays a clean dial for population size however rich or poor
 * the Patches are. Every Patch holds at least one Food.
 */
export const FOOD_ENERGY_PER_SQUARE_UNIT = 10 / 400;

/**
 * Ticks an emptied Food Patch takes to regrow to its cap at the default regrowth rate (7.5 s at
 * normal speed). Bigger Patches regrow more Energy per tick, in proportion to their area. Grazed
 * Patches regrow at this pace however much is left in them, so it sets how many herbivores the
 * default Food Patches feed (npm run balance counts them).
 */
export const FOOD_REGROWTH_TICKS = 450;

/**
 * How sharply Diet punishes a generalist (ADR 0003). Energy from Food is scaled by
 * (1 − diet)^this and Energy from Carcasses by diet^this. Above 1, the two shares add up to less than
 * 1 anywhere between the ends, so a generalist earns less from either source than a specialist
 * does from its own: at 2, a Diet of 0.5 keeps a quarter of each. Pure herbivores and pure
 * carnivores keep everything from their own source whatever its value.
 */
export const DIET_CURVE_EXPONENT = 2;

/** How far, in World units, a Food reaches from its centre: a Boid touching that eats it. */
export const FOOD_RADIUS = 1.5;

/**
 * The radius, in World units, of each Food Patch the user paints with one dab of the Food brush.
 * With FOOD_ENERGY_PER_SQUARE_UNIT it sets how much Energy each dab adds: a few Food of the default
 * richness.
 */
export const FOOD_PATCH_BRUSH_RADIUS = 30;

/**
 * The meat of a dead Boid: the Energy it is worth per unit of its Mass, on top of what was in its
 * Gut and whatever Energy it had left (ADR 0006). A Boid of Mass 1 is worth at
 * least 40, as it was when a Carcass's worth was set by size.
 */
export const CARCASS_ENERGY_PER_MASS = 40;

/**
 * The heaviest Boid a Boid can swallow, as a share of its own Mass. By Mass, so Toughness, which
 * adds Mass, guards against Swallowing too.
 */
export const SWALLOW_MASS_RATIO = 0.2;

/**
 * How Feeding style's curve bends, as Diet's does: a Bite's kill part is style^this and its drink
 * part (1 − style)^this. Above 1, so a mixed style is weaker at each job than a specialist, its
 * parts add to less than one Bite, most of all in the middle, and neither part is flat anywhere,
 * so selection has a slope from kill towards drink. The nearer this is to 1, the less a mixed
 * style loses: the herbivore Seed, near the kill end, keeps nearly all of its wound, and the
 * carnivore Seed, between the ends, wounds more than it drinks. The stage 4 retune lowered it
 * from 1.5: at 1.5 the slope near the kill end was too shallow for drinking to pay.
 */
export const FEEDING_STYLE_CURVE_EXPONENT = 1.2;
/**
 * What a drink-end Bite of Bite Rating 10 drinks per tick from a Boid of no Toughness, in a Mass-1
 * Boid's Digestion per tick: as fast as a Mass-1 Boid takes in a Mouthful (INTAKE_PER_DIGESTION),
 * so a drinker that stays on its victim fills its Gut as fast as an eater, but never takes a kill's
 * big meal, and its victim flees, heals and Bites back. At 1, the spec's start, Drinking was under
 * 1% of the meat Boids kept and never paid (the stage 4 retune).
 */
export const DRINK_PER_DIGESTION = 8;

/**
 * The Energy at which a Mass 1 Boid splits off a Child (Reproduction), sharing its Energy with it;
 * other Boids need this times Mass to REPRODUCTION_MASS_EXPONENT (ADR 0011). A Spawned
 * Boid starts with half of what it needs, as a Child does. With DIGESTION_PER_UPKEEP it sets how fast
 * Boids breed: a well-fed Mass 1 Boid makes up that half from what it nets each tick of Digestion,
 * DIGESTION_PER_UPKEEP − 1 times its Upkeep. Low enough that a default World's Boid reproduces many
 * times in ten minutes.
 */
export const REPRODUCTION_ENERGY_PER_MASS = 60;

/**
 * The power of Mass that the Energy needed for Reproduction grows with (ADR 0011). Below 1, as
 * Digestion and the Mass-scaled part of living cost grow with LIVING_MASS_EXPONENT, so a small Boid
 * no longer breeds proportionally faster on the same Food, and so no longer evolves faster. A full
 * store does not last the same time at every size: Power's share of living cost is the same at any
 * Mass (POWER_MASS_EXPONENT), so it weighs more on a small Boid's store, and a big Boid's lasts
 * longer. At Mass 1 any value gives today's REPRODUCTION_ENERGY_PER_MASS. The retune may move it
 * between 0.75 and 1.
 */
export const REPRODUCTION_MASS_EXPONENT = 0.75;

/**
 * A Boid's Energy Capacity as a multiple of the Energy its Reproduction needs: above 1, so that a
 * Boid can always reach it (ADR 0003). Digestion pauses at the capacity, so what a Boid eats waits
 * in its Gut (ADR 0005). A Boid waiting on Gestation with Energy enough to reproduce goes on
 * digesting, so a well-fed one banks Energy up to the capacity, where it binds. A Gut also backs up
 * because eating outpaces Digestion (INTAKE_PER_DIGESTION). The stage 4 retune lowered it from 1.5,
 * with a longer Gestation, so that banking reaches it: at 1.5 it held Digestion back in about 1% of
 * Boid-ticks at most.
 */
export const ENERGY_CAPACITY_PER_REPRODUCTION_ENERGY = 1.3;

/**
 * A Mass-1 Boid's gestation time, as a multiple of the ticks it takes to go from the Energy a
 * parent keeps (half its Reproduction Energy) to its Energy Capacity, digesting flat out while
 * cruising at the plain herbivore's Cruise speed. Above 1, so a Boid netting more than 1 / this of
 * that rate reaches its capacity before its gestation ends and banks there, and one netting too
 * little to make up the other half of its Reproduction Energy within its gestation never waits on
 * it. The stage 4 retune raised it from 1 so that Energy Capacity binds; at 2 and over, fewer
 * Species ended in different Niches.
 */
export const GESTATION_PER_CAPACITY_FILL = 1.75;

/**
 * The power of Mass that gestation time grows with, about real animals' law: well below 1, so a
 * small Boid waits somewhat less than a Mass-1 one and a big Boid somewhat longer, far from in
 * proportion to its Mass.
 */
export const GESTATION_MASS_EXPONENT = 0.25;

/**
 * The flat Energy costs per tick a plain Boid paid for its Sight range, Sight cone and Bite before
 * stage 2 (0.0001 per unit of range, 0.001 per radian of cone, 0.005 per unit of Bite), when each
 * physical Trait had a cost of its own. Power's share of living cost takes their place (ADR 0010),
 * so they are folded into LIVING_ENERGY_PER_MASS rather than dropped: a Mass 1 Boid of Power 100
 * pays what a plain Boid paid with them.
 */
export const PLAIN_FLAT_TRAIT_COSTS = 50 * 0.0001 + ((4 * Math.PI) / 3) * 0.001 + 1 * 0.005;

/**
 * Energy a Boid of Power 100 spends each tick to keep its Mass alive, per unit of Mass raised to
 * LIVING_MASS_EXPONENT (ADR 0003): the living cost of a Mass 1 Boid before stage 2, plus the flat
 * Sight and Bite costs it paid then (PLAIN_FLAT_TRAIT_COSTS). There is no flat living cost on top:
 * a small Boid is cheap to keep alive, so it digests well over its Upkeep, and the trade-off for
 * being small is being eaten, not starving (#33).
 */
export const LIVING_ENERGY_PER_MASS = 0.018 + PLAIN_FLAT_TRAIT_COSTS;

/**
 * The share of a Mass 1 Boid's living cost that grows with its Power (ADR 0010): the rest is the
 * same at any Power. A Boid of Mass m and Power P pays, each tick (ADR 0011),
 *
 *   LIVING_ENERGY_PER_MASS × ((1 − this) × m^LIVING_MASS_EXPONENT
 *                            + this × m^POWER_MASS_EXPONENT × P / PLAIN_POWER),
 *
 * so a Mass 1 Boid of Power 100 pays LIVING_ENERGY_PER_MASS's whole rate. It starts as the flat
 * Sight and Bite costs' share of a plain Boid's living cost, which Power's share took over.
 */
export const POWER_SHARE_OF_LIVING = PLAIN_FLAT_TRAIT_COSTS / LIVING_ENERGY_PER_MASS;

/**
 * The power of Mass that living costs, Power's share aside, grow with. Below 1, like real metabolic
 * scaling, so small Boids are cheap to keep alive. While REPRODUCTION_MASS_EXPONENT equals it, a
 * Boid's store grows with Mass as this part of living cost does, so this part gives a big Boid no
 * edge in a famine: what edge it has comes from Power's share, the same at any Mass.
 */
export const LIVING_MASS_EXPONENT = 0.75;

/**
 * The power of Mass that Power's share of living cost grows with (ADR 0011). 0: a Rating costs the
 * same Energy at any size, as the absolute speed, Sight and Bite it gives are the same at any size.
 * At Mass 1 any value gives today's cost. The retune may raise it towards LIVING_MASS_EXPONENT.
 */
export const POWER_MASS_EXPONENT = 0;

/**
 * Energy a Boid spends moving per tick, per unit of Mass × speed², at the default movement cost of
 * 1 (ADR 0003). Speed has no other Energy cost, so sprint speed is dear and big and fast very dear. A
 * Mass 1 Boid at the default Seed's speed spends under a third of its Upkeep on moving. At 0.0025
 * moving was so cheap that herbivores shrank and then sped up; dearer, and speed falls towards its
 * minimum.
 */
export const MOVEMENT_ENERGY_PER_MASS_SPEED_SQUARED = 0.006;

/**
 * A Mass 1 Boid's Digestion as a multiple of its Upkeep (ADR 0005). It caps how fast any Boid can
 * gain Energy at all: a well-fed Mass 1 Boid nets one less than this many times its Upkeep, which
 * with REPRODUCTION_ENERGY_PER_MASS sets how often it can reproduce.
 */
export const DIGESTION_PER_UPKEEP = 3;

/**
 * What a Boid takes in per tick while eating (a whole Mouthful over its Eating Time) as a multiple
 * of its Digestion, for a Mass 1 Boid (ADR 0005). Well above 1, so a meal fills the Gut and a sated
 * Boid has to stop and digest. It falls as Mass grows, since Digestion grows with a higher power of
 * Mass than intake does (DIGESTION_MASS_EXPONENT against EATING_TIME_MASS_EXPONENT), but stays
 * several times over for every Mass the Traits allow.
 */
export const INTAKE_PER_DIGESTION = 8;

/**
 * The ticks of Digestion a Mass 1 Boid's full Gut holds (ADR 0005): a real buffer, over 6 seconds at
 * normal speed, that it fills many times faster while eating (INTAKE_PER_DIGESTION). A bigger Boid's
 * Gut lasts longer, since Gut capacity grows in proportion to Mass and Digestion more slowly.
 */
export const GUT_CAPACITY_DIGESTION_TICKS = 400;

/**
 * The ticks a whole Mouthful holds a Boid still, per unit of Mass raised to
 * EATING_TIME_MASS_EXPONENT (ADR 0005), so a Mass 1 Boid eats a default Food in
 * DEFAULT_FOOD_RICHNESS_MOUTHFULS of these. A part Mouthful, cut short by its Gut or by what is
 * left, holds it for the whole fixed part (EATING_TIME_FIXED_SHARE) and that part of the rest.
 */
export const EATING_TIME_TICKS_PER_MASS = 10;

/**
 * The share of a Mass-1 Boid's whole Eating Time that is fixed, the same at any Mass, and paid in
 * full by every Mouthful, even one cut short (ADR 0011). A small Boid at a bush pays it on each of
 * its many tiny Mouthfuls; a big Boid on crumbs pays it for each scrap. So crumbs favour small Boids,
 * bushes big ones, and Food of a few Mouthfuls a medium one. At a bush, the Energy taken in per
 * tick of eating, against Upkeep, peaks at Mass (share / (1 − share))²: Mass 1 at a half, 2.25 at
 * 0.6, where the size-balance retune set it, so bushes lean to Boids bigger than plain.
 */
export const EATING_TIME_FIXED_SHARE = 0.6;

/**
 * The power of Mass that Eating Time grows with. Below 1, the power Mouthfuls grow with, so a big
 * Boid stands still longer for each Mouthful but takes in more per tick of eating.
 */
export const EATING_TIME_MASS_EXPONENT = 0.5;

/**
 * The power of Mass that Digestion grows with. Below 1, like living costs, so a bigger Boid digests
 * more per tick but less for its size, and takes longer to empty its bigger Gut. The same as living
 * costs' power, so with no flat living cost a well-fed small Boid still breeds sooner than a big one.
 */
export const DIGESTION_MASS_EXPONENT = 0.75;

/**
 * The Food richness of a Patch painted without one, in a Mass 1 Boid's Mouthfuls: a default
 * Boid eats a default Food in two. Counting richness in Mouthfuls keeps "rich" and "poor" relative to
 * how Boids eat. A Boid's Diet scales what it eats by (1 − diet)^DIET_CURVE_EXPONENT, so a pure
 * carnivore gains none.
 */
export const DEFAULT_FOOD_RICHNESS_MOUTHFULS = 2;

/**
 * The poorest and richest a Food Patch can be, in a Mass 1 Boid's Mouthfuls. At the poor end
 * a Food is a crumb even a small Boid takes in one Mouthful; at the rich end a "bush" fills a Mass 1
 * Boid's Gut several times over.
 */
export const FOOD_RICHNESS_BOUNDS_MOUTHFULS = { min: 0.1, max: 20 } as const;

/**
 * The Health a Boid has when whole, per unit of Mass (ADR 0006). Against the default World's
 * carnivores' Bite, cut by the herbivores' Toughness (TOUGHNESS_HALVING_BITES), it sets how long a
 * carnivore must stay in contact to kill a herbivore of its Seed. At 45 the carnivores starved in
 * the opening minutes in some Random Seeds; at 30 hunting pushed herbivores small and fast.
 */
export const HEALTH_PER_MASS = 35;

/**
 * The Toughness that halves the Health every Bite on a Boid takes (ADR 0006): a Bite of strength
 * Bite takes Bite × this / (this + Toughness). Near the starting Bites of the default Seed and the
 * default World's carnivores, so that the first unit of Toughness already takes a real share off
 * every Bite. Tuned together with the Seeds' starting Toughness.
 */
export const TOUGHNESS_HALVING_BITES = 2;

/**
 * The Health a wounded Boid heals each tick, per unit of Mass raised to HEALING_MASS_EXPONENT
 * (ADR 0006): a small share of HEALTH_PER_MASS, so healing from nothing to whole takes far longer
 * than a hunt, and a Boid that gets away from a hunter is still weak if caught again soon.
 */
export const HEALTH_HEALED_PER_MASS = 0.05;

/**
 * The power of Mass that healing grows with. Below 1, like living costs and Digestion, so a big Boid
 * heals more per tick but takes longer to heal from nothing to whole.
 */
export const HEALING_MASS_EXPONENT = 0.75;

/**
 * The Energy a Boid spends on each unit of Health it heals (ADR 0006), so wounds cost food: with
 * HEALTH_PER_MASS against REPRODUCTION_ENERGY_PER_MASS, healing from nothing to whole costs a Boid
 * over half the Energy its Reproduction needs.
 */
export const HEALING_ENERGY_PER_HEALTH = 1;

/** Largest random change to a Boid's heading in one tick, so it drifts instead of flying straight. */
export const BOID_WANDER_RADIANS_PER_TICK = 0.05;

/** How many times longer a Stamina pool takes to refill, cruising, than it lasts sprinting: so a deeper pool is slower to fill but never worse. */
export const STAMINA_REFILL_MULTIPLE = 3;
/** The share of a full pool a Boid whose Stamina ran dry must refill before it sprints again, so it doesn't flicker between the two, and a tired hunter gives up the chase. */
export const STAMINA_RECOVERED_SHARE = 0.5;
/** How far below its Hunger threshold a Boid's chase Attitudes start to fade in (smoothstep from threshold − this to threshold), so their pull never jumps, and a threshold of 0 never fades a chase. */
export const HUNGER_FADE_WIDTH = 0.2;
/** The pull from other Boids' Attitudes, chase or flee, that makes a Boid sprint: a third of the plain carnivore's chase, so its chase does and a faint mutated Attitude doesn't. */
export const SPRINT_PULL_LEVEL = 0.1;
/** Ticks for a Boid's Alarm to halve with nothing to renew it: two seconds at normal speed. */
export const ALARM_HALF_LIFE_TICKS = 120;
/** The share of a fleeing flockmate's Alarm a Boid that sees it takes on. Below 1, so each flockmate it passes through passes on less, and a stampede spreads and then dies out. */
export const ALARM_PASSED_ON_SHARE = 0.6;
/** Alarm × Alarm response at or above which a Boid sprints, if it may. */
export const ALARM_SPRINT_LEVEL = 0.5;
/** The own-Species Boids in Sight at which Confidence is a half: it is 0 alone and nears 1 in a crowd. At a half, Confidence leaves Attitudes as they are. */
export const CONFIDENCE_HALF_COUNT = 4;

/**
 * Mass per square unit of size: a Boid is a disc of radius size, so its Mass grows with the
 * disc's area. Set so that a Boid of the default Seed's size with no Toughness has a Mass of 1
 * (ADR 0003).
 */
export const MASS_PER_SQUARE_SIZE = 1 / DEFAULT_SEED.size ** 2;

/**
 * Mass each unit of Toughness adds, whatever the Boid's size: a quarter of the Mass of a Boid of the
 * default Seed's size with none. Added rather than multiplied, so a tiny Boid can't make itself safe
 * from every lone Bite for almost nothing.
 */
export const MASS_PER_TOUGHNESS = 0.25;

/**
 * The most a Boid can turn in one tick as its speed × Mass falls towards nothing. Heavier and
 * faster Boids turn less (SPEED_MASS_HALVING_TURN), so their Turning Circle is wider.
 */
export const LIGHTEST_TURN_RADIANS_PER_TICK = 0.2;

/**
 * The speed × Mass at which a Boid can turn only half of LIGHTEST_TURN_RADIANS_PER_TICK in a tick.
 * Set at the default Seed's speed, so a Mass 1 Boid at that speed turns at most half of it, as every
 * Boid did before Mass; a Boid with twice its speed × Mass turns a third less, and with five
 * times only a third as much.
 */
export const SPEED_MASS_HALVING_TURN = PLAIN_PHYSIQUE.sprintSpeed;

/**
 * The most of its speed Thicket can take from a Boid, approached as its Mass grows without limit.
 * Set so that a Boid of the greatest Mass the Trait bounds allow, which is near that limit, loses
 * well over half its speed in Thicket (THICKET_HALF_SLOWING_MASS sets how fast the curve rises).
 */
export const THICKET_MOST_SLOWING = 0.7;

/**
 * The Mass Thicket takes half of THICKET_MOST_SLOWING from: twice the Mass of a default Seed's
 * Boid, so that Boid loses a third of it, a Boid of the least Mass hardly any, and a Boid of the
 * greatest Mass most of it.
 */
export const THICKET_HALF_SLOWING_MASS =
  2 *
  (MASS_PER_SQUARE_SIZE * DEFAULT_SEED.size ** 2 + MASS_PER_TOUGHNESS * PLAIN_PHYSIQUE.toughness);

/**
 * The fraction of its Sight range a Boid keeps while it is in Thicket: half, so that hiding in it
 * costs a small Boid sight of what is coming, and a hunter lurking there is half-blind too. Only
 * the range is cut, not the cone, and only the Sight of the Boids inside: others see them as ever.
 */
export const THICKET_SIGHT_RANGE_FRACTION = 0.5;

/** Flockmates in Sight closer than this, in World units, push a Boid away (separation). */
export const SEPARATION_RANGE = 20;

/** How hard the separation Flocking Rule pushes every Boid: a law, not a Trait. */
export const SEPARATION_WEIGHT = 3;

/** How strongly each point of Herding pulls a Boid towards the middle of its flockmates in Sight. */
export const COHESION_PER_HERDING = 1;

/** How strongly each point of Herding turns a Boid to the heading of its flockmates in Sight. */
export const ALIGNMENT_PER_HERDING = 0.8;

/**
 * The Size bands, on the relative size Cue ρ = (other − own) / (other + own): an Attitude by a
 * band is full strength beyond `distinctFrom` of |ρ| and fades smoothly (smoothstep) to nothing at
 * `similarWithin`, where the similar band takes over, so a Boid's Attitude never jumps as the
 * other's size crosses a band edge.
 */
export const SIZE_BANDS = { similarWithin: 0.05, distinctFrom: 0.2 };

/**
 * Where the Food bands meet, in the eater's own Mouthfuls of a Food's Food Richness (ADR 0011): below
 * smallBelowMouthfuls a Food is small Food, above richAboveMouthfuls rich Food, blending smoothly
 * between (smoothstep, as SIZE_BANDS do). In its own Mouthfuls, the same crumb is a meal to a small
 * Boid and a scrap to a big one.
 */
export const FOOD_BANDS = { smallBelowMouthfuls: 1, richAboveMouthfuls: 4 } as const;

/** How far ahead, in World units, a Boid watches for Obstacles and Walls to steer around. */
export const AVOIDANCE_LOOKAHEAD = 50;

/** The gap, in World units, a Boid aims to leave between itself and an Obstacle it passes. */
export const OBSTACLE_CLEARANCE = 10;

/** How hard a nearby Wall pushes a Boid's steering away from it, against its Flocking Rules. */
export const WALL_AVOIDANCE_WEIGHT = 4;

/**
 * The most Species a World can have alive at once: Speciation is skipped while it has this many,
 * so that an unlucky Speciation threshold can't splinter the World into dozens of Species.
 */
export const MAX_LIVING_SPECIES = 8;

/**
 * How far round the colour wheel a new Species' colour sits from its parent Species', either way:
 * far enough to tell the two apart, near enough to see they're related.
 */
export const SPECIATION_HUE_SHIFT_DEGREES = { min: 40, max: 100 } as const;

/**
 * Ticks between split checks: five seconds at normal speed. The check runs in the last Tick of
 * every this many.
 */
export const SPECIATION_CHECK_TICKS = 300;

/** Passes of two-means grouping per check. Grouping stops early when no Boid changes group. */
export const SPECIATION_GROUPING_PASSES = 8;

/**
 * How many times the spread within the groups, along the line joining their averages, the gap
 * between them must be. Above the ratio a flat single-peaked spread gives when cut in two
 * (√12 ≈ 3.5), so in one Trait a single peak of any width never passes. Across many Traits a small
 * single-peaked Species can show a false gap, and the Speciation threshold is what protects it
 * (ADR 0012's Consequences).
 */
export const SPECIATION_GAP_MULTIPLE = 4;

/**
 * The fewest Boids a split founds a Species with (the Founding minimum): this many, or this share
 * of the Species, whichever is more.
 */
export const FOUNDING_MINIMUM = { boids: 10, share: 0.05 } as const;

/**
 * Ticks after a split before the new Species or its parent is checked again (the Speciation pause):
 * a minute at normal speed.
 */
export const SPECIATION_PAUSE_TICKS = 3600;

/**
 * How many times each Trait counts in Divergence, against 1 for any Trait left out. The Traits
 * that set how a Boid lives count most.
 */
export const DIVERGENCE_WEIGHTS: Partial<Record<TraitName, number>> = {
  size: 4,
  diet: 4,
  sprintRating: 4,
  cruiseSpeed: 4,
};

/** The Species a World starts with when it is given none. */
export const DEFAULT_SPECIES = { name: "Flock", colour: "#7fd4ff" } as const;

/** A rich "bush" Patch's Food, in a Mass 1 Boid's Mouthfuls: a meal a big Boid stands at. */
const BUSH_RICHNESS_MOUTHFULS = 10;

/**
 * A poor Patch's Food, in a Mass 1 Boid's Mouthfuls: a crumb, a whole Mouthful only for a Boid of a
 * quarter of that Mass. Lowered from half a Mouthful in the size-balance retune: with the fixed part
 * of Eating Time paid on every scrap, smaller crumbs leave a medium Boid less on them for its time,
 * so mixed Food can hold a small Species beside a big one.
 */
const CRUMB_RICHNESS_MOUTHFULS = 0.25;

/**
 * Fertile Ground's Food, in a Mass 1 Boid's Mouthfuls: crumbs, as a poor Patch grows, so that the
 * Energy a Carcass faded away comes back scattered for searchers to find rather than as one bush.
 */
export const FERTILE_GROUND_RICHNESS_MOUTHFULS = CRUMB_RICHNESS_MOUTHFULS;

/** A Food Patch with its Food richness counted in a Mass 1 Boid's Mouthfuls. */
interface FoodPatchInMouthfuls extends Disc {
  readonly richnessMouthfuls: number;
}

/**
 * The size of every Landscape's World, in World units: Classic's Patches are placed for it. It
 * stays the same whichever Landscape lays a World out, as does wraparound, so that Landscapes differ
 * only in what is in the World.
 */
export const LANDSCAPE_WORLD_SIZE = { width: 1600, height: 900 } as const;

/**
 * The Diet above which a Boid or Species counts as a carnivore, and at or below which as a
 * herbivore: halfway along Diet, where Food and Carcasses feed it equally.
 */
export const CARNIVORE_DIET_THRESHOLD = 0.5;

/**
 * The herbivores a World starts with when its Food Patches regrow the Food Budget, shared evenly
 * between its herbivore Species. A Landscape with more or less Food starts more or fewer in
 * proportion, so its Food feeds them about as well as Classic's feeds its own.
 */
export const STARTING_HERBIVORES_AT_FOOD_BUDGET = 300;

/**
 * How many herbivores a World starts with for each carnivore, whose share goes evenly between its
 * carnivore Species: few enough carnivores that the herbivores outbreed them while they learn to
 * hunt, enough that they find prey before they starve.
 */
export const STARTING_HERBIVORES_PER_CARNIVORE = 7.5;

/** The name and colour of Classic's herbivore Species, the first in the palette a line-up draws. */
const SKIMMER = { name: "Skimmer", colour: "#ff8a7a" } as const;

/** The name and colour of Classic's carnivore Species, the second in the palette. */
const QUILL = { name: "Quill", colour: "#7fd4ff" } as const;

/** The plain herbivore every Landscape starts with: the default Seed, which leans towards no Niche. */
export const PLAIN_HERBIVORE_SEED: Genome = DEFAULT_SEED;

/**
 * The plain carnivore's Bite Rating: the one that Bites twice as hard as a plain Boid, on Bite's
 * line between Rating 10 and 20 in RATING_SCALES (the inverse `ratingOf` works out, written out here
 * because the Rating maths reads these tunables).
 */
const PLAIN_CARNIVORE_BITE_RATING =
  10 +
  (10 * (2 * PLAIN_PHYSIQUE.bite - RATING_SCALES.biteRating.atTen)) /
    (RATING_SCALES.biteRating.atTwenty - RATING_SCALES.biteRating.atTen);

/**
 * The plain carnivore's Sight Rating: lowered to give back the Power its extra Bite costs, so its
 * Power stays a plain Boid's. A Rating's price grows as its POWER_PRICE_EXPONENT power, and two
 * plain Ratings price at twice one, so the two Ratings' prices, as powers of Rating / 10, sum to 2.
 * It pays with Sight rather than Toughness: paid for with Toughness, it lost so much Health to the
 * Bites back of the herds it hunted that it died out in the opening minutes of most Random Seeds
 * (stage 2's retune). It sees somewhat less far than a plain Boid.
 */
const PLAIN_CARNIVORE_SIGHT_RATING =
  10 *
  (2 - (PLAIN_CARNIVORE_BITE_RATING / 10) ** POWER_PRICE_EXPONENT) ** (1 / POWER_PRICE_EXPONENT);

/**
 * The plain carnivore: the plain herbivore's build, with just enough to live on meat: it keeps all of
 * a meat Mouthful, ignores Food, eats Carcasses and kills, and chases the smaller and
 * about-its-size bands. It Bites twice as hard as the plain herbivore, paid for by less Sight, at
 * the same Power.
 */
export const PLAIN_CARNIVORE_SEED: Genome = {
  ...DEFAULT_SEED,
  diet: 1,
  // Cruises at three fifths of its sprint, slower than a plain herbivore, so a slow cruise is in
  // reach of selection: started at the herbivore's 0.9, no hunter cruised below 0.81 in ten minutes
  // (the stage 3 retune), and evolution can still speed it back up. This bends the stage 3 spec's
  // call that Plain Seeds start near the neutral value of each new Trait (a Cruise speed of 1).
  cruiseSpeed: 0.6,
  // Between the ends of Feeding style, a little nearer the kill end, so evolution can take a
  // carnivore Species either way, towards drinking or towards killing, and the curve's weak middle
  // pushes groups apart. Started near the kill end with the herbivore, no carnivore moved far
  // towards drinking in ten minutes (the stage 4 retune). It bends the spec's call that the Plain
  // Seeds start near the kill end, as the Cruise speed above bends stage 3's.
  feedingStyle: 0.6,
  smallFoodAttitude: 0,
  richFoodAttitude: 0,
  carcassAttitude: 1,
  // A light chase, under a third of its pull towards Carcasses: it closes on prey it meets without
  // diving into a herd, every Boid of which Bites back (ADR 0006). Chasing as hard as it heads for
  // Carcasses, it was wiped out in the opening minutes of most Archipelago seeds (stage 2's
  // retune). Evolution can strengthen it.
  smallerAttitude: 0.3,
  similarAttitude: 0.3,
  largerAttitude: 0,
  biteRating: PLAIN_CARNIVORE_BITE_RATING,
  sightRating: PLAIN_CARNIVORE_SIGHT_RATING,
};

/**
 * Classic, the fixed Landscape that tests and `npm run balance`'s baseline run on, with its Food
 * richness in a Mass 1 Boid's Mouthfuls; its Landscape turns that into Energy. Its Food Patches set
 * the Food Budget, and its Species' starting counts follow from that budget. Herbivores graze the
 * default Food Patches, and a few carnivores hunt them. Its Species start from the Plain Seeds,
 * as every Landscape's do (ADR 0009), and the Food regrowth rate raises or lowers the population.
 * Hunting is the carnivores' Attitudes responding to Cues, never
 * their Species.
 */
export const CLASSIC_IN_MOUTHFULS: {
  readonly species: readonly Omit<SpeciesDefinition, "boidCount">[];
  readonly foodPatches: readonly FoodPatchInMouthfuls[];
  readonly thickets: readonly Thicket[];
  readonly obstacles: readonly Obstacle[];
} = {
  species: [
    { ...SKIMMER, seed: PLAIN_HERBIVORE_SEED },
    { ...QUILL, seed: PLAIN_CARNIVORE_SEED },
  ],
  // Full of Food when the World opens, so there is something to graze, in World units of a
  // 1600 × 900 World. A mix of Food richness (ADR 0005): two large, rich bushes in the middle, which
  // hold most of the Food's Energy and suit big Boids that stand and eat, and eight small, poor
  // Patches of crumbs scattered round the edges, which reward fast searchers.
  foodPatches: [
    { x: 500, y: 450, radius: 190, richnessMouthfuls: BUSH_RICHNESS_MOUTHFULS },
    { x: 1100, y: 450, radius: 190, richnessMouthfuls: BUSH_RICHNESS_MOUTHFULS },
    { x: 150, y: 150, radius: 60, richnessMouthfuls: CRUMB_RICHNESS_MOUTHFULS },
    { x: 800, y: 120, radius: 60, richnessMouthfuls: CRUMB_RICHNESS_MOUTHFULS },
    { x: 1450, y: 150, radius: 60, richnessMouthfuls: CRUMB_RICHNESS_MOUTHFULS },
    { x: 150, y: 750, radius: 60, richnessMouthfuls: CRUMB_RICHNESS_MOUTHFULS },
    { x: 800, y: 780, radius: 60, richnessMouthfuls: CRUMB_RICHNESS_MOUTHFULS },
    { x: 1450, y: 750, radius: 60, richnessMouthfuls: CRUMB_RICHNESS_MOUTHFULS },
    { x: 150, y: 450, radius: 50, richnessMouthfuls: CRUMB_RICHNESS_MOUTHFULS },
    { x: 1450, y: 450, radius: 50, richnessMouthfuls: CRUMB_RICHNESS_MOUTHFULS },
  ],
  // A crescent of Thicket hugging the left bush's outer side, over its rim and the ground beyond:
  // small Boids can graze the rim in it, out of reach of a big hunter, which bogs down there, while
  // the right bush stays open ground, so the two bushes reward different sizes.
  thickets: [
    {
      x: 400,
      y: 623,
      radius: 50,
      moreDiscs: [
        { x: 338, y: 568, radius: 60 },
        { x: 304, y: 492, radius: 70 },
        { x: 304, y: 408, radius: 70 },
        { x: 338, y: 332, radius: 60 },
        { x: 400, y: 277, radius: 50 },
      ],
    },
  ],
  // Three Obstacles in the open ground between the Patches, each clear of every Patch's Food by
  // more than the biggest Boid, so all of it can still be reached: one between the bushes, one
  // beyond each bush, to break up the open ground without walling any of it off.
  obstacles: [
    { x: 800, y: 290, radius: 40 },
    { x: 300, y: 200, radius: 35 },
    { x: 1280, y: 690, radius: 45 },
  ],
};

/** The width the biggest Boid needs to pass between Obstacles, keeping its clearance either side. */
const BIGGEST_BOID_PASSAGE = 2 * (TRAIT_BOUNDS.size.max + OBSTACLE_CLEARANCE);

/**
 * Canyons' layout, in World units of a LANDSCAPE_WORLD_SIZE World. Ridges of overlapping Obstacle
 * discs run from the top Wall to the bottom one and divide the World into Valleys, linked only
 * through gaps in the Ridges: choke points where a carnivore can wait for the herbivores that must
 * pass between one Valley's Food and the next.
 */
export const CANYONS_LAYOUT = {
  /** How many Ridges cross the World, evenly spaced across it before they are shifted. */
  ridges: { min: 2, max: 3 } satisfies Range,
  /** How far a Ridge may be shifted either way from evenly spaced, as a share of the spacing. */
  ridgeShiftShare: 0.1,
  /** The radius of the Obstacle discs a Ridge is made of: half its thickness. */
  ridgeDiscRadius: { min: 30, max: 42 } satisfies Range,
  /**
   * How far apart a Ridge's discs sit along it, in their radii: close enough that each overlaps the
   * next well, so that the Ridge is solid, with only a shallow scallop between them.
   */
  ridgeDiscSpacingRadii: 1.25,
  /** How far a Ridge winds either way of a straight line, and the length of each winding. */
  ridgeWindingAmplitude: { min: 20, max: 60 } satisfies Range,
  ridgeWindingLength: { min: 500, max: 1000 } satisfies Range,
  /**
   * How many gaps each Ridge has, so that it never seals one Valley off from the next. With
   * Ridges that cross the World without meeting, every Valley is then reachable.
   */
  gapsPerRidge: { min: 1, max: 2 } satisfies Range,
  /**
   * How wide a gap is, between the discs either side of it: from a choke point that only a few of
   * the biggest Boids pass at once to a wider corridor.
   */
  gapWidth: { min: 1.5 * BIGGEST_BOID_PASSAGE, max: 3 * BIGGEST_BOID_PASSAGE } satisfies Range,
  /**
   * How near a gap's middle may come to the top or bottom Wall, as a share of the World's height:
   * far enough that the widest gap leaves its Ridge meeting the Wall.
   */
  gapWallDistanceShare: 0.2,
  /**
   * Each Valley grows one Food Patch, of this many discs strung down its middle this far apart,
   * around a height drawn from the middle share of the World given. Close enough for neighbouring
   * discs to overlap even where a Valley is narrow, so that the Patch stays in one piece.
   */
  foodDiscsPerValley: 5,
  foodDiscSpacingWorldUnits: 90,
  foodHeightShare: { min: 0.4, max: 0.6 } satisfies Range,
  /**
   * The gap a Food disc keeps from every Obstacle and Wall: the clearance Boids leave an Obstacle,
   * and room for the biggest Boid besides, so that Food at a Patch's edge can be reached.
   */
  foodClearance: OBSTACLE_CLEARANCE + TRAIT_BOUNDS.size.max,
  /**
   * The Mouthfuls of every Valley's Food: medium Food, the painting default, so that a medium
   * Species can take all of it. Crumbs lean to small Boids and bushes to big ones; Canyons leans to
   * neither.
   */
  foodMouthfuls: DEFAULT_FOOD_RICHNESS_MOUTHFULS,
} as const;

/**
 * Archipelago, the Landscape of many small, poor Food Patches of a few discs each, scattered widely
 * over the World with open gaps between them, so Food is found by searching from Patch to Patch
 * rather than by standing at a bush. Its Patches share the Food Budget between them, so how many there are and how
 * big each is varies with the Random Seed but their Food together doesn't. Sizes are in World units.
 */
export const ARCHIPELAGO_LAYOUT = {
  /** Crumbs, as Classic's poor Patches grow: a Mouthful for a small Boid. */
  richnessMouthfuls: CRUMB_RICHNESS_MOUTHFULS,
  /** How many Food Patches share the Food Budget: many, each a small part of it. */
  foodPatchCount: { min: 16, max: 22 } satisfies Range,
  /**
   * How much bigger or smaller a Patch is than an even share of the budget: enough to tell islands
   * apart, never so much that one becomes a bush.
   */
  patchShareOfEvenShare: { min: 0.6, max: 1.4 } satisfies Range,
  /** How many overlapping discs make each Patch's shape: few, so the renderer traces it cheaply. */
  discsPerPatch: { min: 2, max: 5 } satisfies Range,
  /** Each further disc's radius, as a share of the disc it grows from. */
  discRadiusOfParent: { min: 0.6, max: 1 } satisfies Range,
  /** How far each further disc's centre sits from the disc it grows from, as a share of its radius. */
  discOffsetOfParentRadius: { min: 0.5, max: 1 } satisfies Range,
  /**
   * The open water between two Patches: half a default Boid's Sight range across, so a Boid at the
   * edge of one island sees little of the next.
   */
  gapBetweenPatches: PLAIN_PHYSIQUE.sightRange / 2,
  /**
   * How far every Patch stays from the World's edges: a Boid's lookahead for Walls, so the Wall
   * doesn't steer Boids off the Food it grows.
   */
  edgeClearance: AVOIDANCE_LOOKAHEAD,
  /** How many places a Patch tries before its share of the budget passes to the next Patch. */
  placementTries: 200,
} as const;

/**
 * Oasis' layout, in World units of a LANDSCAPE_WORLD_SIZE World: one big, rich bush near the middle
 * of the World, holding most of the Food Budget, so the herbivores crowd into one hub, ringed by
 * Thicket broken by a few gaps, where a hunter can wait for the herbivores coming and going, and
 * a few sparse crumbs out by the Walls for the searchers.
 */
export const OASIS_LAYOUT = {
  /** The bush's Food: as rich as Classic's bushes, a meal a big Boid stands at. */
  bushRichnessMouthfuls: BUSH_RICHNESS_MOUTHFULS,
  /** The crumbs' Food: as poor as Classic's crumbs, a Mouthful for a small Boid. */
  crumbRichnessMouthfuls: CRUMB_RICHNESS_MOUTHFULS,
  /**
   * The share of the Food Budget the crumbs regrow between them: less than Classic's crumbs do,
   * so they are sparse and the bush is the hub. The bush regrows the rest.
   */
  crumbsShareOfBudget: { min: 0.1, max: 0.2 } satisfies Range,
  /** How many crumbs share it. */
  crumbs: { min: 4, max: 7 } satisfies Range,
  /** How much bigger or smaller a crumb is than an even share of the crumbs' Food. */
  crumbShareOfEvenShare: { min: 0.6, max: 1.4 } satisfies Range,
  /**
   * How far every crumb stays from the World's edges: a Boid's lookahead for Walls, so the Wall
   * doesn't steer Boids off the Food it grows. Each crumb is pressed out against it.
   */
  crumbEdgeClearance: AVOIDANCE_LOOKAHEAD,
  /**
   * The open ground a crumb keeps from the ring, and from other crumbs: a default Boid's Sight
   * range, so it is found by searching, not seen from the ring.
   */
  crumbGap: PLAIN_PHYSIQUE.sightRange,
  /** The open ground a crumb keeps from the bush: out of sight of Boids grazing it. */
  crumbGapFromBush: 2 * PLAIN_PHYSIQUE.sightRange,
  /** How many places a crumb tries before its share passes to the next crumb. */
  crumbPlacementTries: 200,
  /**
   * How many overlapping discs the bush is strung from, along a line through its middle: from a
   * rounded bush to a long one, which fits the World's width better than its height.
   */
  bushDiscs: { min: 2, max: 4 } satisfies Range,
  /** How far apart neighbouring discs sit along the bush, in the radius of the biggest. */
  bushDiscSpacingRadii: { min: 0.6, max: 0.9 } satisfies Range,
  /** Each disc's radius, as a share of the biggest's. */
  bushDiscRadiusShare: { min: 0.75, max: 1 } satisfies Range,
  /** How far the bush's line may tilt either way from straight across the World. */
  bushMostTiltRadians: 0.25,
  /** How far the bush's middle may sit from the World's middle, as a share of each side. */
  bushMostShiftShare: 0.04,
  /**
   * The open ground between the bush's edge and the ring of Thicket, from none to half a default
   * Boid's Sight range: narrow, so a Boid at the bush sees the ring's edge.
   */
  ringGapFromBush: { min: 0, max: PLAIN_PHYSIQUE.sightRange / 2 } satisfies Range,
  /**
   * How thick the ring is: at least a default Boid's Sight range, so that one in its middle, its
   * Sight cut, sees open ground on neither side; at most twice that.
   */
  ringThickness: {
    min: PLAIN_PHYSIQUE.sightRange,
    max: 2 * PLAIN_PHYSIQUE.sightRange,
  } satisfies Range,
  /** Each of the ring's discs' radius, as a share of half its thickness, so its edges are ragged. */
  ringDiscRadiusShare: { min: 0.85, max: 1.15 } satisfies Range,
  /**
   * How far apart the ring's discs sit along it, in half its thickness: close enough that each
   * overlaps the next well, so that the ring is solid between its gaps.
   */
  ringDiscSpacing: 1,
  /** How many gaps break the ring, so the herbivores can come and go at full speed. */
  ringGaps: { min: 1, max: 3 } satisfies Range,
  /**
   * How wide a gap is, between the discs either side of it: as Canyons' gaps are, from a choke
   * point that only a few of the biggest Boids pass at once to a wider way through.
   */
  ringGapWidth: { min: 1.5 * BIGGEST_BOID_PASSAGE, max: 3 * BIGGEST_BOID_PASSAGE } satisfies Range,
} as const;

/**
 * Riverlands' layout, in World units of a LANDSCAPE_WORLD_SIZE World: a River of Food Patches winding
 * across the World from the left Wall to the right, lined with Thicket Banks, which herds can follow
 * from stretch to stretch and hunters can work from the Banks.
 */
export const RIVERLANDS_LAYOUT = {
  /** The height the river winds about, as a share of the World's height: near its middle. */
  middleHeightShare: { min: 0.42, max: 0.58 } satisfies Range,
  /**
   * The windings laid over each other to make the river's course: a wide meander, and a shorter,
   * gentler wiggle on it, each with an amplitude either way and a length across the World. The
   * Food Budget fixes the river's area, so the more it meanders the longer and narrower it is: this
   * much makes it a strip rather than a few lakes, though its tightest bends are then narrower than
   * it is wide, and a Bank leaves out its discs there that would reach over the river's middle.
   */
  windings: [
    { amplitude: { min: 110, max: 160 }, length: { min: 650, max: 950 } },
    { amplitude: { min: 0, max: 20 }, length: { min: 400, max: 700 } },
  ] satisfies readonly { amplitude: Range; length: Range }[],
  /** How far the river swells and narrows either way of its usual width, as a share of it. */
  widthSwingShare: { min: 0.15, max: 0.35 } satisfies Range,
  /** The length along the river of one swell and narrowing. */
  widthWindingLength: { min: 400, max: 900 } satisfies Range,
  /**
   * How far from the left and right Walls the river's middle line starts and ends: a Boid's
   * lookahead for Walls and more, so the river reaches across the World without running into them.
   */
  endInset: 2 * AVOIDANCE_LOOKAHEAD,
  /**
   * How far apart the river's Food discs sit along it: well under its width, so that each overlaps
   * the next into a smooth strip.
   */
  foodDiscSpacing: 50,
  /**
   * How far every Food disc stays from the World's edges: a Boid's lookahead for Walls, so the
   * Wall doesn't steer Boids off the Food it grows.
   */
  edgeClearance: AVOIDANCE_LOOKAHEAD,
  /**
   * How many stretches the river is cut into, each its own Food Patch, and how much longer or
   * shorter each is than an even share of the river.
   */
  stretches: { min: 2, max: 3 } satisfies Range,
  stretchShareOfEvenShare: { min: 0.8, max: 1.25 } satisfies Range,
  /**
   * How long the stretch that grows crumbs is beside an even share of the river: shorter than the
   * rest, so that over Random Seeds about as much of the Food's Energy is in crumbs as in Classic.
   */
  poorStretchShareOfEvenShare: { min: 0.35, max: 0.55 } satisfies Range,
  /**
   * The open ground between one stretch and the next: room for the biggest Boid to stand between
   * them, so that the stretches read as a chain of separate Patches.
   */
  gapBetweenStretches: 2 * TRAIT_BOUNDS.size.max,
  /**
   * One stretch, drawn from the Random Seed, grows crumbs and the rest grow bushes: like Classic,
   * most of the Food's Energy is in rich bushes for big Boids that stand and eat, and some is in
   * crumbs for fast searchers.
   */
  richFoodMouthfuls: BUSH_RICHNESS_MOUTHFULS,
  poorFoodMouthfuls: CRUMB_RICHNESS_MOUTHFULS,
  /**
   * How many Thicket banks line each side of the river, each somewhere along its own equal length
   * of river and lining this share of it: open ground between them lets Boids that keep out of
   * Thicket reach the water, while banks give small Boids somewhere to slip into beside it.
   */
  banksPerSide: { min: 2, max: 3 } satisfies Range,
  bankLengthShare: { min: 0.4, max: 0.8 } satisfies Range,
  /**
   * The radius of a bank's Thicket discs, half its width: a few times the biggest Boid, so that a
   * big hunter bogs down crossing it.
   */
  bankDiscRadius: {
    min: 2 * TRAIT_BOUNDS.size.max,
    max: 3 * TRAIT_BOUNDS.size.max,
  } satisfies Range,
  /**
   * How far a bank reaches over the river's edge, as a share of its width: Food grows in Thicket
   * there, which small Boids can graze out of a big hunter's reach.
   */
  bankReachShare: 0.3,
} as const;

/**
 * How far a Newcomer's Seed varies each Trait from the Plain Seed of its kind, as a share of the
 * Trait's range: as far as a Spawned Boid's starting jitter at the default Mutation rate. Wide
 * enough that two Newcomers of one kind differ in every Trait and selection has a gradient along
 * each from the start, yet near enough that none starts with an edge over the Boids it joins.
 */
export const NEWCOMER_JITTER = STARTING_JITTER_IN_MUTATIONS * DEFAULT_ENVIRONMENT.mutationRate;

/**
 * The names and colours a line-up's Species take, each drawn at most once in a World. Names of
 * made-up creatures, one word each, so none reads like a founded Species' name ("Swift Skimmer").
 */
export const SPECIES_PALETTE: readonly { readonly name: string; readonly colour: string }[] = [
  SKIMMER,
  QUILL,
  { name: "Pipit", colour: "#ffb347" },
  { name: "Marrow", colour: "#4fd1c5" },
  { name: "Thrum", colour: "#b48cff" },
  { name: "Tansy", colour: "#b8e986" },
  { name: "Dapple", colour: "#ff7eb6" },
  { name: "Wick", colour: "#e0c097" },
];
