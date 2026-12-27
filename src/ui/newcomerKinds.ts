import type { NewcomerKind } from "../core";

/** A kind of Newcomer the new-Species form offers, with what it calls it. */
export interface NewcomerKindOption {
  readonly kind: NewcomerKind;
  readonly label: string;
}

/** What the new-Species form offers to draw a new Species' Seed near: either Plain Seed. */
export const NEWCOMER_KINDS: readonly NewcomerKindOption[] = [
  { kind: "herbivore", label: "Random herbivore" },
  { kind: "carnivore", label: "Random carnivore" },
];

/** What the form starts on. */
export const DEFAULT_NEWCOMER_KIND: NewcomerKind = "herbivore";
