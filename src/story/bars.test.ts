import { describe, expect, it } from "vitest";
import { PLAIN_HERBIVORE_SEED, TRAIT_BOUNDS } from "../core";
import { barsOf, standoutKindOf, standoutsOf, type Bars } from "./bars";

const PLAIN: Bars = { speed: 10, bite: 10, sight: 10, stamina: 10, toughness: 10, size: 10 };
const words = (given: Partial<Bars>) => standoutsOf({ ...PLAIN, ...given }).map(({ word }) => word);

describe("bars", () => {
  it("shows each Rating as it is, speed being the sprint Rating", () => {
    const bars = barsOf({
      ...PLAIN_HERBIVORE_SEED,
      sprintRating: 1,
      biteRating: 2,
      sightRating: 3,
      staminaRating: 4,
      toughnessRating: 5,
    });
    expect(bars).toMatchObject({ speed: 1, bite: 2, sight: 3, stamina: 4, toughness: 5 });
  });

  it("puts size on the 0–20 scale, each doubling moving it as far", () => {
    const size = (value: number) => barsOf({ ...PLAIN_HERBIVORE_SEED, size: value }).size;
    expect(size(TRAIT_BOUNDS.size.min)).toBeCloseTo(0);
    expect(size(PLAIN_HERBIVORE_SEED.size)).toBeCloseTo(10);
    expect(size(TRAIT_BOUNDS.size.max)).toBeCloseTo(20);
    expect(size(2) - size(1)).toBeCloseTo(size(4) - size(2));
    expect(size(8) - size(4)).toBeCloseTo(size(14) - size(7));
  });
});

describe("standouts", () => {
  it("a bar stands out from 12.5 up and from 7.5 down", () => {
    expect(standoutKindOf(12.5)).toBe("strength");
    expect(standoutKindOf(12.4)).toBeNull();
    expect(standoutKindOf(7.6)).toBeNull();
    expect(standoutKindOf(7.5)).toBe("weakness");
  });

  it("words the three standouts furthest from plain, strengths first", () => {
    expect(words({ speed: 16, bite: 15, toughness: 5, size: 7 })).toEqual([
      "Very fast",
      "Strong bite",
      "Fragile",
    ]);
    expect(words({ speed: 6, toughness: 16, size: 17 })).toEqual(["Huge", "Very tough", "Slow"]);
    expect(words({})).toEqual([]);
  });

  it("gives equal standouts in the bars' order, leaving out the last", () => {
    expect(words({ size: 15, toughness: 15, sight: 15, bite: 15 })).toEqual([
      "Strong bite",
      "Keen-eyed",
      "Tough",
    ]);
  });

  it("uses the stronger word from 16 up and from 4 down", () => {
    expect(words({ sight: 15.9 })).toEqual(["Keen-eyed"]);
    expect(words({ sight: 16 })).toEqual(["Eagle-eyed"]);
    expect(words({ sight: 4.1 })).toEqual(["Short-sighted"]);
    expect(words({ sight: 4 })).toEqual(["Nearly blind"]);
  });
});
