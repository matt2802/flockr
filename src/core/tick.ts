import { biteBoids, type BiteLedger } from "./bites";
import type { BoidBuffers } from "./boids";
import type { WorldBounds } from "./bounds";
import { CARCASS_SOURCE, fadeCarcasses, indexCarcasses, type CarcassSupply } from "./carcasses";
import { settleDeathsByWounds, settleStarvations } from "./death";
import { eat } from "./eating";
import { reproduceBoids, spendEnergy } from "./energy";
import type { Environment } from "./environment";
import { FOOD_SOURCE, indexFood, regrowFood, type FoodGround, type FoodSupply } from "./food";
import { digest } from "./gut";
import type { NeighbourGrid } from "./neighbourGrid";
import type { Obstacle } from "./obstacles";
import type { Random } from "./random";
import { moveBoids, steerBoids, type PlayerState } from "./steering";
import type { RunningTallies } from "./tallies";
import type { Thickets } from "./thicket";

// A Tick runs in named Phases, in a fixed order. Each Phase runs its own mechanics in their order,
// states once why that order is the one it needs, and writes its own Tallies into `tallies` as it
// goes. A new mechanic joins the Phase whose order it must keep.

/** What a Tick asks of the World's Species, around Reproduction (ADR 0004). */
export interface TickSpecies {
  /** Takes every Species' average Traits from its living Boids, to measure Divergence against. */
  readonly averageTraits: () => void;
  /** Shown every Child once it is complete; may move it into a new Species it founds. */
  readonly speciate: (parent: number, child: number) => void;
  /** Told of every Death, by the dead Boid's Species. */
  readonly died: (speciesId: number) => void;
}

/**
 * The World as a Tick reads and changes it. The World owns it and keeps it between Ticks; its
 * actions may change the bounds and the Environment between one Tick and the next.
 */
export interface TickWorld {
  readonly boids: BoidBuffers;
  /** The World's grid for Sight, with cells of SIGHT_CELL_SIZE. */
  readonly sightGrid: NeighbourGrid;
  /** The World's grid for contact, with cells of CONTACT_CELL_SIZE. */
  readonly contactGrid: NeighbourGrid;
  readonly bites: BiteLedger;
  readonly food: FoodSupply;
  readonly foodGround: FoodGround;
  readonly carcasses: CarcassSupply;
  readonly obstacles: readonly Obstacle[];
  readonly thickets: Thickets;
  readonly player: Readonly<PlayerState>;
  readonly species: TickSpecies;
  readonly random: Random;
  readonly tallies: RunningTallies;
  bounds: WorldBounds;
  environment: Environment;
}

/**
 * Runs one Tick's Phases on `world`, once the user's actions for it have been applied. Called once
 * a Tick and allocates nothing beyond what its mechanics do.
 */
export function runTick(world: TickWorld): void {
  sensingAndMoving(world);
  eating(world);
  bitesAndKills(world);
  digestionSpendingAndStarving(world);
  reproductionAndRegrowth(world);
}

/**
 * Every Boid steers by what it senses and moves. Food and Carcasses are indexed first, once a Tick,
 * for steering and eating alike.
 */
function sensingAndMoving(world: TickWorld): void {
  const { boids, food, carcasses, obstacles, bounds, tallies } = world;
  indexFood(food);
  indexCarcasses(carcasses);
  tallies.boidTicks += boids.count;
  steerBoids(
    boids,
    world.sightGrid,
    obstacles,
    world.thickets,
    food,
    carcasses,
    world.player,
    bounds,
    tallies,
  );
  moveBoids(boids, obstacles, world.thickets, bounds, world.random);
}

/**
 * Boids take Mouthfuls of what they have reached: Food first, then Carcasses, since a Boid takes a
 * Mouthful of only one thing at a time. This comes before spending, so that a Boid that reaches
 * Food on its last legs is saved by it. Carcasses fade last, once eaten, which also clears away
 * those eaten to nothing, and before any of this Tick's Deaths leaves a new one, so that a new
 * Carcass starts out holding all it was left with. A Carcass that fades away leaves Fertile Ground,
 * which starts growing Food with the rest of the Food this Tick.
 */
function eating(world: TickWorld): void {
  const { boids, food, carcasses, bounds, tallies } = world;
  eat(food, FOOD_SOURCE, boids, bounds, tallies.food);
  eat(carcasses, CARCASS_SOURCE, boids, bounds, tallies.carcasses);
  fadeCarcasses(carcasses, world.environment.carcassFadeTicks, food, tallies.fertileGround);
}

/**
 * Boids touching Boids they chase Bite them, and those Bitten to no Health die of their wounds.
 * Biting comes after moving and eating: it judges contact by where Boids have got to, and a Bite
 * ends the Eating Time of any Mouthful taken this Tick, so its victim can flee next Tick. The
 * approach Cue it reads still uses the headings from the start of the Tick, as steering did.
 * Deaths by wounds are settled at once, while this Tick's Bites are still written down to find the
 * killers by, so that the killers eat their kills now.
 */
function bitesAndKills(world: TickWorld): void {
  const { boids, bites, carcasses, tallies } = world;
  biteBoids(boids, world.contactGrid, bites, world.bounds, tallies.bites);
  settleDeathsByWounds(boids, bites, carcasses, tallies, world.species);
}

/**
 * Boids digest, spend their Upkeep and heal, and those whose Energy has run out starve. Digestion
 * comes after every kind of eating, so that what a Boid ate this Tick starts turning into Energy at
 * once, and before spending, so that it can save a Boid on its last legs.
 */
function digestionSpendingAndStarving(world: TickWorld): void {
  const { boids, carcasses, tallies } = world;
  digest(boids, tallies);
  spendEnergy(boids, world.environment);
  settleStarvations(boids, carcasses, tallies, world.species);
}

/**
 * Boids with Energy enough reproduce, perhaps founding Species, and Food regrows. Species' average
 * Traits are taken first, after this Tick's Deaths, so that Divergence is measured against the
 * living.
 */
function reproductionAndRegrowth(world: TickWorld): void {
  const { boids, environment, random, species } = world;
  species.averageTraits();
  reproduceBoids(boids, environment, random, species.speciate, world.tallies);
  regrowFood(world.food, environment.foodRegrowthRate, world.foodGround, random);
}
