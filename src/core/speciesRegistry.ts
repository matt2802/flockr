import { genomeOf, type BoidBuffers } from "./boids";
import { constrainGenome, type Genome } from "./genome";
import type { Random } from "./random";
import { createSplitCheck, findSplit, foundingColour } from "./speciation";
import { foundingName } from "./speciesNames";
import type { TickSpecies } from "./tick";
import {
  DEFAULT_SEED,
  FOUNDING_MINIMUM,
  MAX_LIVING_SPECIES,
  SPECIATION_CHECK_TICKS,
  SPECIATION_PAUSE_TICKS,
} from "./tunables";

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
  /** How many Boids it was founded with by a split; null for a created Species. */
  readonly foundingPopulation: number | null;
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
 * Extinction and population history, and founding by Speciation with its rules (ADR 0012). It keeps
 * each Species' population itself: the World tells it of every Boid it adds or removes, and a Tick
 * tells it of every Child and every Death.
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
  /** The tick it last split on, as parent or new Species, for the Speciation pause. */
  lastSplitTick: number;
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
  const splitCheck = createSplitCheck();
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

  /**
   * The split check (ADR 0012), when one falls due this Tick: each Species with Boids enough and
   * past its Speciation pause, in id order, is divided into its two most distinct groups, and the
   * smaller becomes a new Species if they are far enough apart, distinct, and it holds the founding
   * minimum. Skipped while the World has its most living Species, checked before each split, so
   * the lower id splits first.
   */
  function checkForSplits(): void {
    const tick = world.tick();
    if ((tick + 1) % SPECIATION_CHECK_TICKS !== 0) return;
    // Species founded during this check aren't checked until the next.
    const speciesCount = entries.length;
    for (let id = 0; id < speciesCount; id++) {
      const entry = entries[id];
      if (!entry) continue;
      if (entry.population < 2 * FOUNDING_MINIMUM.boids) continue;
      if (tick - entry.lastSplitTick < SPECIATION_PAUSE_TICKS) continue;
      if (livingSpecies >= MAX_LIVING_SPECIES) return;
      if (!findSplit(splitCheck, boids, id)) continue;
      if (splitCheck.divergence <= world.speciationThreshold() || !splitCheck.distinct) continue;
      const minimum = Math.max(
        FOUNDING_MINIMUM.boids,
        Math.ceil(FOUNDING_MINIMUM.share * entry.population),
      );
      if (splitCheck.smallerCount < minimum) continue;
      split(id, entry, tick);
    }
  }

  /** Founds a new Species from the smaller group the split check found in Species `parentId`. */
  function split(parentId: number, parent: Entry, tick: number): void {
    const rootName = entries[parent.rootSpeciesId]?.name ?? parent.name;
    const id = entries.length;
    const { inSmaller } = splitCheck;
    let moved = 0;
    for (let i = 0; i < boids.count; i++) {
      if (inSmaller[i] !== 1) continue;
      boids.species[i] = id;
      moved++;
    }
    entries.push({
      name: foundingName(rootName, splitCheck.difference, (name) =>
        entries.some((entry) => entry.name === name),
      ),
      colour: foundingColour(parent.colour, random),
      seed: genomeOf(boids, splitCheck.seedBoid),
      parentSpeciesId: parentId,
      foundedTick: tick,
      rootSpeciesId: parent.rootSpeciesId,
      foundingPopulation: moved,
      hasLived: true,
      population: moved,
      populationHistory: [],
      populationHistoryView: undefined,
      lastSplitTick: tick,
    });
    parent.population -= moved;
    parent.lastSplitTick = tick;
    livingSpecies++;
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
    born: (child) => countIn(boids.species[child] ?? 0),
    checkForSplits,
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
    foundingPopulation: null,
    hasLived: false,
    population: 0,
    populationHistory: [],
    populationHistoryView: undefined,
    lastSplitTick: Number.NEGATIVE_INFINITY,
  };
}
