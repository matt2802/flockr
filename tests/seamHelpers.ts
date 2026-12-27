import { landscapeNamed, type Landscape, type WorldSnapshot } from "../src/core";

// Helpers the core's tests share. Each is built only on the core's seam, its public entry point,
// so the tests that use them still test through it.

/** The Landscape called `name`, failing the test that asks if there is none. */
export function landscape(name: string): Landscape {
  const found = landscapeNamed(name);
  if (!found) throw new Error(`${name} is missing from the Landscapes`);
  return found;
}

/** How many Species Families have a living Boid: each traced to the Species that founded it. */
export function livingFamilies({ species }: WorldSnapshot): number {
  const byId = new Map(species.map((entry) => [entry.id, entry]));
  const founderOf = (id: number): number => {
    const parent = byId.get(id)?.parentSpeciesId ?? null;
    return parent === null ? id : founderOf(parent);
  };
  return new Set(species.filter((entry) => entry.population > 0).map(({ id }) => founderOf(id)))
    .size;
}

/** How many Species have a living Boid. */
export function livingSpecies({ species }: WorldSnapshot): number {
  return species.filter((entry) => entry.population > 0).length;
}
