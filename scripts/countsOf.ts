// A line of the harness's reports, apart from the scripts so that it can be tested.

/** How many times each label is in `labels`, the commonest first, e.g. "grazer 3, hunter 1". */
export function countsOf(labels: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  return [...counts]
    .sort(([, a], [, b]) => b - a)
    .map(([label, count]) => `${label} ${count}`)
    .join(", ");
}
