import { biteBoids, type BiteLedger } from "./bites";
import type { BoidBuffers } from "./boids";
import type { WorldBounds } from "./bounds";
import { findContacts, type ContactLedger } from "./contacts";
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
import { spendStamina } from "./movement";
import { moveBoids, steerBoids, type PlayerState } from "./steering";
import { settleSwallows, swallowBoids, type SwallowLedger } from "./swallowing";
import type { RunningTallies } from "./tallies";
import type { Thickets } from "./thicket";

// A Tick runs in named Phases, in a fixed order. Each Phase runs its own mechanics in their order,
// states once why that order is the one it needs, and writes its own Tallies into `tallies` as it
// goes. A new mechanic joins the Phase whose order it must keep.

/** What a Tick asks of the World's Species, around Reproduction and Death (ADR 0012). */
export interface TickSpecies {
  /** Told of every Child once it is complete, to count it into its parent's Species. */
  readonly born: (child: number) => void;
  /** Told of every Death, by the dead Boid's Species. */
  readonly died: (speciesId: number) => void;
  /**
   * Runs the split check if one falls due this Tick (ADR 0012). Called last in the Reproduction
   * Phase, after Reproduction.
   */
  readonly checkForSplits: () => void;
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
  /** The pairs of Boids touching this Tick, found once for Swallowing and Biting alike. */
  readonly contacts: ContactLedger;
  readonly swallowCandidates: SwallowLedger;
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
  swallowsBitesAndKills(world);
  digestionSpendingAndStarving(world);
  reproductionAndRegrowth(world);
}

/**
 * Every Boid steers by what it senses and moves. Food and Carcasses are indexed first, once a Tick,
 * for steering and eating alike.
 */
function sensingAndMoving(world: TickWorld): void {
  indexFood(world.food);
  indexCarcasses(world.carcasses);
  world.tallies.boidTicks += world.boids.count;
  steerBoids(world);
  moveBoids(world);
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
  eat(food, FOOD_SOURCE, boids, bounds, tallies.food, tallies.foodWeb);
  eat(carcasses, CARCASS_SOURCE, boids, bounds, tallies.carcasses, tallies.foodWeb);
  fadeCarcasses(carcasses, world.environment.carcassFadeTicks, food, tallies.fertileGround);
}

/**
 * Boids that eat meat swallow much smaller Boids they touch, Boids touching Boids they chase Bite
 * them, wounding them and drinking their Energy, and those Bitten to no Health die of their wounds.
 * All of it comes after moving and eating: contact is judged by where Boids have got to, found once
 * for both, and a Bite ends the Eating Time of any Mouthful taken this Tick, so its victim can flee
 * next Tick, while a Boid held by one swallows nothing. Swallows come before Bites, so a swallowed
 * Boid never Bites back. Deaths by wounds are settled next, while this Tick's Bites are still
 * written down to find the killers by, so that each Carcass remembers its killers. Swallowed Boids
 * are removed last, after them, since the Bite ledger indexes the Boids as they stood. It comes
 * after eating, and Carcasses are indexed at the start of a Tick, so the killers eat their kill
 * from the next Tick.
 */
function swallowsBitesAndKills(world: TickWorld): void {
  const { boids, contacts, bites, carcasses, tallies } = world;
  findContacts(boids, world.contactGrid, contacts, world.bounds);
  swallowBoids(boids, contacts, world.swallowCandidates, tallies);
  biteBoids(boids, contacts, bites, tallies.bites, tallies.foodWeb);
  settleDeathsByWounds(boids, bites, carcasses, tallies, world.species);
  settleSwallows(boids, bites, tallies, world.species);
}

/**
 * Boids digest, spend their Upkeep and heal, spend or refill their Stamina, and those whose Energy
 * has run out starve, those drunk from this Tick counting as drunk dry by their drinkers. It comes
 * after Biting, so a Boid whose last Health went the same Tick has died of its wounds already.
 * Digestion comes after every kind of eating, so that what a Boid ate this Tick
 * starts turning into Energy at once, and before spending, so that it can save a Boid on its last
 * legs. Stamina is spent with Energy, for the same tick's sprint.
 */
function digestionSpendingAndStarving(world: TickWorld): void {
  const { boids, carcasses, tallies } = world;
  digest(boids, tallies);
  spendEnergy(boids, world.environment);
  spendStamina(boids);
  settleStarvations(boids, world.bites, carcasses, tallies, world.species);
}

/**
 * Boids with Energy enough reproduce, Food regrows, and Species split if a split check falls due.
 * The check comes last, after this Tick's Deaths and Children, so that it groups the Boids the
 * Tick leaves living, and its new Species' populations count every one of them.
 */
function reproductionAndRegrowth(world: TickWorld): void {
  const { boids, environment, random, species } = world;
  reproduceBoids(boids, environment, random, species.born, world.tallies);
  regrowFood(world.food, environment.foodRegrowthRate, world.foodGround, random);
  species.checkForSplits();
}
