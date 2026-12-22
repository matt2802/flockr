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
  /**
   * True for a measure that stays small while its mechanism is in play, such as the share of Boids
   * that are generalists, which the Diet curve punishes. It is reported but never flagged: another
   * measure of the mechanism shows it acting.
   */
  readonly smallWhenInPlay?: boolean;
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

// A reading is near zero below the least activity that counts as a mechanism acting at all, which
// depends on its kind of unit:
// - A share ("% Boids", "% capacity") is near zero below one percent: one Boid, Boid-tick or unit
//   of capacity in a hundred. The Gut sat at 0.5% fill until it was noticed by eye (#51), so a
//   share must clear a whole percent, not a fraction of one.
// - A count of events ("per minute", "per run") is near zero below one: a mechanism that acts less
//   than once a minute among hundreds of Boids, or a run with no Speciation.
// - An amount, such as mean Mass, is near zero below a tenth of its unit. Amounts sit far above it;
//   they are checked so that a run with nothing to measure is caught.
// A measure is flagged only if it is near zero in every run: one that clears its threshold in any
// run, such as Speciations, which a few seeds never have, shows its mechanism can act in the
// default World, and which seeds it acts in is chance, not balance.
const NEAR_ZERO = { share: 1, events: 1, amount: 0.1 };

/** The reading below which a measure in `unit` is near zero. */
function nearZeroFor(unit: string): number {
  if (unit.startsWith("%")) return NEAR_ZERO.share;
  if (unit.startsWith("per ")) return NEAR_ZERO.events;
  return NEAR_ZERO.amount;
}

/**
 * Every activity measure that stays near zero, or has nothing to measure, in every run: a measure
 * of a mechanism not in play.
 */
export function findInertMeasures(measures: readonly ActivityMeasure[]): ActivityMeasure[] {
  return measures.filter(({ unit, readings, smallWhenInPlay }) => {
    if (smallWhenInPlay) return false;
    // With nothing to measure, lowest and highest are NaN, so neither is far enough from zero.
    const { lowest, highest } = summarise(readings);
    const nearZero = nearZeroFor(unit);
    const inPlay = Math.abs(lowest) >= nearZero || Math.abs(highest) >= nearZero;
    return !inPlay;
  });
}
