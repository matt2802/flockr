import {
  Children,
  createElement,
  isValidElement,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  createWorld,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  type Genome,
  type SpeciesSnapshot,
} from "../core";
import type { FoodSource, SpeciesStory } from "../story";
import { SpeciesCard } from "./SpeciesCard";

const PLAIN: Genome = PLAIN_HERBIVORE_SEED;
const FAST_AND_FRAGILE: Genome = {
  ...PLAIN,
  sprintRating: 16.4,
  biteRating: 15,
  toughnessRating: 5,
};

const NAMES = ["Swift Skimmer", "Stout Marrow", "Quill", "Pipit", "Thrum", "Tansy"];

/** Species as a World shows them before any has had a Boid, their ids their places in NAMES. */
function createdSpecies(): readonly SpeciesSnapshot[] {
  const world = createWorld({
    randomSeed: 1,
    width: 200,
    height: 200,
    species: NAMES.map((name) => ({ name, colour: "#ff8a7a", seed: PLAIN, boidCount: 0 })),
  });
  return world.snapshot().species;
}

const ALL_SPECIES = createdSpecies();

function speciesWith(overrides: Partial<SpeciesSnapshot> = {}): SpeciesSnapshot {
  const [first] = ALL_SPECIES;
  if (!first) throw new Error("The World has no Species");
  return { ...first, population: 84, averageTraits: PLAIN, ...overrides };
}

function storyWith(overrides: Partial<SpeciesStory> = {}): SpeciesStory {
  return {
    speciesId: 0,
    diet: "herbivore",
    niche: null,
    label: "likely grazer",
    foodShares: null,
    hunts: [],
    huntedBy: [],
    trend: "steady",
    traits: PLAIN,
    ...overrides,
  };
}

function sharesOf(given: Partial<Record<FoodSource, number>>): Record<FoodSource, number> {
  return { food: 0, kills: 0, carcasses: 0, swallows: 0, ...given };
}

function cardWith(overrides: Partial<ComponentProps<typeof SpeciesCard>> = {}) {
  return createElement(SpeciesCard, {
    species: speciesWith(),
    allSpecies: ALL_SPECIES,
    story: storyWith(),
    advancedShown: false,
    onAdvancedToggle: () => undefined,
    onSelectSpecies: () => undefined,
    onClose: () => undefined,
    ...overrides,
  });
}

const markupOf = (overrides?: Parameters<typeof cardWith>[0]) =>
  renderToStaticMarkup(cardWith(overrides));

/** What the card reads as, its tags and tooltips left out: "Speed 16 Bite 15 …". */
function textOf(markup: string): string {
  return markup
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const cardText = (overrides?: Parameters<typeof markupOf>[0]) => textOf(markupOf(overrides));

interface WithChildren {
  readonly children?: ReactNode;
}
type ButtonElement = ReactElement<ComponentProps<"button">>;

/** Every button in `node`, its components, which use no hooks, called for what they render. */
function buttonsIn(node: ReactNode): ButtonElement[] {
  return Children.toArray(node).flatMap((child) => {
    if (!isValidElement<WithChildren>(child)) return [];
    if (typeof child.type === "function") {
      const render = child.type as (props: WithChildren) => ReactNode;
      return buttonsIn(render(child.props));
    }
    return child.type === "button" ? [child as ButtonElement] : buttonsIn(child.props.children);
  });
}

/** Clicks the button in `card` that reads `text`. */
function click(card: ReactElement, text: string): void {
  const button = buttonsIn(card).find((each) => textOf(renderToStaticMarkup(each)) === text);
  if (!button) throw new Error(`No button reads "${text}"`);
  button.props.onClick?.({} as Parameters<NonNullable<typeof button.props.onClick>>[0]);
}

/** Each bar's fill in order, its left edge and width as percentages of the bar's track. */
function fillsOf(markup: string) {
  const fills = markup.matchAll(/height:100%;left:([\d.]+)%;width:([\d.]+)%;background:(#\w+)/g);
  return Array.from(fills, ([, left, width, colour]) => ({
    left: Number(left),
    width: Number(width),
    colour,
  }));
}

describe("the Species Card", () => {
  it("leads with name, Niche, words, food and hunters", () => {
    const text = cardText({
      story: storyWith({
        traits: FAST_AND_FRAGILE,
        label: "pack hunter",
        foodShares: sharesOf({ kills: 0.61, carcasses: 0.39 }),
        hunts: [1],
        trend: "growing",
      }),
    });
    const parts = [
      "Swift Skimmer",
      "Pack hunter",
      "Very fast · Strong bite · Fragile",
      "Speed 16 Bite 15 Sight 10 Stamina 10 Toughness 5 Size 10",
      "Kills 61% Carcasses 39%",
      "Hunts Stout Marrow",
      "Hunted by Nothing",
    ];
    const places = parts.map((part) => text.indexOf(part));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(text).toContain("84 ▲ growing");
    // A food source that gave nothing has no place in the key.
    expect(text).not.toContain("Food");
    expect(text).not.toContain("Swallows");
  });

  it("words each trend beside the population", () => {
    expect(cardText({ story: storyWith({ trend: "shrinking" }) })).toContain("84 ▼ shrinking");
    expect(cardText({ story: storyWith({ trend: "steady" }) })).toContain("84 steady");
  });

  it("says Nothing for no prey and no hunters, and Nothing yet before a first meal", () => {
    const text = cardText();
    expect(text).toContain("Eats Nothing yet");
    expect(text).toContain("Hunts Nothing Hunted by Nothing");
  });

  it("lists three hunters and counts the rest", () => {
    expect(cardText({ story: storyWith({ huntedBy: [5, 4, 3, 2, 1] }) })).toContain(
      "Hunted by Tansy Thrum Pipit +2 more",
    );
    expect(cardText({ story: storyWith({ huntedBy: [5, 4, 3] }) })).not.toContain("more");
  });

  it("calls a plain Species Unspecialised", () => {
    expect(cardText()).toContain("Unspecialised");
    expect(cardText({ story: storyWith({ traits: FAST_AND_FRAGILE }) })).not.toContain(
      "Unspecialised",
    );
  });

  it("shows the bars and words of the latest reading, or of its Boids now before a first", () => {
    const species = speciesWith({ averageTraits: FAST_AND_FRAGILE });
    expect(cardText({ species, story: storyWith({ traits: PLAIN }) })).toContain("Unspecialised");
    expect(cardText({ species, story: undefined })).toContain("Very fast");
  });

  it("lights a strength, a weakness and an ordinary bar differently, growing right and left", () => {
    const traits = { ...PLAIN, sprintRating: 16, toughnessRating: 5, sightRating: 11 };
    const [speed, , sight, , toughness] = fillsOf(markupOf({ story: storyWith({ traits }) }));

    expect(speed).toMatchObject({ left: 50, width: 30 });
    expect(sight).toMatchObject({ left: 50, width: 5 });
    expect(toughness).toMatchObject({ left: 25, width: 25 });
    expect(new Set([speed?.colour, sight?.colour, toughness?.colour]).size).toBe(3);
  });

  it("draws a larger Species as a larger Boid", () => {
    const noseOf = (size: number) => {
      const markup = markupOf({ story: storyWith({ traits: { ...PLAIN, size } }) });
      return Number(/ d="M([\d.]+),0/.exec(markup)?.[1]);
    };

    expect(noseOf(PLAIN.size)).toBeGreaterThan(noseOf(PLAIN.size / 2));
    expect(noseOf(PLAIN.size * 2)).toBeGreaterThan(noseOf(PLAIN.size));
  });

  it("selects the Species whose name is clicked, and toggles Advanced", () => {
    const selected: number[] = [];
    let toggles = 0;
    const card = cardWith({
      story: storyWith({ hunts: [1, 2] }),
      onSelectSpecies: (speciesId) => selected.push(speciesId),
      onAdvancedToggle: () => toggles++,
    });

    click(card, "Quill");
    expect(selected).toEqual([2]);
    expect(toggles).toBe(0);

    click(card, "▸ Advanced");
    expect(toggles).toBe(1);
  });

  it("leaves out a food source that rounds to 0%", () => {
    const text = cardText({
      story: storyWith({ foodShares: sharesOf({ food: 0.997, carcasses: 0.003 }) }),
    });
    expect(text).toContain("Food 100%");
    expect(text).not.toContain("Carcasses");
  });

  it("tells in each bar's tooltip the physical quantity its Trait gives", () => {
    const markup = markupOf();
    expect(markup).toMatch(/title="Sprint Rating: \d+ u\/s when it sprints"/);
    expect(markup).toMatch(/title="Size: \d+\.\d u"/);
  });

  it("hides the Trait table until Advanced is open", () => {
    const species = speciesWith({ parentSpeciesId: 1, foundedTick: 600 });
    const closed = markupOf({ species });
    expect(closed).toContain('aria-expanded="false"');
    expect(textOf(closed)).not.toContain("Hunger threshold");
    expect(textOf(closed)).not.toContain("Split from");

    const open = markupOf({ species, advancedShown: true });
    expect(open).toContain('aria-expanded="true"');
    expect(textOf(open)).toContain("Hunger threshold");
    expect(textOf(open)).toContain("Split from Stout Marrow at 10 s");
  });

  it("shows under Advanced the Species' Diet, and only the Attitudes that Diet can use", () => {
    const advancedOf = (seed: Genome) =>
      textOf(markupOf({ species: speciesWith({ seed }), advancedShown: true }));
    const herbivore = advancedOf(PLAIN_HERBIVORE_SEED);
    const carnivore = advancedOf(PLAIN_CARNIVORE_SEED);

    expect(herbivore).toContain("Diet: herbivore");
    expect(herbivore).toContain("Small Food");
    expect(herbivore).not.toContain("Carcasses");
    expect(carnivore).toContain("Diet: carnivore");
    expect(carnivore).toContain("Carcasses");
    expect(carnivore).not.toContain("Small Food");
    expect(carnivore).not.toContain("Rich Food");
  });

  it("never says a herbivore chases Boids: a pull towards them only weakens its flight", () => {
    const drawnToBoids = {
      smallerAttitude: 0.4,
      similarAttitude: 0.4,
      largerAttitude: 0.4,
      dietAttitude: 0.4,
    };
    const advancedOf = (plain: Genome) => {
      const seed = { ...plain, ...drawnToBoids };
      const species = speciesWith({ seed, averageTraits: seed });
      return textOf(markupOf({ species, advancedShown: true }));
    };
    for (const row of ["Smaller Boids", "Boids its size", "Larger Boids", "Carnivores"]) {
      expect(advancedOf(PLAIN_HERBIVORE_SEED)).toContain(`${row} flees less 0.40`);
      expect(advancedOf(PLAIN_CARNIVORE_SEED)).toContain(`${row} chase 0.40`);
    }
    expect(advancedOf(PLAIN_HERBIVORE_SEED)).toContain("Small Food chase 1.00");
  });

  it("shows a created Species that has never had a Boid", () => {
    const text = cardText({
      species: speciesWith({ population: 0, averageTraits: null, seed: FAST_AND_FRAGILE }),
      story: undefined,
      advancedShown: true,
    });
    expect(text).toContain("Speed 16 Bite 15");
    expect(text).toContain("Eats Nothing yet");
  });

  it("an Extinct Species says Extinct in place of population and trend", () => {
    const text = cardText({
      species: speciesWith({ extinct: true, population: 0, averageTraits: null }),
      story: storyWith({ traits: FAST_AND_FRAGILE, trend: "shrinking" }),
    });
    expect(text).toContain("Extinct");
    expect(text).not.toContain("shrinking");
    expect(text).toContain("Speed 16 Bite 15");
  });
});
