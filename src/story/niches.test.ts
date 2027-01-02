import { describe, expect, it } from "vitest";
import type { Tallies } from "../core";
import { STANDOUT_RULES, type Bars } from "./bars";
import {
  NICHE_RULES,
  foodSharesOf,
  nicheOf,
  recentFoodWebOf,
  type Niche,
  type NicheAverages,
  type RecentFoodWeb,
} from "./niches";

function recent(given: Partial<RecentFoodWeb> = {}): RecentFoodWeb {
  return {
    foodKept: 0,
    killKept: 0,
    carcassKept: 0,
    swallowKept: 0,
    kills: 0,
    packKills: 0,
    ...given,
  };
}

const PLAIN: Bars = { speed: 10, bite: 10, sight: 10, toughness: 10, size: 10 };
const average: NicheAverages = { mass: 1, closeness: 0, bars: PLAIN };

/** The Niche of a Species that kept only Food, with a plain Boid's bars where none is given. */
const nicheGrazing = (bars: Partial<Bars>, closeness = 0, held: Niche | null = null) =>
  nicheOf(recent({ foodKept: 100 }), { ...average, closeness, bars: { ...PLAIN, ...bars } }, held);
const grazing = (bars: Partial<Bars>, closeness = 0, held: Niche | null = null) =>
  nicheGrazing(bars, closeness, held)?.role;

/** The role of a Species that lives on its kills. */
const hunting = (
  { kills, packKills }: { readonly kills: number; readonly packKills: number },
  held: Niche | null = null,
) => nicheOf(recent({ killKept: 100, kills, packKills }), average, held)?.role;

describe("Niches", () => {
  it("a Species that kept nothing has no Niche and no food shares", () => {
    expect(nicheOf(recent(), average)).toBeNull();
    expect(foodSharesOf(recent())).toBeNull();
  });

  it("the food source a Species gained the most from decides its role", () => {
    const role = (given: Partial<RecentFoodWeb>) => nicheOf(recent(given), average)?.role;
    expect(role({ foodKept: 40, killKept: 30, carcassKept: 30 })).toBe("grazer");
    expect(role({ foodKept: 30, killKept: 40, carcassKept: 30, kills: 5 })).toBe("solo hunter");
    expect(role({ killKept: 40, foodKept: 30, kills: 4, packKills: 2 })).toBe("pack hunter");
    expect(role({ foodKept: 30, carcassKept: 40, killKept: 30 })).toBe("scavenger");
    expect(role({ foodKept: 30, swallowKept: 40, killKept: 30 })).toBe("swallower");
  });

  it("a tie goes to the earlier of Food, kills, Carcasses and Swallowing", () => {
    const role = (given: Partial<RecentFoodWeb>) => nicheOf(recent(given), average)?.role;
    expect(role({ foodKept: 50, killKept: 50 })).toBe("grazer");
    expect(role({ killKept: 50, carcassKept: 50 })).toBe("solo hunter");
    expect(role({ carcassKept: 50, swallowKept: 50 })).toBe("scavenger");
  });

  it("45% of its kills with its pack make a pack hunter, and fewer a solo hunter", () => {
    expect(hunting({ kills: 20, packKills: 9 })).toBe("pack hunter");
    expect(hunting({ kills: 20, packKills: 8 })).toBe("solo hunter");
  });

  it("names a grazer by the first that fits: herd, darter, tank, grazer", () => {
    expect(grazing({ speed: 13, toughness: 13 }, NICHE_RULES.herdingCloseness)).toBe("herd grazer");
    expect(grazing({ speed: 12.5 })).toBe("darter");
    expect(grazing({ size: 12.5 })).toBe("tank grazer");
    expect(grazing({ toughness: 12.5 })).toBe("tank grazer");
    expect(grazing({ speed: 12.4, size: 12.4 })).toBe("grazer");
  });

  it("only a Species living on Food is named as a grazer", () => {
    const fast = { ...average, closeness: 3, bars: { ...PLAIN, speed: 16, size: 16 } };

    expect(nicheOf(recent({ carcassKept: 100 }), fast)?.role).toBe("scavenger");
  });

  it("both darter and tank: the higher bar, and darter on a tie", () => {
    expect(grazing({ speed: 13, size: 15 })).toBe("tank grazer");
    expect(grazing({ speed: 15, size: 13 })).toBe("darter");
    expect(grazing({ speed: 14, toughness: 14 })).toBe("darter");
  });

  it("size and herding prefix the label", () => {
    const food = recent({ foodKept: 100 });
    const scraps = recent({ carcassKept: 100 });
    const herding = NICHE_RULES.herdingCloseness;
    expect(nicheOf(scraps, { ...average, mass: 2.5, closeness: herding })?.label).toBe(
      "large herding scavenger",
    );
    expect(nicheOf(food, { ...average, mass: 0.4, closeness: herding - 0.01 })?.label).toBe(
      "small grazer",
    );
    expect(nicheOf(food, average)?.label).toBe("grazer");
  });

  it("drops the word its role already says", () => {
    const herding = NICHE_RULES.herdingCloseness;
    const heavy = { ...average, mass: 3, bars: { ...PLAIN, size: 15 } };
    const labelOf = (web: RecentFoodWeb, averages: NicheAverages) => nicheOf(web, averages)?.label;
    const food = recent({ foodKept: 100 });

    expect(labelOf(food, heavy)).toBe("tank grazer");
    expect(labelOf(food, { ...heavy, closeness: herding })).toBe("large herd grazer");
    expect(labelOf(recent({ carcassKept: 100 }), { ...heavy, closeness: herding })).toBe(
      "large herding scavenger",
    );
    // A darter's role says nothing of its size.
    expect(labelOf(food, { ...heavy, bars: { ...PLAIN, speed: 16, size: 15 } })).toBe(
      "large darter",
    );
  });

  it("an average Mass of exactly 0.5 or exactly 2 gives no size", () => {
    const food = recent({ foodKept: 100 });
    expect(nicheOf(food, { ...average, mass: 0.5 })?.size).toBeNull();
    expect(nicheOf(food, { ...average, mass: 2 })?.size).toBeNull();
  });

  it("a Species living on its kills with no kills tallied is a solo hunter", () => {
    expect(nicheOf(recent({ killKept: 100 }), average)?.role).toBe("solo hunter");
  });

  it("reports the share of what a Species kept that came from each food source", () => {
    const mixed = recent({
      foodKept: 100,
      killKept: 40,
      carcassKept: 30,
      swallowKept: 30,
    });

    expect(foodSharesOf(mixed)).toEqual({
      food: 0.5,
      kills: 0.2,
      carcasses: 0.15,
      swallows: 0.15,
    });
    const niche = nicheOf(mixed, average);
    expect(niche?.swallowedShare).toBe(0.15);
  });

  describe("near a cut-off", () => {
    const { holdShare, holdPoints, smallMass, largeMass, herdingCloseness, packShare } =
      NICHE_RULES;
    const { strength } = STANDOUT_RULES;
    const food = recent({ foodKept: 100 });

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

    it("a solo hunter and a pack hunter change into each other only when the pack share is clearly past its cut-off", () => {
      const share = (of: number) => ({ kills: 100, packKills: Math.round(of * 100) });
      const niche = (of: number) => nicheOf(recent({ killKept: 100, ...share(of) }), average, null);
      const lone = niche(0);
      const pack = niche(1);

      expect(hunting(share(packShare + holdPoints - 0.01), lone)).toBe("solo hunter");
      expect(hunting(share(packShare + holdPoints + 0.01), lone)).toBe("pack hunter");
      expect(hunting(share(packShare - holdPoints + 0.01), pack)).toBe("pack hunter");
      expect(hunting(share(packShare - holdPoints - 0.01), pack)).toBe("solo hunter");
      // One that hunted neither way before is read as at first.
      expect(hunting(share(packShare), nicheOf(food, average))).toBe("pack hunter");
    });

    it("a grazer becomes a darter or a tank, or stops being one, only when clearly past the line", () => {
      const grazer = nicheGrazing({});
      for (const [bar, role] of [
        ["speed", "darter"],
        ["size", "tank grazer"],
        ["toughness", "tank grazer"],
      ] as const) {
        const held = nicheGrazing({ [bar]: strength * 1.2 });
        expect(held?.role).toBe(role);
        expect(grazing({ [bar]: upTo(strength) }, 0, grazer)).toBe("grazer");
        expect(grazing({ [bar]: wellAbove(strength) }, 0, grazer)).toBe(role);
        expect(grazing({ [bar]: downTo(strength) }, 0, held)).toBe(role);
        expect(grazing({ [bar]: wellBelow(strength) }, 0, held)).toBe("grazer");
      }
    });

    it("a herd grazer stays one until its closeness is clearly past the cut-off", () => {
      const herd = nicheGrazing({}, herdingCloseness * 2);
      const darter = nicheGrazing({ speed: 16 });

      expect(grazing({}, downTo(herdingCloseness), herd)).toBe("herd grazer");
      expect(grazing({}, wellBelow(herdingCloseness), herd)).toBe("grazer");
      expect(grazing({ speed: 16 }, upTo(herdingCloseness), darter)).toBe("darter");
      expect(grazing({ speed: 16 }, wellAbove(herdingCloseness), darter)).toBe("herd grazer");
    });

    it("one whose two bars are close keeps the label it has", () => {
      const tank = nicheGrazing({ speed: 14, size: 14.2 });
      expect(tank?.role).toBe("tank grazer");
      expect(grazing({ speed: 14.4, size: 14.2 }, 0, tank)).toBe("tank grazer");
      expect(grazing({ speed: 16, size: 14.2 }, 0, tank)).toBe("darter");

      const darter = nicheGrazing({ speed: 14.2, size: 14 });
      expect(darter?.role).toBe("darter");
      expect(grazing({ speed: 14.2, size: 14.4 }, 0, darter)).toBe("darter");
      expect(grazing({ speed: 14.2, size: 16 }, 0, darter)).toBe("tank grazer");
    });

    it("a held darter or tank that no longer fits at all is let go, however near the other bar", () => {
      const darter = nicheGrazing({ speed: 15 });
      const tank = nicheGrazing({ size: 15 });
      const gone = wellBelow(strength);

      // The other is clearly past the line, though not clearly past the bar it held.
      expect(grazing({ speed: gone, size: 14 }, 0, darter)).toBe("tank grazer");
      expect(grazing({ speed: 14, size: gone }, 0, tank)).toBe("darter");
      // The other is not yet clearly past the line, so neither fits.
      expect(grazing({ speed: gone, size: upTo(strength) }, 0, darter)).toBe("grazer");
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
            kills: 5,
            packKills: 2,
          },
          {
            speciesId: 2,
            killKept: 3,
            carcassKept: 0,
            swallowKept: 3,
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
      kills: 4,
      packKills: 1,
    });
    expect(web.get(1)).toEqual(recent({ foodKept: 7 }));
  });
});
