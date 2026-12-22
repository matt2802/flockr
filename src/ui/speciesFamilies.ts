import type { SpeciesSnapshot } from "../core";

/** A Species in the Species list, nested `depth` levels under the Species it split from. */
export interface FamilyRow {
  readonly species: SpeciesSnapshot;
  readonly depth: number;
}

/**
 * The `shown` Species in Species Family order: each one followed by the Species that split from
 * it, nested one level deeper. A Species whose parent isn't shown, say because the parent is
 * Extinct and listed elsewhere, nests under its nearest shown ancestor in its Species Family
 * instead, or heads a list of its own.
 */
export function familyRows(
  shown: readonly SpeciesSnapshot[],
  all: readonly SpeciesSnapshot[],
): FamilyRow[] {
  const shownIds = new Set(shown.map((entry) => entry.id));
  const parentIds = new Map(all.map((entry) => [entry.id, entry.parentSpeciesId]));
  const children = new Map<number | null, SpeciesSnapshot[]>();
  for (const entry of shown) {
    let ancestorId = entry.parentSpeciesId;
    while (ancestorId !== null && !shownIds.has(ancestorId)) {
      ancestorId = parentIds.get(ancestorId) ?? null;
    }
    const siblings = children.get(ancestorId) ?? [];
    siblings.push(entry);
    children.set(ancestorId, siblings);
  }
  const rows: FamilyRow[] = [];
  // A Species is always added after the one it split from, so families have no cycles.
  const addFamily = (parentId: number | null, depth: number): void => {
    for (const child of children.get(parentId) ?? []) {
      rows.push({ species: child, depth });
      addFamily(child.id, depth + 1);
    }
  };
  addFamily(null, 0);
  return rows;
}
