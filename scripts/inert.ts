// The balance harness's check for mechanisms not in play, apart from its printing so that it can be
// tested. A mechanism can be built and tested and still do nothing in the default World (Energy
// Capacity has bound on as good as no Boid-ticks), so each activity measure the harness reports is
// checked, not read by eye.

/** One activity measure of a mechanism, with its reading from each run of the harness. */
export interface ActivityMeasure {
  readonly mechanism: string;
  /** What it measures, such as "kills". */
  readonly name: string;
  readonly unit: string;
  /** Its reading in each run: NaN where a run had nothing to measure, such as no carnivores. */
  readonly readings: readonly number[];
}

/** The mean, lowest and highest of some readings, leaving out NaN; all NaN if none are left. */
export interface ReadingSummary {
  readonly mean: number;
  readonly lowest: number;
  readonly highest: number;
}

export function summarise(readings: readonly number[]): ReadingSummary {
  const finite = readings.filter(Number.isFinite);
  if (finite.length === 0) return { mean: NaN, lowest: NaN, highest: NaN };
  return {
    mean: finite.reduce((a, b) => a + b, 0) / finite.length,
    lowest: Math.min(...finite),
    highest: Math.max(...finite),
  };
}

// A reading is near zero below a tenth of its unit. The harness reports each measure in a unit of
// which one is a small but real amount of activity (1% of Boid-ticks or of Boids, one event a
// minute, one Speciation a run), so a tenth of one is a mechanism that has as good as never acted.
// It sits well below the sparsest measure that still shows a mechanism working, the share of Boids
// that are generalists, which the Diet curve keeps small on purpose. Measures of an amount, such as
// mean Mass, never come near it; they are checked so that a run with nothing to measure is caught.
const NEAR_ZERO = 0.1;

/**
 * Every activity measure that stays near zero, or has nothing to measure, in every run: a measure
 * of a mechanism not in play. A measure that leaves zero in any run, such as Speciations in a few
 * seeds, shows its mechanism is in play.
 */
export function findInertMeasures(measures: readonly ActivityMeasure[]): ActivityMeasure[] {
  return measures.filter(({ readings }) => {
    // With nothing to measure, lowest and highest are NaN, so neither is far enough from zero.
    const { lowest, highest } = summarise(readings);
    const inPlay = Math.abs(lowest) >= NEAR_ZERO || Math.abs(highest) >= NEAR_ZERO;
    return !inPlay;
  });
}
