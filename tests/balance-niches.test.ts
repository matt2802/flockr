import { describe, expect, it } from "vitest";
import type { Tallies, WorldSnapshot } from "../src/core";
import {
  NICHE_RULES,
  closenessOf,
  nicheOf,
  recentFoodWebOf,
  type RecentFoodWeb,
} from "../scripts/niches";

function recent(given: Partial<RecentFoodWeb> = {}): RecentFoodWeb {
  return {
    foodKept: 0,
    killKept: 0,
    carcassKept: 0,
    swallowKept: 0,
    drinkKept: 0,
    kills: 0,
    packKills: 0,
    ...given,
  };
}

// A plain Boid's cruise speed and Stamina Rating, which give no movement word.
const PLAIN_MOVEMENT = { cruiseSpeed: 0.9, staminaRating: 10 };
const average = { mass: 1, closeness: 0, ...PLAIN_MOVEMENT };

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
    const herding = NICHE_RULES.herdingCloseness;
    expect(nicheOf(food, { ...average, mass: 2.5, closeness: herding })?.label).toBe(
      "large herding grazer",
    );
    expect(nicheOf(food, { ...average, mass: 0.4, closeness: herding - 0.01 })?.label).toBe(
      "small grazer",
    );
    expect(nicheOf(food, average)?.label).toBe("grazer");
  });

  it("a Species keeping exactly three quarters from Food is a grazer", () => {
    expect(nicheOf(recent({ foodKept: 75, killKept: 25, kills: 5 }), average)?.role).toBe("grazer");
  });

  it("an average Mass of exactly 0.5 or exactly 2 gives no size", () => {
    const food = recent({ foodKept: 100 });
    expect(nicheOf(food, { ...average, mass: 0.5 })?.size).toBeNull();
    expect(nicheOf(food, { ...average, mass: 2 })?.size).toBeNull();
  });

  it("a Species keeping as much from its kills as from Carcasses is a hunter", () => {
    const even = recent({ killKept: 50, carcassKept: 50, kills: 5 });
    expect(nicheOf(even, average)?.role).toBe("hunter");
  });

  it("a meat specialist eating its kills with no kills tallied is a hunter, not a pack hunter", () => {
    expect(nicheOf(recent({ killKept: 100 }), average)?.role).toBe("hunter");
  });

  describe("feeding words", () => {
    const { swallowerShare, drinkerShare } = NICHE_RULES;

    it("a Species keeping at least the swallower share from Swallowing is a swallower", () => {
      // Out of 100 kept: the swallower share from Swallowing, the rest from kills, so it hunts at any share.
      const swallowKept = 100 * swallowerShare;
      const niche = nicheOf(recent({ swallowKept, killKept: 100 - swallowKept, kills: 5 }), {
        ...average,
        mass: 3,
      });

      expect(niche?.swallower).toBe(true);
      expect(niche?.drinker).toBe(false);
      expect(niche?.label).toBe("large swallower hunter");
    });

    it("a Species keeping less than the swallower share from Swallowing is no swallower", () => {
      const swallowKept = 100 * swallowerShare - 5;
      const niche = nicheOf(recent({ swallowKept, killKept: 100 - swallowKept, kills: 5 }), {
        ...average,
        mass: 3,
      });

      expect(niche?.swallower).toBe(false);
      expect(niche?.label).toBe("large hunter");
    });

    it("a Species keeping at least the drinker share from Drinking is a drinker, and its drinks are live meat", () => {
      const drinkKept = Math.max(80, 100 * drinkerShare);
      const niche = nicheOf(recent({ drinkKept, killKept: 100 - drinkKept }), average);

      expect(niche?.drinker).toBe(true);
      expect(niche?.swallower).toBe(false);
      expect(niche?.label).toBe("drinker hunter");
    });

    it("Swallows and drinks count as meat from live Boids against Carcasses", () => {
      // 30 from Carcasses against 20 from kills and 20 from each of Swallowing and Drinking: no scavenger.
      const niche = nicheOf(
        recent({ killKept: 20, swallowKept: 20, drinkKept: 20, carcassKept: 30 }),
        average,
      );

      expect(niche?.role).toBe("hunter");
    });

    it("reports the shares of what a Species kept that came from Swallowing and from Drinking", () => {
      const niche = nicheOf(
        recent({ foodKept: 90, swallowKept: 4, drinkKept: 6, carcassKept: 0 }),
        average,
      );

      expect(niche?.swallowedShare).toBeCloseTo(0.04);
      expect(niche?.drunkShare).toBeCloseTo(0.06);
    });
  });

  describe("movement words", () => {
    const { ambusherCruiseSpeed, ambusherStaminaRating, enduranceStaminaRating } = NICHE_RULES;
    const lone = recent({ killKept: 100, kills: 10 });
    const pack = recent({ killKept: 100, kills: 10, packKills: 8 });
    const slow = ambusherCruiseSpeed * 0.6;

    it("a hunter that cruises slowly and tires quickly is an ambusher hunter", () => {
      const niche = nicheOf(lone, {
        ...average,
        mass: 2.5,
        cruiseSpeed: slow,
        staminaRating: ambusherStaminaRating - 2,
      });

      expect(niche?.movement).toBe("ambusher");
      expect(niche?.label).toBe("large ambusher hunter");
    });

    it("a hunter that cruises slowly with a Stamina Rating above a plain Boid's is no ambusher", () => {
      const niche = nicheOf(lone, {
        ...average,
        cruiseSpeed: slow,
        staminaRating: ambusherStaminaRating + 1,
      });

      expect(niche?.movement).toBeNull();
      expect(niche?.label).toBe("hunter");
    });

    it("a hunter cruising at exactly the ambusher cut-off is no ambusher", () => {
      const niche = nicheOf(lone, {
        ...average,
        cruiseSpeed: ambusherCruiseSpeed,
        staminaRating: ambusherStaminaRating - 2,
      });

      expect(niche?.movement).toBeNull();
    });

    it("a pack hunter with a deep Stamina pool is an endurance pack hunter", () => {
      const niche = nicheOf(pack, {
        ...average,
        closeness: NICHE_RULES.herdingCloseness,
        staminaRating: enduranceStaminaRating + 2,
      });

      expect(niche?.movement).toBe("endurance");
      expect(niche?.label).toBe("herding endurance pack hunter");
    });

    it("a hunter with a Stamina Rating of exactly the endurance cut-off is no endurance hunter", () => {
      const niche = nicheOf(lone, { ...average, staminaRating: enduranceStaminaRating });

      expect(niche?.movement).toBeNull();
    });

    it("a grazer with a deep Stamina pool, or a slow one, has no movement word", () => {
      const food = recent({ foodKept: 100 });

      expect(nicheOf(food, { ...average, staminaRating: enduranceStaminaRating + 2 })?.label).toBe(
        "grazer",
      );
      expect(
        nicheOf(food, { ...average, cruiseSpeed: slow, staminaRating: ambusherStaminaRating - 2 })
          ?.movement,
      ).toBeNull();
    });
  });

  it("the recent Food Web is the end Tallies less the start's, and a Species founded in the closing stretch counts from 0", () => {
    const tallies = (foodWeb: Tallies["foodWeb"]) => ({ foodWeb }) as Tallies;
    const start = tallies([
      {
        speciesId: 0,
        foodKept: 10,
        meat: [
          {
            speciesId: 1,
            killKept: 5,
            carcassKept: 1,
            swallowKept: 1,
            drinkKept: 0.5,
            kills: 2,
            packKills: 1,
          },
        ],
      },
    ]);
    const end = tallies([
      {
        speciesId: 0,
        foodKept: 25,
        meat: [
          {
            speciesId: 1,
            killKept: 9,
            carcassKept: 4,
            swallowKept: 4,
            drinkKept: 3,
            kills: 5,
            packKills: 2,
          },
          {
            speciesId: 2,
            killKept: 3,
            carcassKept: 0,
            swallowKept: 3,
            drinkKept: 0,
            kills: 1,
            packKills: 0,
          },
        ],
      },
      { speciesId: 1, foodKept: 7, meat: [] },
    ]);

    const web = recentFoodWebOf(start, end);

    expect(web.get(0)).toEqual({
      foodKept: 15,
      killKept: 7,
      carcassKept: 3,
      swallowKept: 6,
      drinkKept: 2.5,
      kills: 4,
      packKills: 1,
    });
    expect(web.get(1)).toEqual(recent({ foodKept: 7 }));
  });

  describe("closeness", () => {
    function world(
      boids: readonly [number, number, number][],
      wraparound: boolean,
    ): Pick<WorldSnapshot, "boids" | "width" | "height" | "wraparound"> {
      return {
        boids: boids.map(([speciesId, x, y]) => ({ speciesId, x, y })),
        width: 1000,
        height: 1000,
        wraparound,
      } as unknown as Pick<WorldSnapshot, "boids" | "width" | "height" | "wraparound">;
    }

    it("counts the others of a Boid's own Species within the herding range", () => {
      const snapshot = world(
        [
          [0, 0, 0],
          [0, 10, 0],
          [0, 100, 0],
          [1, 5, 0],
        ],
        false,
      );

      const closeness = closenessOf(snapshot, 25);

      expect(closeness.get(0)).toBeCloseTo((1 + 1 + 0) / 3);
      expect(closeness.get(1)).toBe(0);
    });

    it("wraps across edges in a wrapping World", () => {
      const boids: [number, number, number][] = [
        [0, 2, 500],
        [0, 998, 500],
      ];

      expect(closenessOf(world(boids, true), 25).get(0)).toBe(1);
      expect(closenessOf(world(boids, false), 25).get(0)).toBe(0);
    });
  });
});
