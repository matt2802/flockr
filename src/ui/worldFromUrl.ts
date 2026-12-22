import {
  LANDSCAPES,
  landscapeConditions,
  landscapeNamed,
  type InitialConditions,
  type Landscape,
  type SpeciesDefinition,
} from "../core";

// Enough headroom to check the performance target (about 2,000 Boids) without freezing the page.
const MAX_BOID_COUNT_FROM_URL = 10_000;

/** The World a page opens, and the Landscape and Random Seed that laid it out. */
export interface WorldFromUrl {
  readonly landscape: Landscape;
  readonly randomSeed: number;
  readonly conditions: InitialConditions;
}

/**
 * The World a page URL's query string asks for. `?landscape=classic&seed=123` replays one World;
 * a Landscape the URL doesn't name, or one there isn't, is picked at random, and so is a Random
 * Seed it doesn't give. `?boids=2000` starts about that many Boids, in the line-up's proportions.
 * `random` stands in for Math.random, so that tests can choose what it draws.
 */
export function worldFromUrl(search: string, random: () => number): WorldFromUrl {
  const params = new URLSearchParams(search);
  const landscape =
    landscapeNamed(params.get("landscape") ?? "") ?? randomLandscape(random) ?? noLandscapes();
  const randomSeed = integerParam(params, "seed") ?? Math.floor(random() * 2 ** 32);
  const conditions = landscapeConditions(landscape, randomSeed);
  const boids = integerParam(params, "boids");
  return {
    landscape,
    randomSeed,
    conditions:
      boids === undefined || boids < 0
        ? conditions
        : { ...conditions, species: scaledTo(conditions.species ?? [], boids) },
  };
}

function randomLandscape(random: () => number): Landscape | undefined {
  return LANDSCAPES[Math.floor(random() * LANDSCAPES.length)];
}

function noLandscapes(): never {
  throw new Error("There are no Landscapes to open a World on");
}

/** The line-up, each Species starting with its share of about `boidCount` Boids in all. */
function scaledTo(
  species: readonly SpeciesDefinition[],
  boidCount: number,
): readonly SpeciesDefinition[] {
  const wanted = Math.min(boidCount, MAX_BOID_COUNT_FROM_URL);
  const total = species.reduce((sum, s) => sum + (s.boidCount ?? 0), 0);
  if (total === 0) return species;
  return species.map((s) => ({
    ...s,
    boidCount: Math.round(((s.boidCount ?? 0) * wanted) / total),
  }));
}

/** The named query value as an integer, or undefined when it is missing or not one. */
function integerParam(params: URLSearchParams, name: string): number | undefined {
  const param = params.get(name);
  const value = param === null || param === "" ? NaN : Number(param);
  return Number.isInteger(value) ? value : undefined;
}
