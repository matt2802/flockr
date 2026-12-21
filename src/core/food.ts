import type { WorldBounds } from "./bounds";
import { growFloat64, growInt32 } from "./buffers";
import { foodShareOf, TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { discsOverlap, TWO_PI, type Disc } from "./geometry";
import { fillGut, roomInGut, type GutStores } from "./gut";
import { createNeighbourGrid, type NeighbourGrid } from "./neighbourGrid";
import type { Random } from "./random";
import { SIGHT_CELL_SIZE } from "./sight";
import {
  FOOD_CAP_PER_SQUARE_UNIT,
  FOOD_ENERGY,
  FOOD_RADIUS,
  FOOD_REGROWTH_TICKS,
} from "./tunables";

/**
 * A disc of the World where Food regrows. Painting overlapping discs builds larger shapes. Food
 * grows only where a Boid could reach it: inside the World and outside every Obstacle.
 */
export type FoodPatch = Disc;

/** A Food Patch as the World knows it. */
interface GrowingPatch extends Disc {
  /** The most Food it holds at once, in proportion to its area. */
  readonly foodCap: number;
  /** How much Food it holds now. */
  foodCount: number;
  /** Regrowth so far towards its next Food, which grows when this reaches 1. */
  regrowth: number;
}

/**
 * Every Food Patch and every Food in the World. Food lives in parallel typed arrays, like Boids, so
 * that the hot path can look it up without allocating.
 */
export interface FoodSupply {
  readonly patches: GrowingPatch[];
  /** How many Food there are; the arrays below hold them at indices 0 to count − 1. */
  count: number;
  x: Float64Array;
  y: Float64Array;
  /** The index in `patches` of the Patch each Food grew in. */
  patch: Int32Array;
  /**
   * How many Boids touch each Food this tick, counted before any is eaten. Zero outside eating,
   * which uses it to share a Food between every Boid touching it.
   */
  eaterCount: Int32Array;
  /**
   * Every (Boid, Food) touch found this tick, written down so that Food is shared out once all
   * are known, as Bites are. Holds `touchCount` of them; reused across ticks.
   */
  touchingBoid: Int32Array;
  touchedFood: Int32Array;
  touchCount: number;
  /** Finds the Food near a point. Indexed once a tick, before any Boid looks for Food. */
  readonly grid: NeighbourGrid;
}

/** Whether Food may grow at (x, y): inside the World and outside every Obstacle. */
export type FoodGround = (x: number, y: number) => boolean;

// Room for a few Patches' worth of Food before the arrays first have to grow.
const MIN_FOOD_CAPACITY = 64;
// Room for a few Boids touching Food each tick before the touch list first has to grow.
const MIN_TOUCH_CAPACITY = 16;

export function createFoodSupply(width: number, height: number): FoodSupply {
  return {
    patches: [],
    count: 0,
    x: new Float64Array(MIN_FOOD_CAPACITY),
    y: new Float64Array(MIN_FOOD_CAPACITY),
    patch: new Int32Array(MIN_FOOD_CAPACITY),
    eaterCount: new Int32Array(MIN_FOOD_CAPACITY),
    touchingBoid: new Int32Array(MIN_TOUCH_CAPACITY),
    touchedFood: new Int32Array(MIN_TOUCH_CAPACITY),
    touchCount: 0,
    grid: createNeighbourGrid(width, height, SIGHT_CELL_SIZE),
  };
}

/** Adds an empty Food Patch, which regrows from nothing. A radius that isn't positive adds none. */
export function paintFoodPatch(supply: FoodSupply, { x, y, radius }: FoodPatch): void {
  if (!(radius > 0)) return;
  const foodCap = Math.max(1, Math.floor(Math.PI * radius * radius * FOOD_CAP_PER_SQUARE_UNIT));
  supply.patches.push({ x, y, radius, foodCap, foodCount: 0, regrowth: 0 });
}

/** Grows Patch `p` straight to its cap, each Food at a random point in it. */
export function fillFoodPatch(
  supply: FoodSupply,
  p: number,
  ground: FoodGround,
  random: Random,
): void {
  const patch = supply.patches[p];
  if (!patch) return;
  // One try per missing Food, so that a Patch partly under an Obstacle fills only partly, just as
  // it would regrow.
  for (let missing = patch.foodCap - patch.foodCount; missing > 0; missing--) {
    growFood(supply, p, ground, random);
  }
}

/** Removes every Food Patch that overlaps `brush`, and its Food. */
export function eraseFoodPatches(supply: FoodSupply, brush: Disc): void {
  const { patches } = supply;
  // Where each Patch moves to once the erased ones are gone, or -1 if it is erased.
  const newIndex = new Int32Array(patches.length);
  let keptPatches = 0;
  patches.forEach((patch, p) => {
    const erased = discsOverlap(patch, brush);
    newIndex[p] = erased ? -1 : keptPatches;
    if (!erased) patches[keptPatches++] = patch;
  });
  patches.length = keptPatches;
  // Keeps the Food of the Patches left, in order so replays match, renumbering their Patches.
  let kept = 0;
  for (let k = 0; k < supply.count; k++) {
    const p = newIndex[supply.patch[k] ?? 0] ?? -1;
    if (p === -1) continue;
    supply.x[kept] = supply.x[k] ?? 0;
    supply.y[kept] = supply.y[k] ?? 0;
    supply.patch[kept] = p;
    kept++;
  }
  supply.count = kept;
}

/**
 * Grows Food in every Patch below its cap. A Patch regrows its whole cap in FOOD_REGROWTH_TICKS
 * at a regrowth rate of 1, each new Food at a random point inside it. A point Food can't grow at
 * is lost, so a Patch half under an Obstacle regrows about half as fast.
 */
export function regrowFood(
  supply: FoodSupply,
  regrowthRate: number,
  ground: FoodGround,
  random: Random,
): void {
  const { patches } = supply;
  for (let p = 0; p < patches.length; p++) {
    const patch = patches[p];
    if (!patch) continue;
    if (patch.foodCount >= patch.foodCap) {
      // A full Patch saves up nothing, so eating from it restarts regrowth from scratch.
      patch.regrowth = 0;
      continue;
    }
    patch.regrowth += (patch.foodCap / FOOD_REGROWTH_TICKS) * regrowthRate;
    while (patch.regrowth >= 1 && patch.foodCount < patch.foodCap) {
      patch.regrowth -= 1;
      growFood(supply, p, ground, random);
    }
  }
}

/** Grows one Food at a random point in Patch `p`, unless Food can't grow there. */
function growFood(supply: FoodSupply, p: number, ground: FoodGround, random: Random): void {
  const patch = supply.patches[p];
  if (!patch) return;
  // Uniform over the Patch's disc: the square root stops Food bunching at its centre.
  const angle = random() * TWO_PI;
  const distance = patch.radius * Math.sqrt(random());
  const x = patch.x + Math.cos(angle) * distance;
  const y = patch.y + Math.sin(angle) * distance;
  if (!ground(x, y)) return;
  if (supply.count === supply.x.length) {
    const capacity = supply.x.length * 2;
    supply.x = growFloat64(supply.x, capacity);
    supply.y = growFloat64(supply.y, capacity);
    supply.patch = growInt32(supply.patch, capacity);
    supply.eaterCount = new Int32Array(capacity);
  }
  supply.x[supply.count] = x;
  supply.y[supply.count] = y;
  supply.patch[supply.count] = p;
  supply.count++;
  patch.foodCount++;
}

/** Files every Food into the grid by position. Call once a tick, before any Boid looks for Food. */
export function indexFood(supply: FoodSupply): void {
  supply.grid.rebuild(supply.x, supply.y, supply.count);
}

/** What eating Food reads and changes of the Boids: the core's per-Boid buffers. */
export interface FoodEaters extends GutStores {
  readonly count: number;
  readonly traits: Float64Array;
  readonly x: Float64Array;
  readonly y: Float64Array;
}

/**
 * Every Boid whose Attitude towards Food is to chase eats each Food its body touches, if its Gut has
 * room for all of it: FOOD_ENERGY scaled by the herbivore end of its Diet's curve goes into its Gut
 * (ADR 0005). A Boid whose Gut has no room leaves the Food for others. Like a Bite, eating needs a
 * chasing Attitude, so a Boid that ignores or flees Food never eats it. Boids eating the same Food
 * share it equally, so the order Boids are visited in never changes who gets what. Called in the
 * hot path, so it allocates nothing once its buffers have grown to fit.
 */
export function eatFood(supply: FoodSupply, boids: FoodEaters, bounds: WorldBounds): void {
  if (supply.count === 0) return;
  const { traits, x: xs, y: ys } = boids;
  const { x: foodXs, y: foodYs, eaterCount, grid } = supply;
  supply.touchCount = 0;
  for (let i = 0; i < boids.count; i++) {
    const traitBase = i * TRAIT_COUNT;
    if ((traits[traitBase + TRAIT_INDEX.foodAttitude] ?? 0) <= 0) continue;
    const x = xs[i] ?? 0;
    const y = ys[i] ?? 0;
    // It eats a Food only while its Gut has room for all of it, counted before any is shared, so a
    // Boid touching several Food never takes more than it can hold. Until Mouthfuls (ADR 0005).
    const meal = FOOD_ENERGY * foodShareOf(traits[traitBase + TRAIT_INDEX.diet] ?? 0);
    let room = roomInGut(boids, i);
    if (room <= 0 || room < meal) continue;
    const reach = (traits[traitBase + TRAIT_INDEX.size] ?? 0) + FOOD_RADIUS;
    const reachSquared = reach * reach;
    const candidates = grid.collectNear(x, y, reach, bounds.wraparound);
    const found = grid.found;
    for (let c = 0; c < candidates; c++) {
      const k = found[c] ?? 0;
      const dx = bounds.offsetX((foodXs[k] ?? 0) - x);
      const dy = bounds.offsetY((foodYs[k] ?? 0) - y);
      if (dx * dx + dy * dy > reachSquared) continue;
      recordTouch(supply, i, k);
      eaterCount[k] = (eaterCount[k] ?? 0) + 1;
      room -= meal;
      if (room <= 0 || room < meal) break;
    }
  }
  if (supply.touchCount === 0) return;

  const { touchingBoid, touchedFood } = supply;
  for (let m = 0; m < supply.touchCount; m++) {
    const i = touchingBoid[m] ?? 0;
    const k = touchedFood[m] ?? 0;
    const diet = traits[i * TRAIT_COUNT + TRAIT_INDEX.diet] ?? 0;
    fillGut(boids, i, (FOOD_ENERGY * foodShareOf(diet)) / (eaterCount[k] ?? 1));
  }

  // Keeps the Food no Boid touched, in order so replays match, and clears the counts.
  const { patch: foodPatch, patches } = supply;
  let kept = 0;
  for (let k = 0; k < supply.count; k++) {
    if ((eaterCount[k] ?? 0) > 0) {
      eaterCount[k] = 0;
      const patch = patches[foodPatch[k] ?? 0];
      if (patch) patch.foodCount--;
      continue;
    }
    foodXs[kept] = foodXs[k] ?? 0;
    foodYs[kept] = foodYs[k] ?? 0;
    foodPatch[kept] = foodPatch[k] ?? 0;
    kept++;
  }
  supply.count = kept;
}

/** Writes down that Boid `i` touches Food `k` this tick. */
function recordTouch(supply: FoodSupply, i: number, k: number): void {
  if (supply.touchCount === supply.touchingBoid.length) {
    const capacity = supply.touchCount * 2;
    supply.touchingBoid = growInt32(supply.touchingBoid, capacity);
    supply.touchedFood = growInt32(supply.touchedFood, capacity);
  }
  supply.touchingBoid[supply.touchCount] = i;
  supply.touchedFood[supply.touchCount] = k;
  supply.touchCount++;
}
