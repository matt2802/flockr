import { constrainGenome, spreadGenome, type Genome, type TraitShares } from "./genome";
import type { Random } from "./random";
import { CARNIVORE_DIET_THRESHOLD, TEMPLATES } from "./tunables";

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
  /** How far a draw varies each Trait from the centre, as a share of the Trait's range. */
  readonly jitter: TraitShares;
}

/** A fresh Seed drawn from `template`, within Trait bounds. */
export function seedFrom(template: Template, random: Random): Genome {
  return spreadGenome(constrainGenome(template.centre), template.jitter, random);
}

/** The Template called `name`. */
export function templateNamed(name: TemplateName): Template {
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
    (template) => constrainGenome(template.centre).diet > CARNIVORE_DIET_THRESHOLD === carnivorous,
  );
  const template = kind[Math.floor(random() * kind.length)];
  if (!template) throw new Error(`No Template fits ${choice}`);
  return template;
}
