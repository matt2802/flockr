import { growFloat64, growInt32 } from "./buffers";
import { foodBandAttitudeOf, mayChaseFood } from "./attitudes";
import { foodShareOf, TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import {
  blobOf,
  clamp,
  discsOf,
  discsOverlap,
  hasPositiveDiscs,
  TWO_PI,
  type Blob,
  type Disc,
} from "./geometry";
import { createMouthfulLedger, type MouthfulLedger, type TargetSource } from "./eating";
import { foodRichnessOfMouthfuls, mouthfulOf } from "./mass";
import { createNeighbourGrid, type NeighbourGrid } from "./neighbourGrid";
import type { Random } from "./random";
import { SIGHT_CELL_SIZE } from "./sight";
import {
  DEFAULT_FOOD_RICHNESS_MOUTHFULS,
  FERTILE_GROUND_RICHNESS_MOUTHFULS,
  FOOD_ENERGY_PER_SQUARE_UNIT,
  FOOD_RADIUS,
  FOOD_REGROWTH_TICKS,
  FOOD_RICHNESS_BOUNDS_MOUTHFULS,
} from "./tunables";

/** The Energy each Food of a Patch painted without a Food richness holds. */
export const DEFAULT_FOOD_RICHNESS = foodRichnessOfMouthfuls(DEFAULT_FOOD_RICHNESS_MOUTHFULS);

/** The Energy each Food of Fertile Ground grows with, but perhaps its last, which holds what is left. */
const FERTILE_GROUND_RICHNESS = foodRichnessOfMouthfuls(FERTILE_GROUND_RICHNESS_MOUTHFULS);

/** The poorest and richest a Food Patch can be, in Energy per Food. */
export const FOOD_RICHNESS_BOUNDS = {
  min: foodRichnessOfMouthfuls(FOOD_RICHNESS_BOUNDS_MOUTHFULS.min),
  max: foodRichnessOfMouthfuls(FOOD_RICHNESS_BOUNDS_MOUTHFULS.max),
} as const;

/**
 * A region of the World where Food regrows, of any Blob shape: its cap and regrowth follow the area
 * of all its discs together, so an overlap counts once. Food grows only where a Boid could reach
 * it: inside the World and outside every Obstacle.
 */
export interface FoodPatch extends Blob {
  /**
   * Its Food richness: the Energy each of its Food grows with. DEFAULT_FOOD_RICHNESS if left out,
   * and kept within FOOD_RICHNESS_BOUNDS.
   */
  readonly richness?: number;
}

/**
 * A Food Patch as the World knows it. Its cap and regrowth are counted in Energy, not Food, so
 * that richness changes only how that Energy is parcelled out: a rich Patch grows fewer, bigger
 * Food, a poor one many small ones. Counting Energy also means a partly eaten Food holds back only
 * the Energy left in it, so a part-eaten bush makes room for regrowth as it is eaten.
 */
interface PatchGrowth extends Disc {
  /** Every disc of the Patch, the one at (x, y) first. */
  readonly discs: readonly Disc[];
  /** Its discs after the first, kept as one array for as long as the Patch exists. */
  readonly moreDiscs: readonly Disc[];
  /**
   * For picking which of its discs a new Food tries first, by area: entry i is the area of discs
   * 0 to i together, its first disc being 0, counting overlaps as often as they occur.
   */
  readonly cumulativeDiscAreas: readonly number[];
  readonly richness: number;
  /** The most Energy it holds at once: in proportion to its area, but at least one Food. */
  readonly energyCap: number;
  /** The most whole Food it holds at once. */
  readonly foodCap: number;
  /** The Energy it regrows each tick at a regrowth rate of 1, in proportion to its area alone. */
  readonly regrowthPerTick: number;
  /** The Energy its Food holds now. */
  energy: number;
  /** Energy regrown so far towards its next Food, which grows when this reaches its richness. */
  regrowth: number;
}

/** Every disc of a Patch, the one at its (x, y) first. */
type DiscsOfPatch = readonly [Disc, ...Disc[]];

/** A Food Patch painted by the user or laid out by a Landscape: it regrows for as long as it lasts. */
interface PaintedPatch extends PatchGrowth {
  readonly kind: "painted";
}

/** Fertile Ground: a Food Patch that grows only the Energy its Carcass faded away, then goes. */
interface FertileGround extends PatchGrowth {
  readonly kind: "fertileGround";
  /** The Energy its Carcass faded away, all of which it grows as Food before it goes. */
  readonly energyFaded: number;
  /** What it has still to grow: `energyFaded` less the Food it has grown so far. */
  energyToGrow: number;
}

type GrowingPatch = PaintedPatch | FertileGround;

/**
 * Every Food Patch and every Food in the World. Food lives in parallel typed arrays, like Boids, so
 * that the hot path can find it without allocating.
 */
export interface FoodSupply {
  readonly patches: GrowingPatch[];
  /** How many Food there are; the arrays below hold them at indices 0 to count − 1. */
  count: number;
  x: Float64Array;
  y: Float64Array;
  /** The index in `patches` of the Patch each Food grew in. */
  patch: Int32Array;
  /** The Energy each Food still holds: it lasts until it has all been eaten (ADR 0005). */
  energy: Float64Array;
  /** The Energy each Food held when it grew. */
  energyWhenGrown: Float64Array;
  /** The Mouthfuls Boids take from Food this tick, shared out once all are known. */
  readonly mouthfuls: MouthfulLedger;
  /** Finds the Food near a point. Indexed once a tick, before any Boid looks for Food. */
  readonly grid: NeighbourGrid;
}

/** Whether Food may grow at (x, y): inside the World and outside every Obstacle. */
export type FoodGround = (x: number, y: number) => boolean;

// Room for a few Patches' worth of Food before the arrays first have to grow.
const MIN_FOOD_CAPACITY = 64;
// Eating takes the Energy off a Food in Mouthfuls, which rounding can leave a hair above zero
// after the last one; anything below this share of what it grew with counts as eaten. Likewise a
// Patch's room for one more Food may come out a hair short of its richness.
const ROUNDING = 1e-9;

export function createFoodSupply(width: number, height: number): FoodSupply {
  return {
    patches: [],
    count: 0,
    x: new Float64Array(MIN_FOOD_CAPACITY),
    y: new Float64Array(MIN_FOOD_CAPACITY),
    patch: new Int32Array(MIN_FOOD_CAPACITY),
    energy: new Float64Array(MIN_FOOD_CAPACITY),
    energyWhenGrown: new Float64Array(MIN_FOOD_CAPACITY),
    mouthfuls: createMouthfulLedger(),
    grid: createNeighbourGrid(width, height, SIGHT_CELL_SIZE),
  };
}

/**
 * Adds an empty Food Patch, which regrows from nothing. A Patch with any disc whose radius isn't
 * positive adds none.
 */
export function paintFoodPatch(supply: FoodSupply, patch: FoodPatch): void {
  if (!hasPositiveDiscs(patch)) return;
  const copyOf = ({ x, y, radius }: Disc): Disc => ({ x, y, radius });
  const discs: DiscsOfPatch = [copyOf(patch), ...(patch.moreDiscs ?? []).map(copyOf)];
  supply.patches.push({
    kind: "painted",
    ...emptyPatchOf(discs, foodRichnessOf(patch.richness), energyOfAreaOf(patch)),
  });
}

/**
 * An empty Patch of `discs`, the first of them at its (x, y), whose Food each hold `richness` and
 * whose area holds `energyOfArea` when full.
 */
function emptyPatchOf(discs: DiscsOfPatch, richness: number, energyOfArea: number): PatchGrowth {
  const [first] = discs;
  const energyCap = Math.max(richness, energyOfArea);
  let discAreas = 0;
  return {
    x: first.x,
    y: first.y,
    radius: first.radius,
    discs,
    moreDiscs: discs.slice(1),
    cumulativeDiscAreas: discs.map((disc) => (discAreas += Math.PI * disc.radius * disc.radius)),
    richness,
    energyCap,
    foodCap: Math.floor(energyCap / richness + ROUNDING),
    regrowthPerTick: energyOfArea / FOOD_REGROWTH_TICKS,
    energy: 0,
    regrowth: 0,
  };
}

/**
 * Leaves Fertile Ground at (x, y), where a Carcass that faded away `energyFaded` lay: an empty
 * Food Patch of crumbs that grows Food holding exactly that Energy, then goes once it has all been
 * eaten. Its area is what holds that Energy when full, so, like an emptied Patch at a regrowth rate
 * of 1, it grows all of it over FOOD_REGROWTH_TICKS, whatever the regrowth rate, and a bigger
 * Carcass leaves wider ground.
 * It is a Patch of its own, so it never changes a painted one, and it recycles Energy rather than
 * adding any, so it sits outside the Food Budget (ADR 0007).
 */
export function leaveFertileGround(
  supply: FoodSupply,
  x: number,
  y: number,
  energyFaded: number,
): void {
  if (!(energyFaded > 0)) return;
  const radius = Math.sqrt(energyFaded / FOOD_ENERGY_PER_SQUARE_UNIT / Math.PI);
  supply.patches.push({
    kind: "fertileGround",
    ...emptyPatchOf([{ x, y, radius }], FERTILE_GROUND_RICHNESS, energyFaded),
    energyFaded,
    energyToGrow: energyFaded,
  });
}

/** Whether Patch `patch` is Fertile Ground rather than a painted or laid-out Food Patch. */
export function isFertileGround(patch: GrowingPatch): patch is FertileGround {
  return patch.kind === "fertileGround";
}

/**
 * The Food Energy that Food Patches regrow per tick between them at a regrowth rate of 1: in
 * proportion to their area alone, whatever their Food richness. Food that would grow under an
 * Obstacle or beyond the World's edges is lost (growFood), but still counts here.
 */
export function foodRegrowthPerTickOf(patches: readonly FoodPatch[]): number {
  let energyOfArea = 0;
  for (const patch of patches) {
    if (hasPositiveDiscs(patch)) energyOfArea += energyOfAreaOf(patch);
  }
  return energyOfArea / FOOD_REGROWTH_TICKS;
}

/** The Energy a Patch holds when full, in proportion to its area, before its one-Food minimum. */
function energyOfAreaOf(patch: FoodPatch): number {
  return foodPatchArea(patch) * FOOD_ENERGY_PER_SQUARE_UNIT;
}

/** The Food Patch of `discs`, the first of them at its (x, y), with Food richness `richness`. */
export function foodPatchOf(discs: readonly Disc[], richness?: number): FoodPatch {
  return { ...blobOf(discs), ...(richness !== undefined && { richness }) };
}

/**
 * The area a Food Patch covers: all its discs together, counting each overlap once. Its cap and
 * its regrowth are in proportion to this, wherever it lies in the World.
 */
function foodPatchArea(patch: FoodPatch): number {
  return areaOfDiscs(discsOf(patch));
}

/**
 * The area of a union of discs, exactly, by Green's theorem: the area is half the integral of
 * x dy − y dx around the union's outline, which is made of the arcs of each disc that no other disc
 * covers. A disc inside another adds no arc, and of two identical discs only the first counts.
 */
function areaOfDiscs(discs: readonly Disc[]): number {
  let twiceArea = 0;
  discs.forEach((disc, i) => {
    const covered: [number, number][] = [];
    for (const [j, other] of discs.entries()) {
      if (j === i) continue;
      const distance = Math.hypot(other.x - disc.x, other.y - disc.y);
      if (distance >= disc.radius + other.radius) continue;
      // This disc lies inside `other`, or is the same disc and counted there already.
      const inside = distance + disc.radius <= other.radius;
      if (inside && (disc.radius < other.radius || j < i)) return;
      // `other` lies inside this disc, so covers none of its outline.
      if (distance + other.radius <= disc.radius) continue;
      const towards = Math.atan2(other.y - disc.y, other.x - disc.x);
      const halfWidth = Math.acos(
        clamp(
          (disc.radius ** 2 + distance ** 2 - other.radius ** 2) / (2 * disc.radius * distance),
          -1,
          1,
        ),
      );
      const start = towards - halfWidth - TWO_PI * Math.floor((towards - halfWidth) / TWO_PI);
      const end = start + 2 * halfWidth;
      if (end <= TWO_PI) {
        covered.push([start, end]);
      } else {
        covered.push([start, TWO_PI], [0, end - TWO_PI]);
      }
    }
    covered.sort((a, b) => a[0] - b[0]);
    let from = 0;
    for (const [start, end] of [...covered, [TWO_PI, TWO_PI] as [number, number]]) {
      if (start > from) twiceArea += uncoveredArcTwiceArea(disc, from, start);
      from = Math.max(from, end);
    }
  });
  return twiceArea / 2;
}

/** The integral of x dy − y dx along `disc`'s outline from angle `from` to angle `to`. */
function uncoveredArcTwiceArea({ x, y, radius }: Disc, from: number, to: number): number {
  return (
    radius * radius * (to - from) +
    radius * (x * (Math.sin(to) - Math.sin(from)) - y * (Math.cos(to) - Math.cos(from)))
  );
}

/** The Food richness a Patch painted with `richness` gets: the default if none, within bounds. */
function foodRichnessOf(richness: number | undefined): number {
  if (richness === undefined || Number.isNaN(richness)) return DEFAULT_FOOD_RICHNESS;
  return clamp(richness, FOOD_RICHNESS_BOUNDS.min, FOOD_RICHNESS_BOUNDS.max);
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
  const room = patch.energyCap - patch.energy;
  for (let missing = Math.floor(room / patch.richness + ROUNDING); missing > 0; missing--) {
    growFood(supply, p, ground, random, patch.richness);
  }
}

/** Removes every painted Food Patch that overlaps `brush`, and its Food, but no Fertile Ground. */
export function eraseFoodPatches(supply: FoodSupply, brush: Disc): void {
  removePatches(
    supply,
    (patch) => patch.kind === "painted" && patch.discs.some((disc) => discsOverlap(disc, brush)),
  );
}

/** Removes every Patch `removed` picks, and its Food, renumbering the Patches of the Food left. */
function removePatches(supply: FoodSupply, removed: (patch: GrowingPatch) => boolean): void {
  const { patches } = supply;
  // Where each Patch moves to once the removed ones are gone, or -1 if it is removed.
  const newIndex = new Int32Array(patches.length);
  let keptPatches = 0;
  for (let p = 0; p < patches.length; p++) {
    const patch = patches[p];
    const isRemoved = !patch || removed(patch);
    newIndex[p] = isRemoved ? -1 : keptPatches;
    if (patch && !isRemoved) patches[keptPatches++] = patch;
  }
  patches.length = keptPatches;
  // Keeps the Food of the Patches left, in order so replays match, renumbering their Patches.
  let kept = 0;
  for (let k = 0; k < supply.count; k++) {
    const p = newIndex[supply.patch[k] ?? 0] ?? -1;
    if (p === -1) continue;
    supply.x[kept] = supply.x[k] ?? 0;
    supply.y[kept] = supply.y[k] ?? 0;
    supply.patch[kept] = p;
    supply.energy[kept] = supply.energy[k] ?? 0;
    supply.energyWhenGrown[kept] = supply.energyWhenGrown[k] ?? 0;
    kept++;
  }
  supply.count = kept;
}

/**
 * Grows Food in every Patch below its cap. A Patch regrows Energy in proportion to its area, its
 * whole cap in FOOD_REGROWTH_TICKS at a regrowth rate of 1, whatever its richness. Each time a
 * Food's worth has regrown, a new Food grows at a random point inside it. A point Food can't grow
 * at is lost, so a Patch half under an Obstacle regrows about half as fast. Fertile Ground grows
 * at a regrowth rate of 1, whatever `regrowthRate` is.
 */
export function regrowFood(
  supply: FoodSupply,
  regrowthRate: number,
  ground: FoodGround,
  random: Random,
): void {
  clearSpentFertileGround(supply);
  const { patches } = supply;
  for (let p = 0; p < patches.length; p++) {
    const patch = patches[p];
    if (!patch) continue;
    if (patch.kind === "painted") {
      regrowPaintedPatch(supply, p, patch, regrowthRate, ground, random);
    } else {
      growFertileGround(supply, p, patch, ground, random);
    }
  }
}

/**
 * Regrows painted Patch `p` at `regrowthRate`. It saves up only as much as it has room for, so a
 * full one saves nothing and eating from it restarts regrowth from scratch.
 */
function regrowPaintedPatch(
  supply: FoodSupply,
  p: number,
  patch: PaintedPatch,
  regrowthRate: number,
  ground: FoodGround,
  random: Random,
): void {
  const room = patch.energyCap - patch.energy;
  patch.regrowth = Math.max(
    0,
    Math.min(patch.regrowth + patch.regrowthPerTick * regrowthRate, room),
  );
  while (patch.regrowth >= patch.richness * (1 - ROUNDING)) {
    patch.regrowth -= patch.richness;
    // Food that can't grow where it is tried is lost.
    growFood(supply, p, ground, random, patch.richness);
  }
}

/**
 * Grows Fertile Ground `p` as a painted Patch regrows at a regrowth rate of 1, whatever the
 * Environment's is, since how fast Carcasses fade is its only dial. It saves up no more than it has
 * still to grow.
 */
function growFertileGround(
  supply: FoodSupply,
  p: number,
  patch: FertileGround,
  ground: FoodGround,
  random: Random,
): void {
  const room = Math.min(patch.energyCap - patch.energy, patch.energyToGrow);
  patch.regrowth = Math.max(0, Math.min(patch.regrowth + patch.regrowthPerTick, room));
  for (;;) {
    const energy = nextFoodEnergyOf(patch);
    if (!(energy > 0) || patch.regrowth < energy * (1 - ROUNDING)) break;
    patch.regrowth -= energy;
    // Food that can't grow where it is tried is tried again elsewhere in it, so that all the
    // Energy its Carcass faded comes back. Ground an Obstacle covers all over has nowhere else, so
    // it loses all it has still to grow, as a painted Patch loses its Food there, rather than
    // trying for ever.
    if (growFood(supply, p, ground, random, energy)) {
      patch.energyToGrow -= energy;
    } else if (coveredAllOver(patch, ground)) {
      patch.energyToGrow = 0;
    }
  }
}

/**
 * The Energy the next Food of Fertile Ground grows with: its richness, but for its last Food,
 * which holds all it has left to grow, so that none is lost to rounding. 0 once it has nothing
 * left to grow.
 */
function nextFoodEnergyOf(patch: FertileGround): number {
  const { richness, energyToGrow } = patch;
  if (energyToGrow <= richness * ROUNDING) return 0;
  return energyToGrow <= richness * (1 + ROUNDING) ? energyToGrow : richness;
}

/** Whether `patch` is Fertile Ground that has grown all its Energy and had all its Food eaten. */
function isSpent(patch: GrowingPatch): boolean {
  return (
    patch.kind === "fertileGround" && nextFoodEnergyOf(patch) === 0 && patch.energy <= ROUNDING
  );
}

/** Removes the Fertile Ground that is spent. Runs every tick, so it looks before it allocates. */
function clearSpentFertileGround(supply: FoodSupply): void {
  const { patches } = supply;
  for (let p = 0; p < patches.length; p++) {
    const patch = patches[p];
    if (patch && isSpent(patch)) {
      removePatches(supply, isSpent);
      return;
    }
  }
}

/**
 * Grows one Food holding `energy` at a random point in Patch `p`, unless Food can't grow there.
 * Whether it grew.
 */
function growFood(
  supply: FoodSupply,
  p: number,
  ground: FoodGround,
  random: Random,
  energy: number,
): boolean {
  const patch = supply.patches[p];
  if (!patch) return false;
  const { discs, cumulativeDiscAreas } = patch;
  const lastDisc = discs.length - 1;
  let x: number;
  let y: number;
  for (;;) {
    // A disc picked by its area, then a point uniform over it. Keeping the point only in the first
    // of the Patch's discs that holds it makes points uniform over the whole Patch, overlaps
    // included. A one-disc Patch draws no pick, so it grows just as a plain disc always has.
    let picked = 0;
    if (lastDisc > 0) {
      const pick = random() * (cumulativeDiscAreas[lastDisc] ?? 0);
      while (picked < lastDisc && pick >= (cumulativeDiscAreas[picked] ?? 0)) picked++;
    }
    const disc = discs[picked] ?? patch;
    // The square root stops Food bunching at the disc's centre.
    const angle = random() * TWO_PI;
    const distance = disc.radius * Math.sqrt(random());
    x = disc.x + Math.cos(angle) * distance;
    y = disc.y + Math.sin(angle) * distance;
    if (picked === 0 || !inAnyDisc(patch, picked, x, y)) break;
  }
  if (!ground(x, y)) return false;
  if (supply.count === supply.x.length) {
    const capacity = supply.x.length * 2;
    supply.x = growFloat64(supply.x, capacity);
    supply.y = growFloat64(supply.y, capacity);
    supply.patch = growInt32(supply.patch, capacity);
    supply.energy = growFloat64(supply.energy, capacity);
    supply.energyWhenGrown = growFloat64(supply.energyWhenGrown, capacity);
  }
  supply.x[supply.count] = x;
  supply.y[supply.count] = y;
  supply.patch[supply.count] = p;
  supply.energy[supply.count] = energy;
  supply.energyWhenGrown[supply.count] = energy;
  supply.count++;
  patch.energy += energy;
  return true;
}

// Points spread evenly over Fertile Ground, from its centre out, at any of which Food could grow
// unless an Obstacle covers it all over.
const COVER_SAMPLES = 64;
// The turn between one sample and the next, which spreads them evenly over a disc in a spiral.
const GOLDEN_ANGLE_RADIANS = Math.PI * (3 - Math.sqrt(5));

/** Whether Food can grow nowhere on one-disc `patch`: at none of COVER_SAMPLES points over it. */
function coveredAllOver(patch: FertileGround, ground: FoodGround): boolean {
  for (let s = 0; s < COVER_SAMPLES; s++) {
    const distance = patch.radius * Math.sqrt((s + 0.5) / COVER_SAMPLES);
    const angle = s * GOLDEN_ANGLE_RADIANS;
    if (ground(patch.x + Math.cos(angle) * distance, patch.y + Math.sin(angle) * distance)) {
      return false;
    }
  }
  return true;
}

/** Whether (x, y) lies in any of Patch `patch`'s first `count` discs. */
function inAnyDisc(patch: GrowingPatch, count: number, x: number, y: number): boolean {
  for (let d = 0; d < count; d++) {
    const disc = patch.discs[d];
    if (disc && Math.hypot(x - disc.x, y - disc.y) < disc.radius) return true;
  }
  return false;
}

/** Files every Food into the grid by position. Call once a tick, before any Boid looks for Food. */
export function indexFood(supply: FoodSupply): void {
  supply.grid.rebuild(supply.x, supply.y, supply.count);
}

/**
 * Food as eating sees it (ADR 0005). A Boid eats the nearest Food it touches towards which its Food
 * bands' blended Attitude is to chase (`foodBandAttitudeOf`), whatever its Species, keeping the
 * herbivore end of its Diet's curve: a Food it ignores or flees it leaves, even with another it
 * chases out of reach. A Food eaten to nothing goes at once, and its Patch's Energy is totalled
 * afresh.
 */
export const FOOD_SOURCE: TargetSource<FoodSupply> = {
  mayChase: mayChaseFood,
  shareOf: foodShareOf,
  nearestReached(supply, eaters, i, bounds) {
    const { x: foodXs, y: foodYs, grid, energyWhenGrown } = supply;
    const { traits } = eaters;
    const traitBase = i * TRAIT_COUNT;
    const x = eaters.x[i] ?? 0;
    const y = eaters.y[i] ?? 0;
    const smallFoodAttitude = traits[traitBase + TRAIT_INDEX.smallFoodAttitude] ?? 0;
    const richFoodAttitude = traits[traitBase + TRAIT_INDEX.richFoodAttitude] ?? 0;
    const mouthful = mouthfulOf(eaters.mass[i] ?? 0);
    const reach = (traits[traitBase + TRAIT_INDEX.size] ?? 0) + FOOD_RADIUS;
    let nearest = -1;
    let nearestSquared = reach * reach;
    const candidates = grid.collectNear(x, y, reach, bounds.wraparound);
    const found = grid.found;
    for (let c = 0; c < candidates; c++) {
      const k = found[c] ?? 0;
      const dx = bounds.offsetX((foodXs[k] ?? 0) - x);
      const dy = bounds.offsetY((foodYs[k] ?? 0) - y);
      const distanceSquared = dx * dx + dy * dy;
      if (distanceSquared > nearestSquared) continue;
      if (distanceSquared === nearestSquared && nearest !== -1 && k > nearest) continue;
      const attitude = foodBandAttitudeOf(
        smallFoodAttitude,
        richFoodAttitude,
        energyWhenGrown[k] ?? 0,
        mouthful,
      );
      if (!(attitude > 0)) continue;
      nearest = k;
      nearestSquared = distanceSquared;
    }
    return nearest;
  },
  // Each Food holds the Food Richness of its Patch as the Energy it grew with.
  foodRichnessOf: (supply) => supply.energyWhenGrown,
  afterEating: removeEatenFood,
};

/**
 * Keeps the Food with Energy left, in order so replays match, and totals each Patch's Energy
 * afresh from what its Food now hold.
 */
function removeEatenFood(supply: FoodSupply): void {
  const { x: foodXs, y: foodYs, patch: foodPatch, patches, energy, energyWhenGrown } = supply;
  for (let p = 0; p < patches.length; p++) {
    const patch = patches[p];
    if (patch) patch.energy = 0;
  }
  let kept = 0;
  for (let k = 0; k < supply.count; k++) {
    if ((energy[k] ?? 0) <= (energyWhenGrown[k] ?? 0) * ROUNDING) continue;
    const patch = patches[foodPatch[k] ?? 0];
    if (patch) patch.energy += energy[k] ?? 0;
    foodXs[kept] = foodXs[k] ?? 0;
    foodYs[kept] = foodYs[k] ?? 0;
    foodPatch[kept] = foodPatch[k] ?? 0;
    energy[kept] = energy[k] ?? 0;
    energyWhenGrown[kept] = energyWhenGrown[k] ?? 0;
    kept++;
  }
  supply.count = kept;
}
