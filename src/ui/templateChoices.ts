import { TEMPLATES, type TemplateChoice } from "../core";

/** A Template the new-Species form offers, with what it calls it. */
export interface TemplateOption {
  readonly choice: TemplateChoice;
  readonly label: string;
}

/** What the new-Species form offers to draw a new Species' Seed from: either kind, then each Template. */
export const TEMPLATE_CHOICES: readonly TemplateOption[] = [
  { choice: "randomHerbivore", label: "Random herbivore" },
  { choice: "randomCarnivore", label: "Random carnivore" },
  ...TEMPLATES.map(({ name }) => ({ choice: name, label: name[0]?.toUpperCase() + name.slice(1) })),
];

/** What the form starts on. */
export const DEFAULT_TEMPLATE_CHOICE: TemplateChoice = "randomHerbivore";
