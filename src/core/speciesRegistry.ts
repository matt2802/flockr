import { genomeOf, type BoidBuffers } from "./boids";
import { constrainGenome, TRAIT_COUNT, type Genome } from "./genome";
import type { Random } from "./random";
import {
  averageSpeciesTraits,
  createSpeciesAverages,
  divergenceOf,
  foundingColour,
  foundingName,
} from "./speciation";
import type { TickSpecies } from "./tick";
import { DEFAULT_SEED, MAX_LIVING_SPECIES } from "./tunables";

/** A Species as the World knows it, by its id in the registry. */
export interface SpeciesRecord {
  readonly name: string;
  readonly colour: string;
  readonly seed: Genome;
  /** The Species it split from by Speciation, or null if it was created. */
  readonly parentSpeciesId: number | null;
  /** The tick it was created or founded on. */
  readonly foundedTick: number;
  /**
   * The root Species of its Species Family: the created Species it was founded from by Speciation,
   * directly or through others, or itself if it was created. Species founded in the family are
   * named after it.
   */
  readonly rootSpeciesId: number;
}

/** What the user chooses for a new Species. */
export interface SpeciesCreation {
  readonly name: string;
  readonly colour: string;
  /** Traits it leaves out, or all of them when it is missing, come from the default Seed. */
  readonly seed?: Partial<Genome>;
}

/** What the registry reads from the World it belongs to, which may change between Ticks. */
export interface SpeciesRegistryWorld {
  readonly boids: BoidBuffers;
  readonly random: Random;
  /** The tick now running, or about to run. */
  readonly tick: () => number;
  readonly speciationThreshold: () => number;
}

/**
 * The World's Species: the list of them, by id, with their Species Families, populations,
 * Extinction and population history, and founding by Speciation with its rules (ADR 0004). It keeps
 * each Species' population itself: the World tells it of every Boid it adds or removes, and a Tick
 * shows it every Reproduction and every Death.
 */
export interface SpeciesRegistry extends TickSpecies {
  /** Every Species the World has had, by id, Extinct ones included. */
  readonly species: readonly SpeciesRecord[];
  /**
   * Ticks between population samples. It doubles whenever the histories grow long, so they always
   * span the whole run in a bounded number of samples.
   */
  readonly populationSampleIntervalTicks: number;
  has(speciesId: number): boolean;
  /** Species `speciesId`'s Seed, or the default Seed if the World lacks it. */
  seedOf(speciesId: number): Genome;
  /** Adds a Species the user made, with the next free id, as of the current tick. */
  add(creation: SpeciesCreation): void;
  /** Told of every Boid the World adds, other than a Child, so that its Species has lived. */
  boidAdded(speciesId: number): void;
  /** Told of every Boid the World removes other than by Death, such as with the remove brush. */
  boidRemoved(speciesId: number): void;
  /** How many living Boids Species `speciesId` has. */
  populationOf(speciesId: number): number;
  /** Samples every Species' population, if a sample falls due at the current tick. */
  samplePopulations(): void;
  /**
   * Whether Species `speciesId` is Extinct: it has had Boids and has none left. One never yet
   * Spawned isn't.
   */
  isExtinct(speciesId: number): boolean;
  /**
   * Species `speciesId`'s population at the samples since it was created or founded. It is frozen
   * and reused until the next sample.
   */
  populationHistoryOf(speciesId: number): readonly number[];
}

// Half a second at normal speed: fine enough to show a boom or crash.
const INITIAL_POPULATION_SAMPLE_INTERVAL_TICKS = 30;
// Past this many samples the history halves its resolution, so long runs stay cheap to snapshot.
const MAX_POPULATION_SAMPLES = 600;

/** What the registry keeps with each record, which only it reads or changes. */
interface Entry extends SpeciesRecord {
  /** Whether it has ever had a Boid, which tells an Extinct Species from one not yet Spawned. */
  hasLived: boolean;
  /** How many living Boids it has. */
  population: number;
  /** Its population at every sample since it was created or founded; see `populationSampleCount`. */
  readonly populationHistory: number[];
  /** A frozen copy of `populationHistory` for snapshots, made when one asks after a new sample. */
  populationHistoryView: readonly number[] | undefined;
}

/** A registry of the Species `creations`, given ids 0, 1, 2… in order, as of the current tick. */
export function createSpeciesRegistry(
  creations: readonly SpeciesCreation[],
  world: SpeciesRegistryWorld,
): SpeciesRegistry {
  const { boids, random } = world;
  const entries: Entry[] = creations.map((creation, id) =>
    createdEntry(creation, id, world.tick()),
  );
  const averages = createSpeciesAverages(entries.length);
  // How many Species have living Boids, kept as their populations rise from and fall to 0.
  let livingSpecies = 0;
  let populationSampleIntervalTicks = INITIAL_POPULATION_SAMPLE_INTERVAL_TICKS;
  // Population samples taken so far, at ticks 0, I, 2I… Every Species' history ends at the latest.
  let populationSampleCount = 0;

  /** Counts a Boid into Species `id`'s population. */
  function countIn(id: number): void {
    const entry = entries[id];
    if (!entry) return;
    entry.population++;
    if (entry.population === 1) livingSpecies++;
  }

  /** Counts a Boid out of Species `id`'s population. */
  function countOut(id: number): void {
    const entry = entries[id];
    if (!entry || entry.population === 0) return;
    entry.population--;
    if (entry.population === 0) livingSpecies--;
  }

  /** Shown every Child: it may found or join a Species by Speciation, then is counted into its own. */
  function speciate(parent: number, child: number): void {
    foundOrJoin(parent, child);
    countIn(boids.species[child] ?? 0);
  }

  /**
   * Speciation (ADR 0004): the Child founds a new Species if both it and its parent have diverged
   * past the threshold from their Species' average Traits this tick, unless the World already has
   * its most living Species. If an earlier Child of the same parent founded a Species that still
   * lives, the Child joins it instead, so a divergent parent founds one Species, not one per Child.
   * The parent's own record of the Species its Child founded lives with the Boids, since only they
   * keep track of a Boid as the buffers are compacted.
   */
  function foundOrJoin(parent: number, child: number): void {
    const threshold = world.speciationThreshold();
    const speciesId = boids.species[parent] ?? 0;
    const { traits } = boids;
    if (divergenceOf(traits, child * TRAIT_COUNT, averages, speciesId) <= threshold) return;
    if (divergenceOf(traits, parent * TRAIT_COUNT, averages, speciesId) <= threshold) return;
    const sibling = boids.foundedSpeciesId[parent] ?? -1;
    if (sibling >= 0 && (entries[sibling]?.population ?? 0) > 0) {
      boids.species[child] = sibling;
      return;
    }
    if (livingSpecies >= MAX_LIVING_SPECIES) return;
    const parentEntry = entries[speciesId];
    if (!parentEntry) return;
    const rootName = entries[parentEntry.rootSpeciesId]?.name ?? parentEntry.name;
    const id = entries.length;
    entries.push({
      name: foundingName(rootName, (name) => entries.some((entry) => entry.name === name)),
      colour: foundingColour(parentEntry.colour, random),
      seed: genomeOf(boids, child),
      parentSpeciesId: speciesId,
      foundedTick: world.tick(),
      rootSpeciesId: parentEntry.rootSpeciesId,
      hasLived: true,
      population: 0,
      populationHistory: [],
      populationHistoryView: undefined,
    });
    boids.species[child] = id;
    boids.foundedSpeciesId[parent] = id;
  }

  function has(speciesId: number): boolean {
    return Number.isInteger(speciesId) && speciesId >= 0 && speciesId < entries.length;
  }

  function samplePopulations(): void {
    if (world.tick() % populationSampleIntervalTicks !== 0) return;
    for (const entry of entries) {
      entry.populationHistory.push(entry.population);
      entry.populationHistoryView = undefined;
    }
    populationSampleCount++;
    if (populationSampleCount <= MAX_POPULATION_SAMPLES) return;
    // Keep the samples at even multiples of the interval, then sample half as often. A Species
    // created after tick 0 starts partway through, so its first sample's place in the run decides
    // which of its samples are the even ones.
    for (const { populationHistory } of entries) {
      const firstSample = populationSampleCount - populationHistory.length;
      let kept = 0;
      for (let k = firstSample % 2; k < populationHistory.length; k += 2) {
        populationHistory[kept++] = populationHistory[k] ?? 0;
      }
      populationHistory.length = kept;
    }
    populationSampleCount = Math.ceil(populationSampleCount / 2);
    populationSampleIntervalTicks *= 2;
  }

  return {
    species: entries,
    get populationSampleIntervalTicks() {
      return populationSampleIntervalTicks;
    },
    averageTraits: () => averageSpeciesTraits(averages, boids, entries.length),
    speciate,
    died: countOut,
    has,
    seedOf: (speciesId) => entries[speciesId]?.seed ?? DEFAULT_SEED,
    add(creation) {
      entries.push(createdEntry(creation, entries.length, world.tick()));
    },
    boidAdded(speciesId) {
      const entry = entries[speciesId];
      if (entry) entry.hasLived = true;
      countIn(speciesId);
    },
    boidRemoved: countOut,
    populationOf: (speciesId) => entries[speciesId]?.population ?? 0,
    samplePopulations,
    isExtinct(speciesId) {
      const entry = entries[speciesId];
      return entry !== undefined && entry.hasLived && entry.population === 0;
    },
    populationHistoryOf(speciesId) {
      const entry = entries[speciesId];
      if (!entry) return [];
      entry.populationHistoryView ??= Object.freeze([...entry.populationHistory]);
      return entry.populationHistoryView;
    },
  };
}

/** A Species the user created, or the World started with, as Species `id` from `tick` on. */
function createdEntry({ name, colour, seed }: SpeciesCreation, id: number, tick: number): Entry {
  return {
    name,
    colour,
    seed: Object.freeze(constrainGenome(seed ?? {})),
    parentSpeciesId: null,
    foundedTick: tick,
    rootSpeciesId: id,
    hasLived: false,
    population: 0,
    populationHistory: [],
    populationHistoryView: undefined,
  };
}
