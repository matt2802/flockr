import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createWorld, PLAIN_HERBIVORE_SEED, type Genome, type SpeciesSnapshot } from "../core";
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
  return { food: 0, kills: 0, carcasses: 0, swallows: 0, drinks: 0, ...given };
}

function markupOf(overrides: Partial<ComponentProps<typeof SpeciesCard>> = {}): string {
  return renderToStaticMarkup(
    createElement(SpeciesCard, {
      species: speciesWith(),
      allSpecies: ALL_SPECIES,
      story: storyWith(),
      advancedShown: false,
      onAdvancedToggle: () => undefined,
      onSelectSpecies: () => undefined,
      onClose: () => undefined,
      ...overrides,
    }),
  );
}

/** What the card reads as, its tags and tooltips left out: "Speed 16 Bite 15 …". */
function textOf(markup: string): string {
  return markup
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const cardText = (overrides?: Parameters<typeof markupOf>[0]) => textOf(markupOf(overrides));

describe("the Species Card", () => {
  it("leads with name, Niche, words, food and hunters", () => {
    const text = cardText({
      species: speciesWith({ averageTraits: FAST_AND_FRAGILE }),
      story: storyWith({
        label: "pack hunter",
        foodShares: sharesOf({ kills: 0.61, carcasses: 0.27, drinks: 0.12 }),
        hunts: [1],
        trend: "growing",
      }),
    });
    const parts = [
      "Swift Skimmer",
      "Pack hunter",
      "Very fast · Strong bite · Fragile",
      "Speed 16 Bite 15 Sight 10 Stamina 10 Toughness 5 Size 10",
      "Kills 61% Carcasses 27% Drinks 12%",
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
    expect(cardText({ species: speciesWith({ averageTraits: FAST_AND_FRAGILE }) })).not.toContain(
      "Unspecialised",
    );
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
