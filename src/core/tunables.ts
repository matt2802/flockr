import type { Environment } from "./environment";
import type { FoodPatch } from "./food";
import type { Genome, TraitName } from "./genome";
import type { InitialConditions } from "./world";

/**
 * The Seed a Species starts from when it is given none, and the Traits a partial Seed leaves out.
 * Speed and Sight range are in World units (per tick for speed); cone width is in radians.
 */
export const DEFAULT_SEED: Genome = {
  speed: 1.5,
  size: 4,
  sightRange: 50,
  sightConeWidthRadians: (Math.PI * 4) / 3,
  // A herbivore chases nothing, so its Bite serves only to Bite back at what attacks it.
  bite: 1,
  // Some Toughness from the start, so that its first units already count against Bites (ADR 0006).
  // It adds a quarter to the Mass of a Boid of this size, which would otherwise be 1.
  toughness: 1,
  separationWeight: 3,
  alignmentWeight: 0.8,
  cohesionWeight: 1,
  diet: 0,
  sizeAttitude: 0,
  approachAttitude: 0,
  dietAttitude: 0,
  groupAttitude: 0,
  // A default Boid is a herbivore, so it heads for Food it sees and leaves Carcasses alone.
  foodAttitude: 1,
  carcassAttitude: 0,
  // Boids start wary of the Player, as the Scare mode suggests; evolution may teach them otherwise.
  playerAttitude: -2,
};

/** The range of every Attitude, from chasing hard to fleeing hard. */
const ATTITUDE_BOUNDS = { min: -5, max: 5 };

/** The lowest and highest value each Trait can take, whatever a Seed asks for. */
export const TRAIT_BOUNDS: { readonly [Name in TraitName]: { min: number; max: number } } = {
  speed: { min: 0.2, max: 4 },
  size: { min: 1, max: 15 },
  sightRange: { min: 10, max: 150 },
  sightConeWidthRadians: { min: Math.PI / 6, max: Math.PI * 2 },
  bite: { min: 0, max: 10 },
  toughness: { min: 0, max: 10 },
  separationWeight: { min: 0, max: 10 },
  alignmentWeight: { min: 0, max: 10 },
  cohesionWeight: { min: 0, max: 10 },
  diet: { min: 0, max: 1 },
  sizeAttitude: ATTITUDE_BOUNDS,
  approachAttitude: ATTITUDE_BOUNDS,
  dietAttitude: ATTITUDE_BOUNDS,
  groupAttitude: ATTITUDE_BOUNDS,
  foodAttitude: ATTITUDE_BOUNDS,
  carcassAttitude: ATTITUDE_BOUNDS,
  playerAttitude: ATTITUDE_BOUNDS,
};

/**
 * The largest area, in square World units, a Boid's Sight can cover (range² × cone width / 2).
 * It makes range and cone width trade off: a Boid can see far or see wide, not both. Set at half
 * as much again as the default Seed's Sight, so a Species has some room to grow before trading.
 */
export const MAX_SIGHT_AREA =
  1.5 * ((DEFAULT_SEED.sightRange ** 2 * DEFAULT_SEED.sightConeWidthRadians) / 2);

/** The Environment a World starts with when it is given none, and the parts a partial one leaves out. */
export const DEFAULT_ENVIRONMENT: Environment = {
  movementCost: 1,
  foodRegrowthRate: 1,
  // Lively enough that Traits visibly evolve and Species split within ten minutes, with the
  // default World's herbivores and carnivores both still alive at the end (npm run balance).
  mutationRate: 0.05,
  // 90 seconds at normal speed.
  carcassFadeTicks: 5400,
  // About one to three Speciations in ten minutes of the default World. Steep: at 0.13 it splits
  // a few times as often, at 0.15 hardly ever, and a richer World splits more often.
  speciationThreshold: 0.145,
};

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
 * richness: 10 Energy per 20 × 20 units, or about one default Food per 29 × 29. It also sets how
 * fast a Patch regrows, so Food regrowth stays a clean dial for population size however rich or poor
 * the Patches are. Every Patch holds at least one Food.
 */
export const FOOD_ENERGY_PER_SQUARE_UNIT = 10 / 400;

/**
 * Ticks an emptied Food Patch takes to regrow to its cap at the default regrowth rate (7.5 s at
 * normal speed). Bigger Patches regrow more Energy per tick, in proportion to their area. Grazed
 * Patches regrow at this pace however much is left in them, so it sets how many herbivores the
 * default Food Patches feed: about 400 at the default regrowth rate.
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

/** How far, in World units, a Food reaches from its centre: a Boid whose body touches that eats it. */
export const FOOD_RADIUS = 1.5;

/**
 * The radius, in World units, of each Food Patch the user paints with one dab of the Food brush.
 * With FOOD_ENERGY_PER_SQUARE_UNIT it sets how much Energy each dab adds: about 70, or 3 or 4 Food
 * of the default richness.
 */
export const FOOD_PATCH_BRUSH_RADIUS = 30;

/**
 * The meat of a dead Boid: the Energy it is worth per unit of its Mass, on top of what was in its
 * Gut and whatever Energy it had left (ADR 0006). A Boid of Mass 1 is worth at
 * least 40, as it was when a Carcass's worth was set by size.
 */
export const CARCASS_ENERGY_PER_MASS = 40;

/**
 * The Energy at which a Boid splits off a Child (Reproduction), sharing its Energy with it, per unit
 * of its Mass (ADR 0003), so small Boids breed fast on little Energy and big ones slowly. A Spawned
 * Boid starts with half of what it needs, as a Child does: 30 for a Boid of Mass 1.
 * Low enough that a well-fed Mass 1 Boid goes from a Spawned Boid's Energy to Reproduction in about
 * 330 ticks of Digestion, so a default World's Boid reproduces about every 2,000 ticks, and well over
 * a dozen times in ten minutes.
 */
export const REPRODUCTION_ENERGY_PER_MASS = 60;

/**
 * A Boid's Energy Capacity as a multiple of the Energy its Reproduction needs: above 1, so that a
 * Boid can always reach it (ADR 0003). Digestion pauses at the capacity, so what a Boid eats waits
 * in its Gut (ADR 0005). But a Boid reproduces, halving its Energy, the tick it reaches the
 * Reproduction threshold, so in play the capacity binds only on a Boid placed above it. A Gut backs
 * up instead because eating outpaces Digestion (INTAKE_PER_DIGESTION).
 */
export const ENERGY_CAPACITY_PER_REPRODUCTION_ENERGY = 1.5;

/**
 * Energy a Boid spends each tick to keep its Mass alive, per unit of Mass raised to
 * LIVING_MASS_EXPONENT (ADR 0003). There is no flat living cost on top: a small Boid is cheap to keep
 * alive, so it digests about twice its Upkeep, and the trade-off for being small is being eaten,
 * not starving (#33). A Boid of Mass 1 pays what it paid before, when a flat base
 * was part of this.
 */
export const LIVING_ENERGY_PER_MASS = 0.018;

/**
 * The power of Mass that living costs grow with. Below 1, like real metabolic scaling, so small
 * Boids are cheap to keep alive and a big Boid's Energy Capacity outlasts its upkeep in a famine.
 */
export const LIVING_MASS_EXPONENT = 0.75;

/**
 * Energy Sight and Bite cost per tick, per unit of the Trait, on top of living, so that seeing and
 * Biting are choices with a price. Size and Toughness have no entry: they are paid for through
 * Mass (LIVING_ENERGY_PER_MASS and MOVEMENT_ENERGY_PER_MASS_SPEED_SQUARED). Nor has speed: it is
 * charged only through moving, so a movement cost of 0 makes speed free.
 */
export const TRAIT_ENERGY_PER_TICK: { readonly [Name in TraitName]?: number } = {
  sightRange: 0.0001,
  sightConeWidthRadians: 0.001,
  // Dear enough that a herbivore keeps only a little Bite to Bite back with. Dearer, and the default
  // World's carnivores gave up their Bite to live as Scavengers on the herbivores that starve.
  bite: 0.005,
};

/**
 * Energy a Boid spends moving per tick, per unit of Mass × speed², at the default movement cost of
 * 1 (ADR 0003). Speed has no other Energy cost, so top speed is dear and big and fast very dear. A
 * Mass 1 Boid at the default Seed's speed pays about 0.0135 a tick, under a third of its Upkeep. At
 * 0.0025 moving was so cheap that herbivores shrank and then sped up; dearer, and speed falls
 * towards its minimum.
 */
export const MOVEMENT_ENERGY_PER_MASS_SPEED_SQUARED = 0.006;

/**
 * What a Mass 1 Boid with the default Seed's other Traits (its size, with no Toughness) spends each
 * tick living and moving at the default movement cost: its Upkeep, about 0.046. A default Seed's
 * own Boid, with its Toughness, is a little heavier. The foraging design quantities below are
 * measured against it, so Digestion, Mouthfuls, the Gut and Food richness stay in step however
 * living and moving costs are tuned (ADR 0005).
 */
export const MASS_1_UPKEEP_ENERGY_PER_TICK =
  LIVING_ENERGY_PER_MASS +
  (Object.keys(TRAIT_ENERGY_PER_TICK) as TraitName[]).reduce(
    (total, name) => total + DEFAULT_SEED[name] * (TRAIT_ENERGY_PER_TICK[name] ?? 0),
    0,
  ) +
  MOVEMENT_ENERGY_PER_MASS_SPEED_SQUARED * DEFAULT_SEED.speed ** 2;

/**
 * A Mass 1 Boid's Digestion as a multiple of its Upkeep (ADR 0005). It caps how fast any
 * Boid can gain Energy at all: at 3, a well-fed Mass 1 Boid nets twice its Upkeep, so it takes
 * about 330 ticks of Digestion to go from a Spawned Boid's Energy to Reproduction.
 */
export const DIGESTION_PER_UPKEEP = 3;

/**
 * What a Boid takes in per tick while eating (a whole Mouthful over its Eating Time) as a multiple
 * of its Digestion, for a Mass 1 Boid (ADR 0005). Well above 1, so a meal fills the Gut and
 * a sated Boid has to stop and digest. It falls as Mass^−0.25 with the Mass exponents below, so even
 * the heaviest Boid the Traits allow takes in about 4 times its Digestion, and the lightest 16.
 */
export const INTAKE_PER_DIGESTION = 8;

/**
 * The ticks of Digestion a Mass 1 Boid's full Gut holds (ADR 0005): a real reserve, over
 * 6 seconds at normal speed, that it fills in about a seventh of the time while eating. A bigger
 * Boid's Gut lasts longer, as Mass^0.25.
 */
export const GUT_CAPACITY_DIGESTION_TICKS = 400;

/**
 * The ticks a whole Mouthful holds a Boid still, per unit of Mass raised to
 * EATING_TIME_MASS_EXPONENT (ADR 0005): 10 for a Mass 1 Boid, so it eats a default Food, two
 * Mouthfuls, in 20 ticks. A part Mouthful, cut short by its Gut or by what is left, holds it for
 * that part of the time.
 */
export const EATING_TIME_TICKS_PER_MASS = 10;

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
 * The Energy Digestion moves from a Boid's Gut into its Energy each tick, per unit of Mass raised to
 * DIGESTION_MASS_EXPONENT (ADR 0005). Derived: DIGESTION_PER_UPKEEP times a Mass 1 Boid's Upkeep.
 */
export const DIGESTION_ENERGY_PER_MASS = DIGESTION_PER_UPKEEP * MASS_1_UPKEEP_ENERGY_PER_TICK;

/**
 * The Energy of Food or Carcass a Boid takes in one Mouthful, per unit of Mass (ADR 0005). Derived:
 * what a Mass 1 Boid takes in over one Eating Time at INTAKE_PER_DIGESTION times its Digestion,
 * about 11. Capped by what is left, and taken only when the Gut has room for it whole.
 */
export const MOUTHFUL_ENERGY_PER_MASS =
  INTAKE_PER_DIGESTION * DIGESTION_ENERGY_PER_MASS * EATING_TIME_TICKS_PER_MASS;

/**
 * The Energy a Boid's Gut holds per unit of Mass (ADR 0005). Derived: GUT_CAPACITY_DIGESTION_TICKS
 * of a Mass 1 Boid's Digestion, about 55, or five of its Mouthfuls.
 */
export const GUT_CAPACITY_PER_MASS = GUT_CAPACITY_DIGESTION_TICKS * DIGESTION_ENERGY_PER_MASS;

/**
 * The Food richness of a Patch painted without one, in a Mass 1 Boid's Mouthfuls: a default
 * Boid eats a default Food in two. Counting richness in Mouthfuls keeps "rich" and "poor" relative to
 * how Boids eat. A Boid's Diet scales what it eats by (1 − diet)^DIET_CURVE_EXPONENT, so a pure
 * carnivore gains none.
 */
const DEFAULT_FOOD_RICHNESS_MOUTHFULS = 2;

/**
 * The poorest and richest a Food Patch can be, in a Mass 1 Boid's Mouthfuls. At the poor end
 * a Food is a crumb even a small Boid takes in one Mouthful; at the rich end a "bush" of 20
 * Mouthfuls fills a Mass 1 Boid's Gut four times over.
 */
const FOOD_RICHNESS_BOUNDS_MOUTHFULS = { min: 0.1, max: 20 } as const;

/** The Energy each Food of a Patch painted without a Food richness holds: about 22. */
export const DEFAULT_FOOD_RICHNESS = DEFAULT_FOOD_RICHNESS_MOUTHFULS * MOUTHFUL_ENERGY_PER_MASS;

/** The poorest and richest a Food Patch can be, in Energy per Food: about 1.1 to 219. */
export const FOOD_RICHNESS_BOUNDS = {
  min: FOOD_RICHNESS_BOUNDS_MOUTHFULS.min * MOUTHFUL_ENERGY_PER_MASS,
  max: FOOD_RICHNESS_BOUNDS_MOUTHFULS.max * MOUTHFUL_ENERGY_PER_MASS,
} as const;

/** A rich "bush" Patch's Food, in a Mass 1 Boid's Mouthfuls: a meal a big Boid stands at. */
const BUSH_RICHNESS = 10 * MOUTHFUL_ENERGY_PER_MASS;

/** A poor Patch's Food, in a Mass 1 Boid's Mouthfuls: a crumb, a Mouthful for a small Boid. */
const CRUMB_RICHNESS = 0.5 * MOUTHFUL_ENERGY_PER_MASS;

/**
 * The Food Patches the default World opens with, full of Food so there is something to graze, in
 * World units of a 1600 × 900 World. A mix of Food richness (ADR 0005): two large, rich bushes in the
 * middle, which hold nearly three quarters of the Food's Energy and suit big Boids that stand and
 * eat, and eight small, poor Patches of crumbs scattered round the edges, which reward fast
 * searchers.
 */
const DEFAULT_FOOD_PATCHES: readonly FoodPatch[] = [
  { x: 500, y: 450, radius: 190, richness: BUSH_RICHNESS },
  { x: 1100, y: 450, radius: 190, richness: BUSH_RICHNESS },
  { x: 150, y: 150, radius: 60, richness: CRUMB_RICHNESS },
  { x: 800, y: 120, radius: 60, richness: CRUMB_RICHNESS },
  { x: 1450, y: 150, radius: 60, richness: CRUMB_RICHNESS },
  { x: 150, y: 750, radius: 60, richness: CRUMB_RICHNESS },
  { x: 800, y: 780, radius: 60, richness: CRUMB_RICHNESS },
  { x: 1450, y: 750, radius: 60, richness: CRUMB_RICHNESS },
  { x: 150, y: 450, radius: 50, richness: CRUMB_RICHNESS },
  { x: 1450, y: 450, radius: 50, richness: CRUMB_RICHNESS },
];

/**
 * The World that opens with the page, everything but its Random Seed: herbivores grazing the
 * default Food Patches, and a few carnivores that hunt them. Tuned with `npm run balance` at the
 * default Mutation rate so that both last at least ten minutes at normal speed, and the Food
 * regrowth rate raises or lowers the population. Each Seed starts near where its Traits settle, so
 * the opening minutes aren't a rush away from it. Hunting is the carnivores' Attitudes responding to
 * Cues, never their Species.
 */
export const DEFAULT_WORLD: Omit<InitialConditions, "randomSeed"> = {
  width: 1600,
  height: 900,
  species: [
    {
      name: "Coral",
      colour: "#ff8a7a",
      boidCount: 300,
      seed: {
        // Some Toughness from the start, so that its first units count against Bites (ADR 0006),
        // and a little Bite to Bite back with: about where both settle under the carnivores.
        toughness: 1,
        bite: 0.4,
        // Sight all the way round, as prey animals have, so a hunter can't creep up from behind.
        // The Sight area cap allows it at the default range.
        sightConeWidthRadians: 2 * Math.PI,
        // Flees anything that looks carnivorous.
        dietAttitude: -4,
      },
    },
    {
      name: "Blue",
      colour: "#7fd4ff",
      boidCount: 40,
      seed: {
        diet: 1,
        // Bigger than a herbivore, so its size Attitude makes it chase them.
        size: 5,
        toughness: 0.5,
        // Only a little faster than a herbivore: much faster and it eats them all, slower and it
        // starves. The most sensitive number in the default World.
        speed: 1.8,
        bite: 2,
        // Sees far in a narrow cone, as hunters do, within the same Sight area cap.
        sightRange: 100,
        sightConeWidthRadians: Math.PI / 2,
        // Chases what is smaller than itself, and what is running away from it.
        sizeAttitude: -4,
        approachAttitude: -1,
        // Gets no Energy from Food, so it ignores it, and scavenges the Carcasses of its prey.
        foodAttitude: 0,
        carcassAttitude: 1,
      },
    },
  ],
  foodPatches: DEFAULT_FOOD_PATCHES,
};

/**
 * The Health a Boid has when whole, per unit of Mass (ADR 0006): 35 for a Mass 1 Boid, so the
 * default World's carnivores, Biting 2 a tick, need about 33 ticks of contact to kill a herbivore
 * of its Seed: Mass 1.25 gives it 43.75 Health, and Toughness 1 cuts each Bite to 1.33. At 45 the
 * carnivores starved in the opening minutes in some Random Seeds; at 30 hunting pushed herbivores
 * small and fast.
 */
export const HEALTH_PER_MASS = 35;

/**
 * The Toughness that halves the Health every Bite on a Boid takes (ADR 0006): a Bite of strength
 * Bite takes Bite × this / (this + Toughness). Near the starting Bites (1 for a default Seed, 2 for
 * the default World's carnivores), so that the first unit of Toughness already takes a third off
 * every Bite. Tuned together with the Seeds' starting Toughness.
 */
export const TOUGHNESS_HALVING_BITES = 2;

/**
 * The Health a wounded Boid heals each tick, per unit of Mass raised to HEALING_MASS_EXPONENT
 * (ADR 0006): a Mass 1 Boid heals from nothing to whole in 700 ticks (about 12 s at normal
 * speed), so one that gets away from a hunter is still weak if caught again soon.
 */
export const HEALTH_HEALED_PER_MASS = 0.05;

/**
 * The power of Mass that healing grows with. Below 1, like living costs and Digestion, so a big Boid
 * heals more per tick but takes longer to heal from nothing to whole.
 */
export const HEALING_MASS_EXPONENT = 0.75;

/**
 * The Energy a Boid spends on each unit of Health it heals (ADR 0006), so wounds cost food: a
 * Mass 1 Boid pays 35 Energy to heal from nothing to whole, over half of the 60 its Reproduction
 * needs.
 */
export const HEALING_ENERGY_PER_HEALTH = 1;

/** Largest random change to a Boid's heading in one tick, so it drifts instead of flying straight. */
export const BOID_WANDER_RADIANS_PER_TICK = 0.05;

/**
 * Mass per square unit of size: a Boid's body is a disc of radius size, so its Mass grows with the
 * disc's area. Set so that a Boid of the default Seed's size with no Toughness has a Mass of 1
 * (ADR 0003).
 */
export const MASS_PER_SQUARE_SIZE = 1 / DEFAULT_SEED.size ** 2;

/**
 * Mass each unit of Toughness adds, whatever the Boid's size: 4 Toughness doubles the Mass of a
 * Boid of the default Seed's size. Added rather than multiplied, so a tiny Boid can't make itself
 * safe from every lone Bite for almost nothing.
 */
export const MASS_PER_TOUGHNESS = 0.25;

/**
 * The most a Boid can turn in one tick as its speed × Mass falls towards nothing. Heavier and
 * faster Boids turn less (SPEED_MASS_HALVING_TURN), so their Turning Circle is wider.
 */
export const LIGHTEST_TURN_RADIANS_PER_TICK = 0.2;

/**
 * The speed × Mass at which a Boid can turn only half of LIGHTEST_TURN_RADIANS_PER_TICK in a tick.
 * Set at the default Seed's speed, so a Mass 1 Boid at that speed turns at most 0.1 radians a tick,
 * as every Boid did before Mass; a Boid with twice its speed × Mass turns a third less, and with five
 * times only a third as much.
 */
export const SPEED_MASS_HALVING_TURN = DEFAULT_SEED.speed;

/** Flockmates in Sight closer than this, in World units, push a Boid away (separation). */
export const SEPARATION_RANGE = 20;

/**
 * A Boid's group, for the group size Cue, is itself and the Boids of its Species within this many
 * World units, in any direction. A little wider than the separation range, so a flock holding its
 * spacing still reads as one group.
 */
export const GROUP_RANGE = 25;

/**
 * How many others a Boid's group must hold for the group size Cue to read 0.5. The Cue saturates
 * towards 1, so a flock of hundreds doesn't swamp every other Cue.
 */
export const GROUP_CUE_HALF_SIZE = 5;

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

/** The Species a World starts with when it is given none. */
export const DEFAULT_SPECIES = { name: "Flock", colour: "#7fd4ff" } as const;
