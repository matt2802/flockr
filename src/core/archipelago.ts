import { foodPatchOf, foodRegrowthPerTickOf, type FoodPatch } from "./food";
import { FOOD_BUDGET_PER_TICK } from "./foodBudget";
import { discsOf, type Disc } from "./geometry";
import type { Landscape } from "./landscapes";
import { lineUpFrom } from "./lineUps";
import { foodRichnessOfMouthfuls } from "./mass";
import { between, wholeBetween, type Random } from "./random";
import { ARCHIPELAGO_LAYOUT, LANDSCAPE_WORLD_SIZE } from "./tunables";

const {
  lineUp,
  richnessMouthfuls,
  foodPatchCount,
  patchShareOfEvenShare,
  discsPerPatch,
  discRadiusOfParent,
  discOffsetOfParentRadius,
  gapBetweenPatches,
  edgeClearance,
  placementTries,
} = ARCHIPELAGO_LAYOUT;

/**
 * The Landscape of many small, poor Food Patches scattered widely with open gaps between them. It
 * favours small, fast searchers over big grazers that would camp on a bush. Every Patch's place,
 * size and shape is drawn from the Random Seed, and the Patches are sized to share the Food Budget
 * between them, so it is balanced by construction (ADR 0007).
 */
export const ARCHIPELAGO: Landscape = {
  name: "archipelago",
  label: "Archipelago",
  layOut: (random) => ({ foodPatches: foodPatchesOf(random) }),
  lineUp: (random) => lineUpFrom(lineUp, random),
};

/**
 * The Food Patches: how big each is beside the others is drawn first, then each is shaped and
 * placed in turn, biggest first while there is most room. A Patch that finds no place clear of the
 * others passes its share of the budget on to the next, and if the last finds none, the Patches
 * placed share it out, so together they stay on the budget.
 */
function foodPatchesOf(random: Random): FoodPatch[] {
  const count = wholeBetween(random, foodPatchCount);
  const sizes = Array.from({ length: count }, () => between(random, patchShareOfEvenShare)).sort(
    (a, b) => b - a,
  );
  const totalSize = sizes.reduce((total, size) => total + size, 0);
  const budget = FOOD_BUDGET_PER_TICK;
  const richness = foodRichnessOfMouthfuls(richnessMouthfuls);

  const placed: FoodPatch[] = [];
  let unplacedRegrowthPerTick = 0;
  for (const size of sizes) {
    const regrowthPerTick = (budget * size) / totalSize + unplacedRegrowthPerTick;
    const patch = placeFoodPatch(random, regrowthPerTick, placed);
    unplacedRegrowthPerTick = patch ? 0 : regrowthPerTick;
    if (patch) placed.push({ ...patch, richness });
  }
  if (unplacedRegrowthPerTick === 0) return placed;
  // Regrowth is in proportion to area, so growing every length by s grows it by s². Each Patch grows
  // about its own first disc, so it may come a little nearer its neighbours than the gap asks.
  const scale = Math.sqrt(budget / (budget - unplacedRegrowthPerTick));
  return placed.map((patch) => scaledAbout(patch, scale));
}

/** `patch` with every length from its first disc's centre, and every radius, grown by `scale`. */
function scaledAbout(patch: FoodPatch, scale: number): FoodPatch {
  const grow = (disc: Disc): Disc => ({
    x: patch.x + (disc.x - patch.x) * scale,
    y: patch.y + (disc.y - patch.y) * scale,
    radius: disc.radius * scale,
  });
  return { ...patch, ...grow(patch), moreDiscs: (patch.moreDiscs ?? []).map(grow) };
}

/**
 * A Food Patch's discs around (0, 0), each grown from one before it so they overlap into one
 * shape, then scaled so the Patch regrows `regrowthPerTick`.
 */
function patchShapeOf(random: Random, regrowthPerTick: number): Disc[] {
  const discs: Disc[] = [{ x: 0, y: 0, radius: 1 }];
  const discCount = wholeBetween(random, discsPerPatch);
  while (discs.length < discCount) {
    const parent = discs[Math.floor(random() * discs.length)] ?? { x: 0, y: 0, radius: 1 };
    const angle = random() * 2 * Math.PI;
    const offset = parent.radius * between(random, discOffsetOfParentRadius);
    discs.push({
      x: parent.x + offset * Math.cos(angle),
      y: parent.y + offset * Math.sin(angle),
      radius: parent.radius * between(random, discRadiusOfParent),
    });
  }
  // Regrowth is in proportion to area, so scaling every length by s scales it by s².
  const scale = Math.sqrt(regrowthPerTick / foodRegrowthPerTickOf([foodPatchOf(discs)]));
  return discs.map(({ x, y, radius }) => ({ x: x * scale, y: y * scale, radius: radius * scale }));
}

/**
 * A Food Patch moved to a random place where it lies inside the World, clear of its edges, with
 * open water between it and every Patch already placed; undefined if none of its tries finds one.
 */
function placeFoodPatch(
  random: Random,
  regrowthPerTick: number,
  placed: readonly FoodPatch[],
): FoodPatch | undefined {
  const placedDiscs = placed.flatMap(discsOf);
  for (let attempt = 0; attempt < placementTries; attempt++) {
    // A new shape each try, since a rounder one may fit where a sprawling one doesn't.
    const discs = patchShapeOf(random, regrowthPerTick);
    const left = Math.min(...discs.map(({ x, radius }) => x - radius));
    const right = Math.max(...discs.map(({ x, radius }) => x + radius));
    const top = Math.min(...discs.map(({ y, radius }) => y - radius));
    const bottom = Math.max(...discs.map(({ y, radius }) => y + radius));
    const dx = between(random, {
      min: edgeClearance - left,
      max: LANDSCAPE_WORLD_SIZE.width - edgeClearance - right,
    });
    const dy = between(random, {
      min: edgeClearance - top,
      max: LANDSCAPE_WORLD_SIZE.height - edgeClearance - bottom,
    });
    const moved = discs.map(({ x, y, radius }) => ({ x: x + dx, y: y + dy, radius }));
    const clear = moved.every((disc) =>
      placedDiscs.every(
        (other) =>
          Math.hypot(disc.x - other.x, disc.y - other.y) >=
          disc.radius + other.radius + gapBetweenPatches,
      ),
    );
    if (clear) return foodPatchOf(moved);
  }
  return undefined;
}
