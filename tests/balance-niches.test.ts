import { describe, expect, it } from "vitest";
import type { Tallies } from "../src/core";
import { nicheOf, recentFoodWebOf, type RecentFoodWeb } from "../scripts/niches";

function recent(given: Partial<RecentFoodWeb> = {}): RecentFoodWeb {
  return { foodKept: 0, killKept: 0, carcassKept: 0, kills: 0, packKills: 0, ...given };
}

const average = { mass: 1, cohesionWeight: 1 };

describe("the balance harness's Niches", () => {
  it("a Species that kept nothing over the closing stretch has no Niche", () => {
    expect(nicheOf(recent(), average)).toBeNull();
  });

  it("a Species living on Food is a grazer", () => {
    expect(nicheOf(recent({ foodKept: 80, killKept: 20 }), average)?.role).toBe("grazer");
  });

  it("a Species living on its kills is a hunter, and a pack hunter when most kills are shared", () => {
    const lone = recent({ killKept: 90, carcassKept: 10, kills: 10, packKills: 4 });
    expect(nicheOf(lone, average)?.role).toBe("hunter");
    expect(nicheOf({ ...lone, packKills: 5 }, average)?.role).toBe("pack hunter");
  });

  it("a Species living on Carcasses more than kills is a scavenger", () => {
    const niche = nicheOf(recent({ killKept: 30, carcassKept: 60, foodKept: 10 }), average);
    expect(niche?.role).toBe("scavenger");
  });

  it("a Species with no specialism is an omnivore", () => {
    expect(nicheOf(recent({ foodKept: 50, killKept: 50 }), average)?.role).toBe("omnivore");
  });

  it("size and herding prefix the label", () => {
    const food = recent({ foodKept: 100 });
    expect(nicheOf(food, { mass: 2.5, cohesionWeight: 2 })?.label).toBe("large herding grazer");
    expect(nicheOf(food, { mass: 0.4, cohesionWeight: 1 })?.label).toBe("small grazer");
    expect(nicheOf(food, { mass: 1, cohesionWeight: 1 })?.label).toBe("grazer");
  });

  it("a Species keeping exactly three quarters from Food is a grazer", () => {
    expect(nicheOf(recent({ foodKept: 75, killKept: 25, kills: 5 }), average)?.role).toBe("grazer");
  });

  it("an average Mass of exactly 0.5 or exactly 2 gives no size", () => {
    const food = recent({ foodKept: 100 });
    expect(nicheOf(food, { mass: 0.5, cohesionWeight: 1 })?.size).toBeNull();
    expect(nicheOf(food, { mass: 2, cohesionWeight: 1 })?.size).toBeNull();
  });

  it("a Species keeping as much from its kills as from Carcasses is a hunter", () => {
    const even = recent({ killKept: 50, carcassKept: 50, kills: 5 });
    expect(nicheOf(even, average)?.role).toBe("hunter");
  });

  it("a meat specialist eating its kills with no kills tallied is a hunter, not a pack hunter", () => {
    expect(nicheOf(recent({ killKept: 100 }), average)?.role).toBe("hunter");
  });

  it("the recent Food Web is the end Tallies less the start's, and a Species founded in the closing stretch counts from 0", () => {
    const tallies = (foodWeb: Tallies["foodWeb"]) => ({ foodWeb }) as Tallies;
    const start = tallies([
      {
        speciesId: 0,
        foodKept: 10,
        meat: [{ speciesId: 1, killKept: 5, carcassKept: 1, kills: 2, packKills: 1 }],
      },
    ]);
    const end = tallies([
      {
        speciesId: 0,
        foodKept: 25,
        meat: [
          { speciesId: 1, killKept: 9, carcassKept: 4, kills: 5, packKills: 2 },
          { speciesId: 2, killKept: 3, carcassKept: 0, kills: 1, packKills: 0 },
        ],
      },
      { speciesId: 1, foodKept: 7, meat: [] },
    ]);

    const web = recentFoodWebOf(start, end);

    expect(web.get(0)).toEqual({
      foodKept: 15,
      killKept: 7,
      carcassKept: 3,
      kills: 4,
      packKills: 1,
    });
    expect(web.get(1)).toEqual(recent({ foodKept: 7 }));
  });
});
