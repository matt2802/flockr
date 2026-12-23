import type { Environment } from "./environment";
import type { Genome, TraitName } from "./genome";
import type { Disc } from "./geometry";
import type { Range } from "./random";
import type { LineUpRecipe } from "./lineUps";
import type { Template } from "./templates";
import type { Thicket } from "./thicket";
import type { Obstacle, SpeciesDefinition } from "./world";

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
  // It makes a default Seed's Boid a little heavier than Mass 1, the Boid the foraging rates are
  // scaled from.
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
  // Boids start indifferent to Thicket, so evolution discovers whether to seek it out.
  thicketAttitude: 0,
};

/** The bounds of every Attitude, from chasing hard to fleeing hard. */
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
  thicketAttitude: ATTITUDE_BOUNDS,
};

/**
 * The largest area, in square World units, a Boid's Sight can span (range² × cone width / 2).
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

/**
 * How far each Trait of a Spawned Boid may start from its Species' Seed, in Mutations at the
 * Environment's rate: its jitter, the most a Trait may move either way as a share of the Trait's
 * range, is this many times the Mutation rate. That jitter is what gives a Species its starting
 * Spread. A couple of Mutations gives selection variation to work on from the first tick, yet stays
 * far short of the Speciation threshold, so no Boid starts out Divergent enough to found a Species.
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
 * The Energy at which a Boid splits off a Child (Reproduction), sharing its Energy with it, per unit
 * of its Mass (ADR 0003), so small Boids breed fast on little Energy and big ones slowly. A Spawned
 * Boid starts with half of what it needs, as a Child does. With DIGESTION_PER_UPKEEP it sets how fast
 * Boids breed: a well-fed Mass 1 Boid makes up that half from what it nets each tick of Digestion,
 * DIGESTION_PER_UPKEEP − 1 times its Upkeep. Low enough that a default World's Boid reproduces many
 * times in ten minutes.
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
 * alive, so it digests well over its Upkeep, and the trade-off for being small is being eaten, not
 * starving (#33). A Boid of Mass 1 pays what it paid before, when a flat base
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
 * left, holds it for that part of the time.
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
export const SPEED_MASS_HALVING_TURN = DEFAULT_SEED.speed;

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
  2 * (MASS_PER_SQUARE_SIZE * DEFAULT_SEED.size ** 2 + MASS_PER_TOUGHNESS * DEFAULT_SEED.toughness);

/**
 * The fraction of its Sight range a Boid keeps while it is in Thicket: half, so that hiding in it
 * costs a small Boid sight of what is coming, and a hunter lurking there is half-blind too. Only
 * the range is cut, not the cone, and only the Sight of the Boids inside: others see them as ever.
 */
export const THICKET_SIGHT_RANGE_FRACTION = 0.5;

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
 * towards 1, so a flock of hundreds doesn't drown out every other Cue.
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

/** A rich "bush" Patch's Food, in a Mass 1 Boid's Mouthfuls: a meal a big Boid stands at. */
const BUSH_RICHNESS_MOUTHFULS = 10;

/** A poor Patch's Food, in a Mass 1 Boid's Mouthfuls: a crumb, a Mouthful for a small Boid. */
const CRUMB_RICHNESS_MOUTHFULS = 0.5;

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

/**
 * The grazer Template's centre, which Classic's Coral takes as its Seed: tuned with Classic's Food
 * Patches and HUNTER_CENTRE.
 */
const GRAZER_CENTRE = {
  // Some Toughness from the start, so that its first units count against Bites (ADR 0006), and a
  // little Bite to Bite back with: about where both settle under the carnivores.
  toughness: 1,
  bite: 0.4,
  // Sight all the way round, as prey animals have, so a hunter can't creep up from behind. The
  // Sight area cap allows it at the default range.
  sightConeWidthRadians: 2 * Math.PI,
  // Flees anything that looks carnivorous.
  dietAttitude: -4,
} satisfies Partial<Genome>;

/** The hunter Template's centre, which Classic's Blue takes as its Seed: tuned with GRAZER_CENTRE. */
const HUNTER_CENTRE = {
  diet: 1,
  // Bigger than a herbivore, so its size Attitude makes it chase them.
  size: 5,
  toughness: 0.5,
  // Only a little faster than a herbivore: much faster and it eats them all, slower and it starves.
  // The most sensitive number in the default World.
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
} satisfies Partial<Genome>;

/** The name and colour of Classic's herbivore Species, the first in the palette a line-up draws. */
const CORAL = { name: "Coral", colour: "#ff8a7a" } as const;

/** The name and colour of Classic's carnivore Species, the second in the palette. */
const BLUE = { name: "Blue", colour: "#7fd4ff" } as const;

/**
 * Classic, the fixed Landscape that tests and `npm run balance`'s baseline run on, with its Food
 * richness in a Mass 1 Boid's Mouthfuls; its Landscape turns that into Energy. Its Food Patches set
 * the Food Budget, and its Species' starting counts follow from that budget. Herbivores graze the
 * default Food Patches, and a few carnivores hunt them. Tuned with `npm run balance` at the default
 * Mutation rate so that both last at least ten minutes at normal speed, and the Food regrowth rate
 * raises or lowers the population. Each Seed starts near where its Traits settle, so the opening
 * minutes aren't a rush away from it. Hunting is the carnivores' Attitudes responding to Cues, never
 * their Species.
 */
export const CLASSIC_IN_MOUTHFULS: {
  readonly species: readonly Omit<SpeciesDefinition, "boidCount">[];
  readonly foodPatches: readonly FoodPatchInMouthfuls[];
  readonly thickets: readonly Thicket[];
  readonly obstacles: readonly Obstacle[];
} = {
  species: [
    { ...CORAL, seed: GRAZER_CENTRE },
    { ...BLUE, seed: HUNTER_CENTRE },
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
  /**
   * The line-up: mostly grazers, for the bushes most Valleys grow, and a hunter to wait at the gaps
   * they must pass.
   */
  lineUp: {
    herbivoreSpecies: { min: 1, max: 2 },
    herbivoreTemplates: { grazer: 2, darter: 1 },
    carnivoreTemplates: { hunter: 1 },
    scavengerChance: 0.25,
  } satisfies LineUpRecipe,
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
   * How many Valleys grow crumbs: the rest grow bushes. Like Classic, most of the Food's Energy is
   * in rich bushes for big Boids that stand and eat, and some is in crumbs for fast searchers.
   */
  poorValleys: 1,
  richFoodMouthfuls: BUSH_RICHNESS_MOUTHFULS,
  poorFoodMouthfuls: CRUMB_RICHNESS_MOUTHFULS,
} as const;

/**
 * Archipelago, the Landscape of many small, poor Food Patches of a few discs each, scattered widely
 * over the World with open gaps between them, so Food is found by searching from Patch to Patch
 * rather than by standing at a bush. Its Patches share the Food Budget between them, so how many there are and how
 * big each is varies with the Random Seed but their Food together doesn't. Sizes are in World units.
 */
export const ARCHIPELAGO_LAYOUT = {
  /** The line-up: mostly darters, to search the crumbs from island to island, and a hunter. */
  lineUp: {
    herbivoreSpecies: { min: 1, max: 2 },
    herbivoreTemplates: { darter: 2, grazer: 1 },
    carnivoreTemplates: { hunter: 1 },
    scavengerChance: 0.25,
  } satisfies LineUpRecipe,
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
  gapBetweenPatches: DEFAULT_SEED.sightRange / 2,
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
  /**
   * The line-up: mostly grazers, to stand and eat at the one big bush, and a hunter to wait for them
   * at the Thicket's edge.
   */
  lineUp: {
    herbivoreSpecies: { min: 1, max: 2 },
    herbivoreTemplates: { grazer: 2, darter: 1 },
    carnivoreTemplates: { hunter: 1 },
    scavengerChance: 0.25,
  } satisfies LineUpRecipe,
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
  crumbGap: DEFAULT_SEED.sightRange,
  /** The open ground a crumb keeps from the bush: out of sight of Boids grazing it. */
  crumbGapFromBush: 2 * DEFAULT_SEED.sightRange,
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
  ringGapFromBush: { min: 0, max: DEFAULT_SEED.sightRange / 2 } satisfies Range,
  /**
   * How thick the ring is: at least a default Boid's Sight range, so that one in its middle, its
   * Sight cut, sees open ground on neither side; at most twice that.
   */
  ringThickness: { min: DEFAULT_SEED.sightRange, max: 2 * DEFAULT_SEED.sightRange } satisfies Range,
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
  /** The line-up: grazers and darters, to follow the river's Food, and a hunter. */
  lineUp: {
    herbivoreSpecies: { min: 1, max: 2 },
    herbivoreTemplates: { grazer: 1, darter: 1 },
    carnivoreTemplates: { hunter: 1 },
    scavengerChance: 0.25,
  } satisfies LineUpRecipe,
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
 * How far a Template's draws vary each Trait around its centre, as a share of the Trait's range:
 * as far as a Spawned Boid's starting jitter at the default Mutation rate. Wide enough that two draws
 * of one Template differ in every Trait and selection has a gradient along each from the start, so
 * that a Template is a starting direction rather than a fixed role (ADR 0001).
 */
export const TEMPLATE_JITTER = STARTING_JITTER_IN_MUTATIONS * DEFAULT_ENVIRONMENT.mutationRate;

/**
 * The Templates a line-up or a new Species can draw a Seed from. Each centre is a partial Seed, the
 * rest of its Traits coming from the default Seed, and each is a starting direction for a kind of
 * World, never a role: what a Species does follows from its Traits alone (ADR 0001).
 */
export const TEMPLATES: readonly Template[] = [
  // A herbivore that stands and eats at rich bushes: Classic's Coral, tuned on its bushes.
  { name: "grazer", centre: GRAZER_CENTRE, jitter: TEMPLATE_JITTER },
  {
    name: "darter",
    centre: {
      ...GRAZER_CENTRE,
      // Small and quick, to search scattered crumbs, where a small Boid's Mouthful is a whole
      // crumb: quicker than a grazer, which keeps the default Seed's speed, halfway to a hunter,
      // though not able to outpace it.
      size: 3,
      speed: (DEFAULT_SEED.speed + HUNTER_CENTRE.speed) / 2,
      // Sees further ahead to find the next crumb, giving up some width within the Sight area cap.
      sightRange: 60,
      sightConeWidthRadians: (Math.PI * 4) / 3,
      // Too light to Bite back much, so it leans on running.
      bite: 0.2,
      toughness: 0.5,
    },
    jitter: TEMPLATE_JITTER,
  },
  // A carnivore that chases smaller Boids: Classic's Blue, tuned against Coral.
  { name: "hunter", centre: HUNTER_CENTRE, jitter: TEMPLATE_JITTER },
  {
    name: "scavenger",
    centre: {
      // Carnivorous enough to live on Carcasses, a little short of a hunter's Diet.
      diet: HUNTER_CENTRE.diet - 0.15,
      // Drawn to Carcasses, and chases no Boid, so it eats what others kill or what starves.
      carcassAttitude: 3,
      foodAttitude: 0,
      sizeAttitude: 0,
      // Wary of carnivores bigger than itself, which would Bite it.
      dietAttitude: -2,
      // Searches far for Carcasses, in a narrower cone within the Sight area cap.
      sightRange: 85,
      sightConeWidthRadians: Math.PI * 0.6,
    },
    jitter: TEMPLATE_JITTER,
  },
];

/**
 * How far an acclimatised Trait of a new Species' Seed is drawn from the living average of its
 * kind, as a share of the Trait's range: half a Template's jitter. Near enough that the Newcomer
 * starts among the living Boids it joins, yet still a fresh draw that selection can move.
 */
export const ACCLIMATISED_JITTER = TEMPLATE_JITTER / 2;

/**
 * The names and colours a line-up's Species take, each drawn at most once in a World. Plain colour
 * names, so none ends like a Speciation name ("Coral II").
 */
export const SPECIES_PALETTE: readonly { readonly name: string; readonly colour: string }[] = [
  CORAL,
  BLUE,
  { name: "Amber", colour: "#ffb347" },
  { name: "Teal", colour: "#4fd1c5" },
  { name: "Violet", colour: "#b48cff" },
  { name: "Lime", colour: "#b8e986" },
  { name: "Rose", colour: "#ff7eb6" },
  { name: "Sand", colour: "#e0c097" },
];
