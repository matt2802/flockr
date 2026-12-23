import { foodRegrowthPerTickOf, type FoodPatch } from "./food";
import type { Disc } from "./geometry";
import type { Landscape } from "./landscapes";
import { foodRichnessOfMouthfuls } from "./mass";
import type { Random } from "./random";
import { ARCHIPELAGO_LAYOUT, CLASSIC_IN_MOUTHFULS, LANDSCAPE_WORLD_SIZE } from "./tunables";

const {
  species,
  richnessMouthfuls,
  blobs,
  blobShareOfEvenShare,
  discsPerBlob,
  discRadiusOfParent,
  discOffsetOfParentRadius,
  gapBetweenBlobs,
  edgeClearance,
  placementTries,
} = ARCHIPELAGO_LAYOUT;

/**
 * The Landscape of many small, poor blobs of Food scattered widely with open gaps between them. It
 * favours small, fast searchers over big grazers that would camp on a bush. Every blob's place,
 * size and shape is drawn from the Random Seed, and the blobs are sized to share the Food budget
 * between them, so it is balanced by construction (ADR 0007).
 */
export const ARCHIPELAGO: Landscape = {
  name: "archipelago",
  label: "Archipelago",
  layOut: (random) => ({ species, foodPatches: blobsOf(random) }),
};

/**
 * The Food budget, measured from Classic's Patches as landscapes.ts measures it. It can't be
 * imported from there, since landscapes.ts lists this Landscape.
 */
function foodBudgetPerTick(): number {
  return foodRegrowthPerTickOf(CLASSIC_IN_MOUTHFULS.foodPatches);
}

/**
 * The blobs: how big each is beside the others is drawn first, then each is shaped and placed in
 * turn, biggest first while there is most room. A blob that finds no place clear of the others
 * passes its share of the budget on to the next, and if the last finds none, the blobs placed
 * share it out, so the blobs together stay on the budget.
 */
function blobsOf(random: Random): FoodPatch[] {
  const count = Math.floor(between(random, blobs.min, blobs.max + 1));
  const sizes = Array.from({ length: count }, () =>
    between(random, blobShareOfEvenShare.min, blobShareOfEvenShare.max),
  ).sort((a, b) => b - a);
  const totalSize = sizes.reduce((total, size) => total + size, 0);
  const budget = foodBudgetPerTick();
  const richness = foodRichnessOfMouthfuls(richnessMouthfuls);

  const placed: FoodPatch[] = [];
  let unplacedRegrowthPerTick = 0;
  for (const size of sizes) {
    const regrowthPerTick = (budget * size) / totalSize + unplacedRegrowthPerTick;
    const blob = placeBlob(random, regrowthPerTick, placed);
    unplacedRegrowthPerTick = blob ? 0 : regrowthPerTick;
    if (blob) placed.push({ ...blob, richness });
  }
  if (unplacedRegrowthPerTick === 0) return placed;
  // Regrowth is in proportion to area, so growing every length by s grows it by s². Each blob grows
  // about its own first disc, so it may come a little nearer its neighbours than the gap asks.
  const scale = Math.sqrt(budget / (budget - unplacedRegrowthPerTick));
  return placed.map((blob) => scaledAbout(blob, scale));
}

/** `blob` with every length from its first disc's centre, and every radius, grown by `scale`. */
function scaledAbout(blob: FoodPatch, scale: number): FoodPatch {
  const grow = (disc: Disc): Disc => ({
    x: blob.x + (disc.x - blob.x) * scale,
    y: blob.y + (disc.y - blob.y) * scale,
    radius: disc.radius * scale,
  });
  return { ...blob, ...grow(blob), moreDiscs: (blob.moreDiscs ?? []).map(grow) };
}

/**
 * A blob's discs around (0, 0), each grown from one before it so they overlap into one shape,
 * then scaled so the blob regrows `regrowthPerTick`.
 */
function blobShapeOf(random: Random, regrowthPerTick: number): Disc[] {
  const discs: Disc[] = [{ x: 0, y: 0, radius: 1 }];
  const discCount = Math.floor(between(random, discsPerBlob.min, discsPerBlob.max + 1));
  while (discs.length < discCount) {
    const parent = discs[Math.floor(random() * discs.length)] ?? { x: 0, y: 0, radius: 1 };
    const angle = random() * 2 * Math.PI;
    const offset =
      parent.radius * between(random, discOffsetOfParentRadius.min, discOffsetOfParentRadius.max);
    discs.push({
      x: parent.x + offset * Math.cos(angle),
      y: parent.y + offset * Math.sin(angle),
      radius: parent.radius * between(random, discRadiusOfParent.min, discRadiusOfParent.max),
    });
  }
  // Regrowth is in proportion to area, so scaling every length by s scales it by s².
  const scale = Math.sqrt(regrowthPerTick / foodRegrowthPerTickOf([asPatch(discs)]));
  return discs.map(({ x, y, radius }) => ({ x: x * scale, y: y * scale, radius: radius * scale }));
}

/**
 * The blob moved to a random place where it lies inside the World, clear of its edges, with open
 * water between it and every blob already placed; undefined if none of its tries finds one.
 */
function placeBlob(
  random: Random,
  regrowthPerTick: number,
  placed: readonly FoodPatch[],
): FoodPatch | undefined {
  const placedDiscs = placed.flatMap((patch) => [patch, ...(patch.moreDiscs ?? [])]);
  for (let attempt = 0; attempt < placementTries; attempt++) {
    // A new shape each try, since a rounder one may fit where a sprawling one doesn't.
    const discs = blobShapeOf(random, regrowthPerTick);
    const left = Math.min(...discs.map(({ x, radius }) => x - radius));
    const right = Math.max(...discs.map(({ x, radius }) => x + radius));
    const top = Math.min(...discs.map(({ y, radius }) => y - radius));
    const bottom = Math.max(...discs.map(({ y, radius }) => y + radius));
    const dx = between(
      random,
      edgeClearance - left,
      LANDSCAPE_WORLD_SIZE.width - edgeClearance - right,
    );
    const dy = between(
      random,
      edgeClearance - top,
      LANDSCAPE_WORLD_SIZE.height - edgeClearance - bottom,
    );
    const moved = discs.map(({ x, y, radius }) => ({ x: x + dx, y: y + dy, radius }));
    const clear = moved.every((disc) =>
      placedDiscs.every(
        (other) =>
          Math.hypot(disc.x - other.x, disc.y - other.y) >=
          disc.radius + other.radius + gapBetweenBlobs,
      ),
    );
    if (clear) return asPatch(moved);
  }
  return undefined;
}

function asPatch(discs: readonly Disc[]): FoodPatch {
  const [first = { x: 0, y: 0, radius: 1 }, ...moreDiscs] = discs;
  return { ...first, moreDiscs };
}

function between(random: Random, min: number, max: number): number {
  return min + random() * (max - min);
}
