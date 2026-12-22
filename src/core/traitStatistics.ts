import { growFloat64, growInt32 } from "./buffers";
import { TRAIT_COUNT, TRAIT_NAMES, type Genome } from "./genome";
import { DEFAULT_SEED } from "./tunables";

/**
 * What a Species' living Boids average of the quantities Mass sets and of how whole and how full
 * they are. Each is averaged over the Boids, not worked out from the average Traits, since Mass
 * grows faster than size.
 */
export interface SpeciesAverages {
  readonly mass: number;
  readonly health: number;
  readonly healthFraction: number;
  readonly energyCapacity: number;
  readonly gutFill: number;
}

// The quantities in `SpeciesAverages`, in the order `gatherAverages` lays them out.
const AVERAGE_COUNT = 5;

/**
 * Each Species' average and Spread of every Trait, and its `SpeciesAverages`, gathered one Boid at
 * a time for a snapshot. The buffers are kept from one snapshot to the next, since the renderer
 * takes one every display frame.
 *
 * The Traits use Welford's running method rather than totals and totals of squares: a Species
 * whose Boids all share one Genome then gets a Spread of exactly 0, not rounding noise. The
 * `SpeciesAverages` have no Spread, so plain totals do.
 */
export interface TraitStatistics {
  /** Boids gathered so far, per Species. */
  boidCounts: Int32Array;
  /** Running average of each Trait, `speciesId * TRAIT_COUNT + trait`. */
  means: Float64Array;
  /** Running sum of squared differences from the average, laid out like `means`. */
  squaredDeviations: Float64Array;
  /** Totals of each `SpeciesAverages` quantity, `speciesId * AVERAGE_COUNT + quantity`. */
  totals: Float64Array;
}

export function createTraitStatistics(): TraitStatistics {
  return {
    boidCounts: new Int32Array(0),
    means: new Float64Array(0),
    squaredDeviations: new Float64Array(0),
    totals: new Float64Array(0),
  };
}

/** Empties the statistics for a World of `speciesCount` Species, growing the buffers if needed. */
export function resetTraitStatistics(statistics: TraitStatistics, speciesCount: number): void {
  if (statistics.boidCounts.length < speciesCount) {
    const capacity = Math.max(speciesCount, statistics.boidCounts.length * 2);
    statistics.boidCounts = growInt32(statistics.boidCounts, capacity);
    statistics.means = growFloat64(statistics.means, capacity * TRAIT_COUNT);
    statistics.squaredDeviations = growFloat64(
      statistics.squaredDeviations,
      capacity * TRAIT_COUNT,
    );
    statistics.totals = growFloat64(statistics.totals, capacity * AVERAGE_COUNT);
  }
  statistics.boidCounts.fill(0, 0, speciesCount);
  statistics.means.fill(0, 0, speciesCount * TRAIT_COUNT);
  statistics.squaredDeviations.fill(0, 0, speciesCount * TRAIT_COUNT);
  statistics.totals.fill(0, 0, speciesCount * AVERAGE_COUNT);
}

/** Gathers one Boid of `speciesId`, whose Traits start at `offset` in `traits`. */
export function gatherTraits(
  statistics: TraitStatistics,
  speciesId: number,
  traits: Float64Array,
  offset: number,
): void {
  const { boidCounts, means, squaredDeviations } = statistics;
  const count = (boidCounts[speciesId] ?? 0) + 1;
  boidCounts[speciesId] = count;
  const base = speciesId * TRAIT_COUNT;
  for (let t = 0; t < TRAIT_COUNT; t++) {
    const value = traits[offset + t] ?? 0;
    const mean = means[base + t] ?? 0;
    const nextMean = mean + (value - mean) / count;
    means[base + t] = nextMean;
    squaredDeviations[base + t] =
      (squaredDeviations[base + t] ?? 0) + (value - mean) * (value - nextMean);
  }
}

/**
 * Adds one Boid of `speciesId` to its Species' `SpeciesAverages`. Call it for the same Boids as
 * `gatherTraits`, which counts them.
 */
export function gatherAverages(
  statistics: TraitStatistics,
  speciesId: number,
  mass: number,
  health: number,
  healthFraction: number,
  energyCapacity: number,
  gutFill: number,
): void {
  const { totals } = statistics;
  const base = speciesId * AVERAGE_COUNT;
  totals[base] = (totals[base] ?? 0) + mass;
  totals[base + 1] = (totals[base + 1] ?? 0) + health;
  totals[base + 2] = (totals[base + 2] ?? 0) + healthFraction;
  totals[base + 3] = (totals[base + 3] ?? 0) + energyCapacity;
  totals[base + 4] = (totals[base + 4] ?? 0) + gutFill;
}

/** The `SpeciesAverages` of the gathered Boids of `speciesId`; null when there were none. */
export function speciesAveragesOf(
  statistics: TraitStatistics,
  speciesId: number,
): SpeciesAverages | null {
  const count = statistics.boidCounts[speciesId] ?? 0;
  if (count === 0) return null;
  const { totals } = statistics;
  const base = speciesId * AVERAGE_COUNT;
  return {
    mass: (totals[base] ?? 0) / count,
    health: (totals[base + 1] ?? 0) / count,
    healthFraction: (totals[base + 2] ?? 0) / count,
    energyCapacity: (totals[base + 3] ?? 0) / count,
    gutFill: (totals[base + 4] ?? 0) / count,
  };
}

/** Each Trait averaged over the gathered Boids of `speciesId`; null when there were none. */
export function averageTraitsOf(statistics: TraitStatistics, speciesId: number): Genome | null {
  const count = statistics.boidCounts[speciesId] ?? 0;
  if (count === 0) return null;
  const genome = { ...DEFAULT_SEED };
  const base = speciesId * TRAIT_COUNT;
  for (let t = 0; t < TRAIT_COUNT; t++) {
    const name = TRAIT_NAMES[t];
    if (name !== undefined) genome[name] = statistics.means[base + t] ?? 0;
  }
  return genome;
}

/**
 * Each Trait's Spread (standard deviation) over the gathered Boids of `speciesId`; null when there
 * were none.
 */
export function traitSpreadOf(statistics: TraitStatistics, speciesId: number): Genome | null {
  const count = statistics.boidCounts[speciesId] ?? 0;
  if (count === 0) return null;
  const spread = { ...DEFAULT_SEED };
  const base = speciesId * TRAIT_COUNT;
  for (let t = 0; t < TRAIT_COUNT; t++) {
    const name = TRAIT_NAMES[t];
    if (name !== undefined) {
      spread[name] = Math.sqrt(Math.max(0, statistics.squaredDeviations[base + t] ?? 0) / count);
    }
  }
  return spread;
}
