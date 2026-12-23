import type { FoodPatch } from "./food";
import type { Disc } from "./geometry";
import { foodBudgetShareOf } from "./foodBudget";
import type { Landscape } from "./landscapes";
import { foodRichnessOfMouthfuls } from "./mass";
import type { Random } from "./random";
import { CANYONS_LAYOUT, CLASSIC_IN_MOUTHFULS, LANDSCAPE_WORLD_SIZE } from "./tunables";
import type { Obstacle } from "./world";

/**
 * The Landscape of ridges and valleys: ridges of Obstacles cross the World from Wall to Wall,
 * splitting it into valleys that Boids can only pass between through gaps in the ridges. Each
 * valley grows a blob of Food down its middle, so herbivores must pass the gaps to move between
 * them, where carnivores can wait for them.
 */
export const CANYONS: Landscape = {
  name: "canyons",
  label: "Canyons",
  layOut: (random) => {
    const ridgeCount = wholeBetween(random, CANYONS_LAYOUT.ridges);
    const spacing = LANDSCAPE_WORLD_SIZE.width / (ridgeCount + 1);
    const ridges = Array.from({ length: ridgeCount }, (_, i) => {
      const shift = (random() * 2 - 1) * CANYONS_LAYOUT.ridgeShiftShare * spacing;
      return ridgeAt(random, (i + 1) * spacing + shift);
    });
    const obstacles = ridges.flatMap((ridge) => ridge.discs);
    // A valley lies between two ridges, or a ridge and the left or right Wall.
    const sideAt = (i: number) =>
      ridges[i - 1]?.middleAt ?? (i === 0 ? () => 0 : () => LANDSCAPE_WORLD_SIZE.width);
    const valleys = ridges.length + 1;
    const poorValley = new Set(drawWithout(random, valleys, CANYONS_LAYOUT.poorValleys));
    const blobs = Array.from({ length: valleys }, (_, i) =>
      valleyFood(random, sideAt(i), sideAt(i + 1), obstacles),
    );
    const radius = radiusForFoodBudget(blobs);
    const foodPatches = blobs.map((discs, i) => ({
      ...blobOf(discs, radius),
      richness: foodRichnessOfMouthfuls(
        poorValley.has(i) ? CANYONS_LAYOUT.poorFoodMouthfuls : CANYONS_LAYOUT.richFoodMouthfuls,
      ),
    }));
    return { species: CLASSIC_IN_MOUTHFULS.species, obstacles, foodPatches };
  },
};

interface Ridge {
  readonly discs: readonly Obstacle[];
  /** How far across the World the ridge's middle line runs at height `y`. */
  readonly middleAt: (y: number) => number;
}

/** A winding ridge of overlapping Obstacle discs around `x`, from the top Wall to the bottom one. */
function ridgeAt(random: Random, x: number): Ridge {
  const radius = between(random, CANYONS_LAYOUT.ridgeDiscRadius);
  const amplitude = between(random, CANYONS_LAYOUT.ridgeWindingAmplitude);
  const wavenumber = (2 * Math.PI) / between(random, CANYONS_LAYOUT.ridgeWindingLength);
  const phase = random() * 2 * Math.PI;
  const middleAt = (y: number) => x + amplitude * Math.sin(wavenumber * y + phase);
  const spacing = radius * CANYONS_LAYOUT.ridgeDiscSpacingRadii;
  const { height } = LANDSCAPE_WORLD_SIZE;
  const gaps = gapsDown(random);
  // A disc is left out if it would reach into a gap.
  const inAGap = (y: number) => gaps.some((gap) => Math.abs(y - gap.y) < gap.width / 2 + radius);
  const discs: Obstacle[] = [];
  for (let y = 0; ;) {
    if (!inAGap(y)) discs.push({ x: middleAt(y), y, radius });
    if (y >= height) return { discs, middleAt };
    // Spaced along the winding ridge, not just down it, so the discs overlap evenly on its bends.
    const slope = amplitude * wavenumber * Math.cos(wavenumber * y + phase);
    y = Math.min(height, y + spacing / Math.hypot(1, slope));
  }
}

/**
 * Where a ridge's gaps are, down the World, and how wide. Each gap is in its own band of the height
 * the gaps may take, so two gaps never fall on top of each other.
 */
function gapsDown(random: Random): { y: number; width: number }[] {
  const count = wholeBetween(random, CANYONS_LAYOUT.gapsPerRidge);
  const top = CANYONS_LAYOUT.gapWallDistanceShare * LANDSCAPE_WORLD_SIZE.height;
  const band = (LANDSCAPE_WORLD_SIZE.height - 2 * top) / count;
  return Array.from({ length: count }, (_, i) => ({
    y: top + (i + random()) * band,
    width: between(random, CANYONS_LAYOUT.gapWidth),
  }));
}

/**
 * The discs of a valley's Food blob, strung down the middle of the valley between `left` and
 * `right`, where it is widest, each with all the room it has to keep its clearance from every
 * Obstacle and Wall. They are spaced along the middle line, not just down it, so that the discs
 * stay as close on its bends as on its straights.
 */
function valleyFood(
  random: Random,
  left: (y: number) => number,
  right: (y: number) => number,
  obstacles: readonly Obstacle[],
): Disc[] {
  const { foodDiscsPerValley, foodDiscSpacing } = CANYONS_LAYOUT;
  const middleAt = (y: number) => (left(y) + right(y)) / 2;
  const centreY = between(random, CANYONS_LAYOUT.foodHeightShare) * LANDSCAPE_WORLD_SIZE.height;
  const firstY = alongLine(middleAt, centreY, (-(foodDiscsPerValley - 1) / 2) * foodDiscSpacing);
  const discs: Disc[] = [];
  for (let i = 0, y = firstY; i < foodDiscsPerValley; i++) {
    const x = middleAt(y);
    discs.push({ x, y, radius: roomAt(x, y, obstacles) });
    y = alongLine(middleAt, y, foodDiscSpacing);
  }
  return discs;
}

/**
 * The height reached by following the line through (`along(y)`, y) for `distance` World units, down
 * the World, or up it if `distance` is negative.
 */
function alongLine(along: (y: number) => number, y: number, distance: number): number {
  const direction = Math.sign(distance);
  let travelled = 0;
  while (travelled < Math.abs(distance)) {
    travelled += Math.hypot(1, along(y + direction) - along(y));
    y += direction;
  }
  return y;
}

/** How big a Food disc at (x, y) can be while keeping its clearance from every Obstacle and Wall. */
function roomAt(x: number, y: number, obstacles: readonly Obstacle[]): number {
  const { width, height } = LANDSCAPE_WORLD_SIZE;
  let room = Math.min(x, y, width - x, height - y);
  for (const obstacle of obstacles) {
    room = Math.min(room, Math.hypot(x - obstacle.x, y - obstacle.y) - obstacle.radius);
  }
  return room - CANYONS_LAYOUT.foodClearance;
}

/**
 * The radius the Food discs are held to, those with room for it, so that the blobs between them
 * regrow the Food budget: found by halving, since a blob's area grows with its discs' radii. Holding
 * every disc to one radius, not shrinking each in proportion, keeps the discs in a narrow stretch of
 * a valley big enough to join their neighbours.
 */
function radiusForFoodBudget(blobs: readonly (readonly Disc[])[]): number {
  const shareAt = (radius: number) =>
    foodBudgetShareOf({ foodPatches: blobs.map((discs) => blobOf(discs, radius)) });
  let low = 0;
  let high: number = LANDSCAPE_WORLD_SIZE.height;
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (shareAt(middle) < 1) low = middle;
    else high = middle;
  }
  return high;
}

/** A Food Patch of `discs` joined into one blob, none bigger than `radius`. */
function blobOf(discs: readonly Disc[], radius: number): FoodPatch {
  const [first, ...rest] = discs.map((disc) => ({
    ...disc,
    radius: Math.min(disc.radius, radius),
  }));
  if (!first) throw new RangeError("a Food blob needs at least one disc");
  return { ...first, moreDiscs: rest };
}

/** `count` different whole numbers below `below`, drawn at random. */
function drawWithout(random: Random, below: number, count: number): number[] {
  const left = Array.from({ length: below }, (_, i) => i);
  const drawn: number[] = [];
  while (drawn.length < count && left.length > 0) {
    drawn.push(...left.splice(Math.floor(random() * left.length), 1));
  }
  return drawn;
}

function between(random: Random, { min, max }: { min: number; max: number }): number {
  return min + random() * (max - min);
}

function wholeBetween(random: Random, { min, max }: { min: number; max: number }): number {
  return min + Math.floor(random() * (max - min + 1));
}
