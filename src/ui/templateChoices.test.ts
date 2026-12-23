import { describe, expect, it } from "vitest";
import { TEMPLATES } from "../core";
import { DEFAULT_TEMPLATE_CHOICE, TEMPLATE_CHOICES } from "./templateChoices";

describe("the new-Species form's Template picker", () => {
  it("offers every Template, and a random herbivore or carnivore", () => {
    const offered = TEMPLATE_CHOICES.map(({ choice }) => choice);

    expect(offered).toEqual(
      expect.arrayContaining([
        "randomHerbivore",
        "randomCarnivore",
        "grazer",
        "darter",
        "hunter",
        "scavenger",
      ]),
    );
    expect(offered).toHaveLength(TEMPLATES.length + 2);
  });

  it('starts on "Random herbivore"', () => {
    const picked = TEMPLATE_CHOICES.find(({ choice }) => choice === DEFAULT_TEMPLATE_CHOICE);

    expect(picked?.label).toBe("Random herbivore");
  });
});
