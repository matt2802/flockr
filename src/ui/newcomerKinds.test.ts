import { describe, expect, it } from "vitest";
import { DEFAULT_NEWCOMER_KIND, NEWCOMER_KINDS } from "./newcomerKinds";

describe("the new-Species form's kind picker", () => {
  it("offers exactly a random herbivore and a random carnivore", () => {
    expect(NEWCOMER_KINDS).toEqual([
      { kind: "herbivore", label: "Random herbivore" },
      { kind: "carnivore", label: "Random carnivore" },
    ]);
  });

  it("starts on the herbivore, the first kind", () => {
    expect(DEFAULT_NEWCOMER_KIND).toBe("herbivore");
    expect(NEWCOMER_KINDS[0]?.kind).toBe(DEFAULT_NEWCOMER_KIND);
  });
});
