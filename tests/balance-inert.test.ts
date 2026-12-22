import { describe, expect, it } from "vitest";
import { findInertMechanisms } from "../scripts/inert";

describe("the balance harness's flags for mechanisms not in play", () => {
  it("flags a mechanism whose activity stays at zero in every run, naming it and its reading", () => {
    const measures = [
      {
        mechanism: "Energy Capacity",
        measure: "Digestion paused at capacity",
        unit: "% Boid-ticks",
        runs: [0, 0, 0],
      },
      { mechanism: "Health", measure: "kills", unit: "per minute", runs: [32, 45, 23] },
    ];

    expect(findInertMechanisms(measures)).toEqual([
      {
        mechanism: "Energy Capacity",
        measure: "Digestion paused at capacity",
        unit: "% Boid-ticks",
        mean: 0,
        highest: 0,
      },
    ]);
  });

  it("doesn't flag a mechanism in play in only some runs, such as Speciation", () => {
    const measures = [
      { mechanism: "Speciation", measure: "Speciations", unit: "per run", runs: [0, 0, 5, 0] },
    ];

    expect(findInertMechanisms(measures)).toEqual([]);
  });

  it("flags a measure with nothing to measure in any run, such as Mass with no carnivores", () => {
    const measures = [
      { mechanism: "Mass costs", measure: "carnivore Mass", unit: "mean", runs: [NaN, NaN] },
      { mechanism: "Mass costs", measure: "herbivore Mass", unit: "mean", runs: [1.3, NaN] },
    ];

    expect(findInertMechanisms(measures)).toEqual([
      { mechanism: "Mass costs", measure: "carnivore Mass", unit: "mean", mean: NaN, highest: NaN },
    ]);
  });
});
