import { foodRegrowthPerTickOf, type FoodPatch } from "./food";
import { CLASSIC_IN_MOUTHFULS, LANDSCAPE_WORLD_SIZE } from "./tunables";
import type { InitialConditions } from "./world";

/**
 * The Food Budget: the Food Energy every Landscape's Patches regrow per tick between them at a
 * regrowth rate of 1, within a tenth either way. It is what Classic's Patches regrow, so retuning
 * Classic's Patches in tunables.ts retunes every Landscape. Keeping every Landscape on one budget
 * means a regrowth rate feeds about as many Boids whichever Landscape a World was laid out by.
 */
export const FOOD_BUDGET_PER_TICK = foodRegrowthPerTickOf(CLASSIC_IN_MOUTHFULS.foodPatches);

/** The share of the Food Budget a World's Food Patches regrow: 1 is right on it. */
export function foodBudgetShareOf(conditions: Pick<InitialConditions, "foodPatches">): number {
  return foodRegrowthPerTickOf(conditions.foodPatches ?? []) / FOOD_BUDGET_PER_TICK;
}

/**
 * How many times sizeForFoodBudget halves the sizes left: enough to pin the size far finer than
 * anything in the World can tell apart, from any start up to the World's height.
 */
const SIZE_HALVINGS = 40;

/**
 * The size, from nothing up to the World's height, at which the Food Patches `patchesAt` lays out
 * for it regrow the Food Budget: found by halving, for a layout whose Patches grow with one size,
 * such as the radius their discs are held to. Of two sizes either side of the budget it gives the
 * one that reaches it.
 */
export function sizeForFoodBudget(patchesAt: (size: number) => readonly FoodPatch[]): number {
  let low = 0;
  let high: number = LANDSCAPE_WORLD_SIZE.height;
  for (let i = 0; i < SIZE_HALVINGS; i++) {
    const middle = (low + high) / 2;
    if (foodBudgetShareOf({ foodPatches: patchesAt(middle) }) < 1) low = middle;
    else high = middle;
  }
  return high;
}
