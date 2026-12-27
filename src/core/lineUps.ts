import type { Random } from "./random";
import { PLAIN_CARNIVORE_SEED, PLAIN_HERBIVORE_SEED, SPECIES_PALETTE } from "./tunables";
import type { SpeciesDefinition } from "./world";

/**
 * A plain Line-up: one Species from each Plain Seed, herbivore first, named and coloured from the
 * palette by `random`, never repeating. Starting counts are left to the Landscape, which sets them
 * from the Food Budget.
 */
export function plainLineUp(random: Random): SpeciesDefinition[] {
  const palette = [...SPECIES_PALETTE];
  return [PLAIN_HERBIVORE_SEED, PLAIN_CARNIVORE_SEED].map((seed) => {
    const colouring = palette.splice(Math.floor(random() * palette.length), 1)[0];
    if (!colouring) throw new Error("A line-up has more Species than the palette has colours");
    return { ...colouring, seed };
  });
}
