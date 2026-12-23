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

/**
 * What New World lays out: a Landscape, or undefined for Random, one picked at random. Random is
 * no Landscape, so it can't be mistaken for one, whatever a Landscape is named.
 */
export type LandscapeChoice = Landscape | undefined;

/** What the Landscape picker offers: Random, then every Landscape there is. */
export const LANDSCAPE_CHOICES: readonly {
  readonly landscape: LandscapeChoice;
  readonly label: string;
}[] = [
  { landscape: undefined, label: "Random" },
  ...LANDSCAPES.map((landscape) => ({ landscape, label: landscape.label })),
];

/**
 * Where `landscape` sits in LANDSCAPE_CHOICES, which is where the Landscape picker shows it: 0 for
 * Random.
 */
export function landscapeChoiceIndex(landscape: LandscapeChoice): number {
  return Math.max(
    0,
    LANDSCAPE_CHOICES.findIndex((choice) => choice.landscape === landscape),
  );
}

/**
 * What the Landscape picker starts on when a page opens: the Landscape its URL's query string
 * names, or Random when it names none there is. From then on only the user changes it.
 */
export function landscapeChoiceOf(search: string): LandscapeChoice {
  return landscapeNamed(new URLSearchParams(search).get("landscape") ?? "");
}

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
  const landscape = landscapeChoiceOf(search) ?? randomLandscape(random) ?? noLandscapes();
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

/**
 * A fresh World to replace the one `search` replays: `landscape`, or one picked at random for
 * Random, laid out from a newly drawn Random Seed, with the running World's ?boids=.
 */
export function newWorld(
  landscape: LandscapeChoice,
  search: string,
  random: () => number,
): WorldFromUrl {
  const params = new URLSearchParams(search);
  if (landscape) params.set("landscape", landscape.name);
  else params.delete("landscape");
  params.delete("seed");
  return worldFromUrl(`?${params.toString()}`, random);
}

/**
 * The query string that replays `world`: `search` with its Landscape and Random Seed in place of
 * any it named, and everything else it held, such as ?boids=, kept.
 */
export function replaySearchOf(
  world: Pick<WorldFromUrl, "landscape" | "randomSeed">,
  search: string,
): string {
  const params = new URLSearchParams(search);
  params.delete("landscape");
  params.delete("seed");
  const replay = new URLSearchParams({
    landscape: world.landscape.name,
    seed: String(world.randomSeed),
  });
  for (const [name, value] of params) replay.append(name, value);
  return `?${replay.toString()}`;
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
