import { describe, expect, it } from "vitest";
import { findInertMeasures } from "../scripts/inert";

describe("the balance harness's flags for mechanisms not in play", () => {
  it("flags a measure whose activity stays at zero in every run", () => {
    const paused = {
      mechanism: "Energy Capacity",
      name: "Digestion held back at capacity",
      unit: "% Boid-ticks",
      readings: [0, 0, 0],
    };
    const kills = {
      mechanism: "Health",
      name: "kills",
      unit: "per minute",
      readings: [32, 45, 23],
    };

    expect(findInertMeasures([paused, kills])).toEqual([paused]);
  });

  it("flags a share below one percent, such as a Gut at 0.5% fill, as near zero", () => {
    const gutFill = {
      mechanism: "Gut, Digestion",
      name: "herbivore Gut fill",
      unit: "% capacity",
      readings: [0.5, 0.4, 0.6],
    };
    const sated = {
      mechanism: "Gut, Digestion",
      name: "sated (no room for a Mouthful)",
      unit: "% Boids",
      readings: [3.5, 4, 3],
    };

    expect(findInertMeasures([gutFill, sated])).toEqual([gutFill]);
  });

  it("doesn't flag a measure that stays small when its mechanism works, such as generalists", () => {
    // The Diet curve punishes generalists, so few Boids are one while it is in play.
    const generalists = {
      mechanism: "Diet curve",
      name: "generalist Boids",
      unit: "% Boids",
      readings: [0.04, 0.17, 0.09],
      smallWhenInPlay: true,
    };

    expect(findInertMeasures([generalists])).toEqual([]);
  });

  it("doesn't flag a measure in play in only some runs, such as Speciations", () => {
    const speciations = {
      mechanism: "Speciation",
      name: "Speciations",
      unit: "per run",
      readings: [0, 0, 5, 0],
    };

    expect(findInertMeasures([speciations])).toEqual([]);
  });

  it("flags a measure with nothing to measure in any run, such as Mass with no carnivores", () => {
    const carnivoreMass = {
      mechanism: "Mass costs",
      name: "carnivore Mass",
      unit: "mean",
      readings: [NaN, NaN],
    };
    const herbivoreMass = {
      mechanism: "Mass costs",
      name: "herbivore Mass",
      unit: "mean",
      readings: [1.3, NaN],
    };

    expect(findInertMeasures([carnivoreMass, herbivoreMass])).toEqual([carnivoreMass]);
  });
});
