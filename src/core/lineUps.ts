import { wholeBetween, type Random, type Range } from "./random";
import { NO_LIVING_BOIDS, newSpeciesSeed } from "./acclimatise";
import type { TemplateName } from "./templates";
import { SPECIES_PALETTE } from "./tunables";
import type { SpeciesDefinition } from "./world";

/**
 * How likely a line-up is to draw each Template, as odds against the others': a Template left out
 * is never drawn.
 */
export type TemplateOdds = Partial<Record<TemplateName, number>>;

/**
 * How a Landscape draws its line-up from Templates: some herbivore Species, one carnivore Species,
 * and sometimes a scavenger, each with a fresh Seed. The odds are how a Landscape favours the
 * Templates its Food and Obstacles suit, never which Species may live there.
 */
export interface LineUpRecipe {
  /** How many herbivore Species the World starts with. */
  readonly herbivoreSpecies: Range;
  /** The Templates each herbivore Species is drawn from. */
  readonly herbivoreTemplates: TemplateOdds;
  /** The Templates the carnivore Species is drawn from. */
  readonly carnivoreTemplates: TemplateOdds;
  /** The chance the World also starts with a scavenger Species. */
  readonly scavengerChance: number;
}

/**
 * A line-up drawn from `recipe`: herbivores first, then the carnivore, then any scavenger, each
 * named and coloured from the palette, never repeating one in a World. Starting counts are left to
 * the Landscape, which sets them from the Food Budget.
 */
export function lineUpFrom(recipe: LineUpRecipe, random: Random): SpeciesDefinition[] {
  const templates: TemplateName[] = [];
  const herbivoreSpecies = wholeBetween(random, recipe.herbivoreSpecies);
  for (let s = 0; s < herbivoreSpecies; s++) {
    templates.push(pickTemplate(recipe.herbivoreTemplates, random));
  }
  templates.push(pickTemplate(recipe.carnivoreTemplates, random));
  if (random() < recipe.scavengerChance) templates.push("scavenger");

  const palette = [...SPECIES_PALETTE];
  return templates.map((name) => {
    const colouring = palette.splice(Math.floor(random() * palette.length), 1)[0];
    if (!colouring) throw new Error("A line-up has more Species than the palette has colours");
    // Drawn as a new Species' Seed is, though with no Boid living yet acclimatising leaves it be.
    return { ...colouring, seed: newSpeciesSeed(name, NO_LIVING_BOIDS, random) };
  });
}

/** A Template drawn from `odds`, each as likely as its odds against the others'. */
function pickTemplate(odds: TemplateOdds, random: Random): TemplateName {
  const entries = Object.entries(odds) as [TemplateName, number][];
  const total = entries.reduce((sum, [, chance]) => sum + chance, 0);
  let left = random() * total;
  for (const [name, chance] of entries) {
    left -= chance;
    if (left < 0) return name;
  }
  const last = entries.at(-1);
  if (!last) throw new Error("A line-up needs a Template to draw from");
  return last[0];
}
