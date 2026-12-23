import { foodRegrowthPerTickOf } from "./food";
import { CLASSIC_IN_MOUTHFULS } from "./tunables";
import type { InitialConditions } from "./world";

/**
 * The Food budget: the Food Energy every Landscape's Patches regrow per tick between them at a
 * regrowth rate of 1, within a tenth either way. It is what Classic's Patches regrow, so retuning
 * Classic's Patches in tunables.ts retunes every Landscape. Keeping every Landscape on one budget
 * means a regrowth rate feeds about as many Boids whichever Landscape a World was laid out by.
 */
export const FOOD_BUDGET_PER_TICK = foodRegrowthPerTickOf(CLASSIC_IN_MOUTHFULS.foodPatches);

/** The share of the Food budget a World's Food Patches regrow: 1 is right on it. */
export function foodBudgetShareOf(conditions: Pick<InitialConditions, "foodPatches">): number {
  return foodRegrowthPerTickOf(conditions.foodPatches ?? []) / FOOD_BUDGET_PER_TICK;
}
