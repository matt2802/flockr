import { describe, expect, it } from "vitest";
import { TRAIT_BOUNDS, TRAIT_NAMES, type TraitName } from "../src/core";
import { findRunaways, type TraitReading } from "../scripts/runaways";

/** Every Trait of one Species at one checkpoint, each halfway between its bounds unless given. */
function readings(
  given: Partial<Record<TraitName, number>> = {},
): Readonly<Record<TraitName, TraitReading>> {
  const reading = {} as Record<TraitName, TraitReading>;
  for (const name of TRAIT_NAMES) {
    const { min, max } = TRAIT_BOUNDS[name];
    reading[name] = [given[name] ?? (min + max) / 2, 0];
  }
  return reading;
}

describe("the balance harness's runaway flags", () => {
  it("flags a Trait running away to its bound even when only other Traits are printed", () => {
    const { max } = TRAIT_BOUNDS.foodAttitude;
    const run = {
      seed: 1,
      speciesNames: ["Coral", "Blue"],
      traits: [
        [readings({ foodAttitude: 1 }), readings()],
        [readings({ foodAttitude: 2.6 }), readings()],
        [readings({ foodAttitude: 4.2 }), readings()],
      ],
    };

    expect(findRunaways(run, ["speed"])).toEqual([
      {
        seed: 1,
        species: "Coral",
        trait: "foodAttitude",
        bound: "max",
        boundValue: max,
        start: 1,
        mid: 2.6,
        end: 4.2,
      },
    ]);
  });
});
