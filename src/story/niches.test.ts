import { describe, expect, it } from "vitest";
import type { Tallies } from "../core";
import {
  NICHE_RULES,
  foodSharesOf,
  nicheOf,
  recentFoodWebOf,
  type NicheAverages,
  type RecentFoodWeb,
} from "./niches";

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

describe("Niches", () => {
  it("a Species that kept nothing has no Niche and no food shares", () => {
    expect(nicheOf(recent(), average)).toBeNull();
    expect(foodSharesOf(recent())).toBeNull();
  });

  it("the food source a Species gained the most from decides its role", () => {
    const role = (given: Partial<RecentFoodWeb>) => nicheOf(recent(given), average)?.role;
    expect(role({ foodKept: 40, killKept: 30, carcassKept: 30 })).toBe("grazer");
    expect(role({ foodKept: 30, killKept: 40, carcassKept: 30, kills: 5 })).toBe("hunter");
    expect(role({ killKept: 40, foodKept: 30, kills: 4, packKills: 2 })).toBe("pack hunter");
    expect(role({ foodKept: 30, carcassKept: 40, killKept: 30 })).toBe("scavenger");
    expect(role({ foodKept: 30, swallowKept: 40, killKept: 30 })).toBe("swallower");
    expect(role({ foodKept: 30, drinkKept: 40, killKept: 30 })).toBe("drinker");
  });

  it("a tie goes to the earlier of Food, kills, Carcasses, Swallowing and Drinking", () => {
    const role = (given: Partial<RecentFoodWeb>) => nicheOf(recent(given), average)?.role;
    expect(role({ foodKept: 50, killKept: 50 })).toBe("grazer");
    expect(role({ killKept: 50, carcassKept: 50 })).toBe("hunter");
    expect(role({ carcassKept: 50, swallowKept: 50 })).toBe("scavenger");
    expect(role({ swallowKept: 50, drinkKept: 50 })).toBe("swallower");
  });

  it("a hunter is a pack hunter only when at least half its kills are shared", () => {
    const role = (packKills: number) =>
      nicheOf(recent({ killKept: 100, kills: 10, packKills }), average)?.role;
    expect(role(4)).toBe("hunter");
    expect(role(5)).toBe("pack hunter");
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

  it("an average Mass of exactly 0.5 or exactly 2 gives no size", () => {
    const food = recent({ foodKept: 100 });
    expect(nicheOf(food, { ...average, mass: 0.5 })?.size).toBeNull();
    expect(nicheOf(food, { ...average, mass: 2 })?.size).toBeNull();
  });

  it("a Species living on its kills with no kills tallied is a hunter, not a pack hunter", () => {
    expect(nicheOf(recent({ killKept: 100 }), average)?.role).toBe("hunter");
  });

  it("reports the share of what a Species kept that came from each food source", () => {
    const mixed = recent({
      foodKept: 100,
      killKept: 40,
      carcassKept: 30,
      swallowKept: 20,
      drinkKept: 10,
    });

    expect(foodSharesOf(mixed)).toEqual({
      food: 0.5,
      kills: 0.2,
      carcasses: 0.15,
      swallows: 0.1,
      drinks: 0.05,
    });
    const niche = nicheOf(mixed, average);
    expect(niche?.swallowedShare).toBe(0.1);
    expect(niche?.drunkShare).toBe(0.05);
  });

  describe("movement words", () => {
    const { ambusherCruiseSpeed, ambusherStaminaRating, enduranceStaminaRating } = NICHE_RULES;
    const lone = recent({ killKept: 100, kills: 10 });
    const pack = recent({ killKept: 100, kills: 10, packKills: 8 });
    const slow = ambusherCruiseSpeed * 0.6;

    it("movement words go to Species that live on live Boids, and to no others", () => {
      const ambusher = { ...average, cruiseSpeed: 0.4, staminaRating: 8 };
      expect(nicheOf(recent({ killKept: 1 }), ambusher)?.label).toBe("ambush hunter");
      expect(nicheOf(recent({ drinkKept: 1 }), ambusher)?.label).toBe("ambush drinker");
      expect(nicheOf(recent({ swallowKept: 1 }), { ...ambusher, mass: 3 })?.label).toBe(
        "large ambush swallower",
      );
      expect(nicheOf(recent({ foodKept: 1 }), ambusher)?.label).toBe("grazer");
      expect(nicheOf(recent({ carcassKept: 1 }), ambusher)?.label).toBe("scavenger");
    });

    it("a hunter that cruises slowly and tires quickly is an ambush hunter", () => {
      const niche = nicheOf(lone, {
        ...average,
        mass: 2.5,
        cruiseSpeed: slow,
        staminaRating: ambusherStaminaRating - 2,
      });

      expect(niche?.movement).toBe("ambush");
      expect(niche?.label).toBe("large ambush hunter");
    });

    it("a hunter that cruises slowly with a Stamina Rating above a plain Boid's is no ambush hunter", () => {
      const niche = nicheOf(lone, {
        ...average,
        cruiseSpeed: slow,
        staminaRating: ambusherStaminaRating + 1,
      });

      expect(niche?.movement).toBeNull();
      expect(niche?.label).toBe("hunter");
    });

    it("a hunter cruising at exactly the ambush cut-off is no ambush hunter", () => {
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

    it("a grazer or scavenger with a deep Stamina pool has no movement word", () => {
      const deep = { ...average, staminaRating: enduranceStaminaRating + 2 };

      expect(nicheOf(recent({ foodKept: 100 }), deep)?.label).toBe("grazer");
      expect(nicheOf(recent({ carcassKept: 100 }), deep)?.label).toBe("scavenger");
    });
  });

  describe("near a cut-off", () => {
    const { holdShare, holdPoints, smallMass, largeMass, herdingCloseness, packShare } =
      NICHE_RULES;
    const { ambusherCruiseSpeed, ambusherStaminaRating, enduranceStaminaRating } = NICHE_RULES;
    const food = recent({ foodKept: 100 });
    const kills = recent({ killKept: 100, kills: 10 });

    // Just inside and just past the margin on each side of a cut-off.
    const upTo = (cutOff: number) => cutOff * (1 + holdShare) * 0.999;
    const wellAbove = (cutOff: number) => cutOff * (1 + holdShare) * 1.001;
    const downTo = (cutOff: number) => (cutOff / (1 + holdShare)) * 1.001;
    const wellBelow = (cutOff: number) => (cutOff / (1 + holdShare)) * 0.999;

    /** The Niche read from `now` when the one before it was read from `before`. */
    const then = (
      web: RecentFoodWeb,
      before: Partial<NicheAverages>,
      now: Partial<NicheAverages>,
    ) => {
      const held = nicheOf(web, { ...average, ...before });
      return nicheOf(web, { ...average, ...now }, held);
    };

    it("a first reading changes at the cut-off itself", () => {
      expect(nicheOf(food, { ...average, mass: largeMass * 1.01 }, null)?.size).toBe("large");
      expect(nicheOf(food, { ...average, mass: smallMass * 0.99 }, null)?.size).toBe("small");
      expect(nicheOf(food, { ...average, closeness: herdingCloseness }, null)?.herding).toBe(true);
      expect(nicheOf(recent({ foodKept: 49, carcassKept: 51 }), average, null)?.role).toBe(
        "scavenger",
      );
    });

    it("a Species becomes large, or stops being large, only when its Mass is clearly past the cut-off", () => {
      const large = { mass: largeMass * 2 };
      expect(then(food, {}, { mass: upTo(largeMass) })?.size).toBeNull();
      expect(then(food, {}, { mass: wellAbove(largeMass) })?.size).toBe("large");
      expect(then(food, large, { mass: downTo(largeMass) })?.size).toBe("large");
      expect(then(food, large, { mass: wellBelow(largeMass) })?.size).toBeNull();
    });

    it("a Species becomes small, or stops being small, only when its Mass is clearly past the cut-off", () => {
      const small = { mass: smallMass / 2 };
      expect(then(food, {}, { mass: downTo(smallMass) })?.size).toBeNull();
      expect(then(food, {}, { mass: wellBelow(smallMass) })?.size).toBe("small");
      expect(then(food, small, { mass: upTo(smallMass) })?.size).toBe("small");
      expect(then(food, small, { mass: wellAbove(smallMass) })?.size).toBeNull();
    });

    it("a Species starts or stops herding only when its closeness is clearly past the cut-off", () => {
      const herding = { closeness: herdingCloseness * 2 };
      expect(then(food, {}, { closeness: upTo(herdingCloseness) })?.herding).toBe(false);
      expect(then(food, {}, { closeness: wellAbove(herdingCloseness) })?.herding).toBe(true);
      expect(then(food, herding, { closeness: downTo(herdingCloseness) })?.herding).toBe(true);
      expect(then(food, herding, { closeness: wellBelow(herdingCloseness) })?.herding).toBe(false);
    });

    it("a hunter gains or loses the endurance word only when its Stamina Rating is clearly past the cut-off", () => {
      const cutOff = enduranceStaminaRating;
      const deep = { staminaRating: cutOff * 1.4 };
      expect(then(kills, {}, { staminaRating: upTo(cutOff) })?.movement).toBeNull();
      expect(then(kills, {}, { staminaRating: wellAbove(cutOff) })?.movement).toBe("endurance");
      expect(then(kills, deep, { staminaRating: downTo(cutOff) })?.movement).toBe("endurance");
      expect(then(kills, deep, { staminaRating: wellBelow(cutOff) })?.movement).toBeNull();
    });

    it("a hunter gains the ambush word only when both its averages are clearly past their cut-offs", () => {
      const cruiseSpeed = wellBelow(ambusherCruiseSpeed);
      const staminaRating = wellBelow(ambusherStaminaRating);
      expect(then(kills, {}, { cruiseSpeed, staminaRating })?.movement).toBe("ambush");
      expect(
        then(kills, {}, { cruiseSpeed: downTo(ambusherCruiseSpeed), staminaRating })?.movement,
      ).toBeNull();
      expect(
        then(kills, {}, { cruiseSpeed, staminaRating: downTo(ambusherStaminaRating) })?.movement,
      ).toBeNull();
    });

    it("a hunter loses the ambush word once either of its averages is clearly past its cut-off", () => {
      const ambusher = {
        cruiseSpeed: ambusherCruiseSpeed / 2,
        staminaRating: ambusherStaminaRating / 2,
      };
      const cruiseSpeed = upTo(ambusherCruiseSpeed);
      const staminaRating = upTo(ambusherStaminaRating);
      expect(then(kills, ambusher, { cruiseSpeed, staminaRating })?.movement).toBe("ambush");
      expect(
        then(kills, ambusher, { cruiseSpeed: wellAbove(ambusherCruiseSpeed), staminaRating })
          ?.movement,
      ).toBeNull();
      expect(
        then(kills, ambusher, { cruiseSpeed, staminaRating: wellAbove(ambusherStaminaRating) })
          ?.movement,
      ).toBeNull();
    });

    it("a scavenger turned hunter must be clearly past the ambush cut-off to gain the word", () => {
      const scavenger = nicheOf(recent({ carcassKept: 100 }), average);
      const hunterAt = (cruiseSpeed: number, staminaRating: number) =>
        nicheOf(kills, { ...average, cruiseSpeed, staminaRating }, scavenger);

      const justPast = hunterAt(downTo(ambusherCruiseSpeed), downTo(ambusherStaminaRating));
      expect(justPast?.role).toBe("hunter");
      expect(justPast?.movement).toBeNull();
      expect(
        hunterAt(wellBelow(ambusherCruiseSpeed), wellBelow(ambusherStaminaRating))?.movement,
      ).toBe("ambush");
    });

    it("a role changes only when another food source clearly leads its own", () => {
      const grazer = nicheOf(food, average);
      const scavenger = nicheOf(recent({ carcassKept: 100 }), average);
      /** Food and Carcasses, Carcasses ahead by `lead` of all the Energy kept. */
      const mix = (lead: number) =>
        recent({ foodKept: 50 * (1 - lead), carcassKept: 50 * (1 + lead) });

      expect(nicheOf(mix(holdPoints - 0.01), average, grazer)?.role).toBe("grazer");
      expect(nicheOf(mix(holdPoints + 0.01), average, grazer)?.role).toBe("scavenger");
      expect(nicheOf(mix(0.01 - holdPoints), average, scavenger)?.role).toBe("scavenger");
      expect(nicheOf(mix(-holdPoints - 0.01), average, scavenger)?.role).toBe("grazer");
    });

    it("a hunter and a pack hunter change into each other only when the pack share is clearly past its cut-off", () => {
      const hunting = (share: number) =>
        recent({ killKept: 100, kills: 100, packKills: Math.round(share * 100) });
      const lone = nicheOf(hunting(0), average);
      const pack = nicheOf(hunting(1), average);

      expect(nicheOf(hunting(packShare + holdPoints - 0.01), average, lone)?.role).toBe("hunter");
      expect(nicheOf(hunting(packShare + holdPoints + 0.01), average, lone)?.role).toBe(
        "pack hunter",
      );
      expect(nicheOf(hunting(packShare - holdPoints + 0.01), average, pack)?.role).toBe(
        "pack hunter",
      );
      expect(nicheOf(hunting(packShare - holdPoints - 0.01), average, pack)?.role).toBe("hunter");
      // One that hunted neither way before is read as at first.
      expect(nicheOf(hunting(packShare), average, nicheOf(food, average))?.role).toBe(
        "pack hunter",
      );
    });
  });

  it("the recent Food Web is the end Tallies less the start's, and a Species founded since the start counts from 0", () => {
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
});
