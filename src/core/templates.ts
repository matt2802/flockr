import {
  constrainGenome,
  isCarnivore,
  jitterGenome,
  TRAIT_NAMES,
  type Genome,
  type TraitName,
  type TraitShares,
} from "./genome";
import type { Random } from "./random";
import { TEMPLATES } from "./tunables";

/** The Templates there are, by name. */
export type TemplateName = "grazer" | "darter" | "hunter" | "scavenger";

/**
 * A recipe for Seeds: a central Seed and how far each draw varies each Trait around it, so that
 * no two Seeds drawn from it are alike.
 */
export interface Template {
  readonly name: TemplateName;
  /** The Seed draws vary around; the Traits it leaves out come from the default Seed. */
  readonly centre: Partial<Genome>;
  /**
   * How far a draw varies every Trait from the centre, as a share of the Trait's range, but those
   * every draw leaves as the centre has them.
   */
  readonly jitter: number;
}

/**
 * The Traits every draw leaves as the centre has them: the Thicket Attitude, which every Seed
 * starts at 0, so that evolution rather than the draw finds whether to seek Thicket out or keep
 * out of it. Its Boids still start with a Spread around it, and it mutates like any Attitude.
 */
const UNVARIED_TRAITS = ["thicketAttitude"] as const satisfies readonly TraitName[];

/** A fresh Seed drawn from `template`, within Trait bounds. */
export function seedFrom(template: Template, random: Random): Genome {
  return jitterGenome(constrainGenome(template.centre), sharesOf(template.jitter), random);
}

/** `jitter` for every Trait a draw varies, and none for the rest. */
function sharesOf(jitter: number): TraitShares {
  const shares: Partial<Record<TraitName, number>> = {};
  for (const name of TRAIT_NAMES) shares[name] = jitter;
  for (const name of UNVARIED_TRAITS) shares[name] = 0;
  return shares;
}

/** The Template called `name`. */
function templateNamed(name: TemplateName): Template {
  const template = TEMPLATES.find((candidate) => candidate.name === name);
  if (!template) throw new Error(`No Template is called ${name}`);
  return template;
}

/**
 * What the user picks a new Species' Template by: a Template by name, or any herbivore or any
 * carnivore Template, drawn evenly.
 */
export type TemplateChoice = TemplateName | "randomHerbivore" | "randomCarnivore";

/** The Template `choice` names, drawing one evenly from its kind if it names a kind. */
export function templateChosen(choice: TemplateChoice, random: Random): Template {
  if (choice !== "randomHerbivore" && choice !== "randomCarnivore") return templateNamed(choice);
  const carnivorous = choice === "randomCarnivore";
  const kind = TEMPLATES.filter(
    (template) => isCarnivore(constrainGenome(template.centre).diet) === carnivorous,
  );
  const template = kind[Math.floor(random() * kind.length)];
  if (!template) throw new Error(`No Template fits ${choice}`);
  return template;
}
