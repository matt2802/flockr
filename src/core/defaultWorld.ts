import type { FoodPatch } from "./food";
import { MASS_1_MOUTHFUL } from "./mass";
import type { InitialConditions } from "./world";

// The default World's own balance numbers: its Seeds and its Food Patches. They sit apart from
// tunables.ts only because its Food richness is counted in a Mass 1 Boid's Mouthfuls, which the
// Mass laws work out from the tunables, so tunables.ts can't import them without a cycle.

/** A rich "bush" Patch's Food, in a Mass 1 Boid's Mouthfuls: a meal a big Boid stands at. */
const BUSH_RICHNESS = 10 * MASS_1_MOUTHFUL;

/** A poor Patch's Food, in a Mass 1 Boid's Mouthfuls: a crumb, a Mouthful for a small Boid. */
const CRUMB_RICHNESS = 0.5 * MASS_1_MOUTHFUL;

/**
 * The Food Patches the default World opens with, full of Food so there is something to graze, in
 * World units of a 1600 × 900 World. A mix of Food richness (ADR 0005): two large, rich bushes in the
 * middle, which hold most of the Food's Energy and suit big Boids that stand and eat, and eight
 * small, poor Patches of crumbs scattered round the edges, which reward fast searchers.
 */
const DEFAULT_FOOD_PATCHES: readonly FoodPatch[] = [
  { x: 500, y: 450, radius: 190, richness: BUSH_RICHNESS },
  { x: 1100, y: 450, radius: 190, richness: BUSH_RICHNESS },
  { x: 150, y: 150, radius: 60, richness: CRUMB_RICHNESS },
  { x: 800, y: 120, radius: 60, richness: CRUMB_RICHNESS },
  { x: 1450, y: 150, radius: 60, richness: CRUMB_RICHNESS },
  { x: 150, y: 750, radius: 60, richness: CRUMB_RICHNESS },
  { x: 800, y: 780, radius: 60, richness: CRUMB_RICHNESS },
  { x: 1450, y: 750, radius: 60, richness: CRUMB_RICHNESS },
  { x: 150, y: 450, radius: 50, richness: CRUMB_RICHNESS },
  { x: 1450, y: 450, radius: 50, richness: CRUMB_RICHNESS },
];

/**
 * The World that opens with the page, everything but its Random Seed: herbivores grazing the
 * default Food Patches, and a few carnivores that hunt them. Tuned with `npm run balance` at the
 * default Mutation rate so that both last at least ten minutes at normal speed, and the Food
 * regrowth rate raises or lowers the population. Each Seed starts near where its Traits settle, so
 * the opening minutes aren't a rush away from it. Hunting is the carnivores' Attitudes responding to
 * Cues, never their Species.
 */
export const DEFAULT_WORLD: Omit<InitialConditions, "randomSeed"> = {
  width: 1600,
  height: 900,
  species: [
    {
      name: "Coral",
      colour: "#ff8a7a",
      boidCount: 300,
      seed: {
        // Some Toughness from the start, so that its first units count against Bites (ADR 0006),
        // and a little Bite to Bite back with: about where both settle under the carnivores.
        toughness: 1,
        bite: 0.4,
        // Sight all the way round, as prey animals have, so a hunter can't creep up from behind.
        // The Sight area cap allows it at the default range.
        sightConeWidthRadians: 2 * Math.PI,
        // Flees anything that looks carnivorous.
        dietAttitude: -4,
      },
    },
    {
      name: "Blue",
      colour: "#7fd4ff",
      boidCount: 40,
      seed: {
        diet: 1,
        // Bigger than a herbivore, so its size Attitude makes it chase them.
        size: 5,
        toughness: 0.5,
        // Only a little faster than a herbivore: much faster and it eats them all, slower and it
        // starves. The most sensitive number in the default World.
        speed: 1.8,
        bite: 2,
        // Sees far in a narrow cone, as hunters do, within the same Sight area cap.
        sightRange: 100,
        sightConeWidthRadians: Math.PI / 2,
        // Chases what is smaller than itself, and what is running away from it.
        sizeAttitude: -4,
        approachAttitude: -1,
        // Gets no Energy from Food, so it ignores it, and scavenges the Carcasses of its prey.
        foodAttitude: 0,
        carcassAttitude: 1,
      },
    },
  ],
  foodPatches: DEFAULT_FOOD_PATCHES,
};
