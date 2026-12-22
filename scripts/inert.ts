// The balance harness's check for mechanisms not in play, apart from its printing so that it can be
// tested. A mechanism can be built and tested and still do nothing in the default World (Energy
// Capacity binds on no Boid-ticks at all), so each activity measure the harness reports is checked,
// not read by eye.

/** One activity measure of a mechanism, as each run of the harness read it. */
export interface ActivityMeasure {
  readonly mechanism: string;
  readonly measure: string;
  readonly unit: string;
  /** Its reading in each run: NaN where a run had nothing to measure, such as no carnivores. */
  readonly runs: readonly number[];
}

/** An activity measure that stayed near zero in every run: its mechanism isn't in play. */
export interface InertMechanism {
  readonly mechanism: string;
  readonly measure: string;
  readonly unit: string;
  /** Its mean and highest reading over the runs that had something to measure, or NaN if none. */
  readonly mean: number;
  readonly highest: number;
}

// A reading is near zero below a tenth of its unit. The harness reports each measure in a unit of
// which one is a small but real amount of activity (1% of Boid-ticks or of Boids, one event a
// minute, one Speciation a run), so a tenth of one is a mechanism that has as good as never acted.
// It sits well below the sparsest measure that still shows a mechanism working, the share of Boids
// that are generalists, which the Diet curve keeps small on purpose. Measures of an amount, such as
// mean Mass, never come near it; they are checked so that a run with nothing to measure is caught.
const NEAR_ZERO = 0.1;

/**
 * Every activity measure that stays near zero, or has nothing to measure, in every run. A measure
 * that leaves zero in any run, such as Speciations in a few seeds, shows its mechanism is in play.
 */
export function findInertMechanisms(measures: readonly ActivityMeasure[]): InertMechanism[] {
  const inert: InertMechanism[] = [];
  for (const { mechanism, measure, unit, runs } of measures) {
    const readings = runs.filter(Number.isFinite);
    if (readings.some((reading) => Math.abs(reading) >= NEAR_ZERO)) continue;
    const mean =
      readings.length === 0 ? NaN : readings.reduce((a, b) => a + b, 0) / readings.length;
    const highest = readings.length === 0 ? NaN : Math.max(...readings);
    inert.push({ mechanism, measure, unit, mean, highest });
  }
  return inert;
}
