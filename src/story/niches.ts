// The Niche rules: a Niche is read from a Species' recent Food Web and the averages of its Boids,
// never stored in the World (ADR 0014).

import type { Tallies } from "../core";

/** Every number the Niche rules use: the cut-offs of the words, and the stretch and distance they are read over. */
export const NICHE_RULES = {
  /** How far back the recent Food Web reaches: two minutes at normal speed. */
  windowTicks: 7_200,
  /** The share of a hunter's kills made with others of its Species that makes it a pack hunter. */
  packShare: 0.5,
  /** Average Mass below which a Species is small, and above which it is large (a Mass-1 Boid is the default Seed's size). */
  smallMass: 0.5,
  largeMass: 2,
  /** How far, in World units, a Boid looks for others of its Species when herding is read. */
  herdingRange: 25,
  /**
   * Average others of its own Species within herdingRange of each Boid at or above which a Species is herding.
   * Fixed on 2026-12-27 in the gap between 1.3 and 1.5 in the closeness values of the 158 Species of the re-read
   * stage 1 baseline (where the dense run of Species that keep apart ends); see
   * docs/superpowers/baselines/2026-12-27-stage-2.md.
   */
  herdingCloseness: 1.4,
  /**
   * A Species living on live Boids that averages a Cruise speed below this (a share of its Sprint
   * speed), and a Stamina Rating below a plain Boid's, is an ambusher. The lower of 0.5 and the slowest baseline
   * hunter's cruise less 0.1, rounded down to 0.05: the 17 hunters ran from 0.81 to 0.98, so no
   * baseline hunter is an ambusher. Fixed on 2026-12-29 against the stage 3 baseline; see
   * docs/superpowers/baselines/2026-12-29-movement-and-drives.md.
   */
  ambusherCruiseSpeed: 0.5,
  /** A plain Boid's Stamina Rating, the default Seed's: an ambusher's average is below it (fixed by the spec). */
  ambusherStaminaRating: 10,
  /**
   * A Species living on live Boids that averages a Stamina Rating above this (a plain Boid's is 10)
   * has the endurance word. The higher of 13 and the deepest baseline hunter's Stamina Rating plus 1,
   * rounded up to 0.5: the 17 hunters ran from 4.5 to 11.0, so no baseline hunter is an endurance
   * hunter. Fixed on 2026-12-29 against the stage 3 baseline; see
   * docs/superpowers/baselines/2026-12-29-movement-and-drives.md.
   */
  enduranceStaminaRating: 13,
  /**
   * How far past a size, herding or movement cut-off, as a share of it, an average must be before
   * the word changes. Without it and holdPoints, a Species near a cut-off changed its label at
   * almost every reading.
   */
  holdShare: 0.1,
  /**
   * How far a new largest food source must lead the held one, as a share of all the Energy kept,
   * before the role changes; and how far the pack share, a share of kills, must pass its cut-off.
   */
  holdPoints: 0.05,
} as const;

/** What one Species ate over a recent stretch, summed over the Species it ate. */
export interface RecentFoodWeb {
  readonly foodKept: number;
  readonly killKept: number;
  readonly carcassKept: number;
  /** Energy kept from Swallowing and from Drinking: meat from live Boids, beside kills. */
  readonly swallowKept: number;
  readonly drinkKept: number;
  readonly kills: number;
  readonly packKills: number;
}

/** What a Species can gain Energy from: Food, its kills, Carcasses, Swallows and drinks. */
export type FoodSource = "food" | "kills" | "carcasses" | "swallows" | "drinks";

/** Every food source, in the order that settles a tie for the largest. */
export const FOOD_SOURCES: readonly FoodSource[] = [
  "food",
  "kills",
  "carcasses",
  "swallows",
  "drinks",
];

/** Every role, in the order they are reported. */
export const NICHE_ROLES = [
  "grazer",
  "hunter",
  "pack hunter",
  "scavenger",
  "swallower",
  "drinker",
] as const;
export type NicheRole = (typeof NICHE_ROLES)[number];

/** How a Species living on live Boids moves, when it moves unlike a plain Boid. */
export type NicheMovement = "ambush" | "endurance";

export interface Niche {
  readonly role: NicheRole;
  readonly size: "small" | "large" | null;
  readonly herding: boolean;
  /** The average others of its own Species near each of its Boids that the herding reading came from. */
  readonly closeness: number;
  /** "ambush" for a slow cruiser that tires quickly, "endurance" for a deep Stamina pool; null otherwise, and for grazers and scavengers. */
  readonly movement: NicheMovement | null;
  /** The shares of what it kept that came from Swallowing and from Drinking. */
  readonly swallowedShare: number;
  readonly drunkShare: number;
  /**
   * "[small|large] [herding] [ambush|endurance] role", e.g. "large herding grazer" or "ambush
   * drinker": two Species share a Niche when their labels match.
   */
  readonly label: string;
}

/** A Species' Food Web summed over the Species it ate. */
function totalFoodWeb(tally: Tallies["foodWeb"][number]): RecentFoodWeb {
  let killKept = 0;
  let carcassKept = 0;
  let swallowKept = 0;
  let drinkKept = 0;
  let kills = 0;
  let packKills = 0;
  for (const meat of tally.meat) {
    killKept += meat.killKept;
    carcassKept += meat.carcassKept;
    swallowKept += meat.swallowKept;
    drinkKept += meat.drinkKept;
    kills += meat.kills;
    packKills += meat.packKills;
  }
  return {
    foodKept: tally.foodKept,
    killKept,
    carcassKept,
    swallowKept,
    drinkKept,
    kills,
    packKills,
  };
}

/** Each Species' Food Web over a stretch of time: the end Tallies less the start's, by Species id. Species absent at the start count from 0. */
export function recentFoodWebOf(start: Tallies, end: Tallies): Map<number, RecentFoodWeb> {
  const before = new Map<number, RecentFoodWeb>();
  for (const tally of start.foodWeb) before.set(tally.speciesId, totalFoodWeb(tally));
  const recent = new Map<number, RecentFoodWeb>();
  for (const tally of end.foodWeb) {
    const now = totalFoodWeb(tally);
    const then = before.get(tally.speciesId);
    recent.set(tally.speciesId, {
      foodKept: now.foodKept - (then?.foodKept ?? 0),
      killKept: now.killKept - (then?.killKept ?? 0),
      carcassKept: now.carcassKept - (then?.carcassKept ?? 0),
      swallowKept: now.swallowKept - (then?.swallowKept ?? 0),
      drinkKept: now.drinkKept - (then?.drinkKept ?? 0),
      kills: now.kills - (then?.kills ?? 0),
      packKills: now.packKills - (then?.packKills ?? 0),
    });
  }
  return recent;
}

/** All the Energy a Species kept, whatever the food source. */
export function energyKeptOf(recent: RecentFoodWeb): number {
  const { foodKept, killKept, carcassKept, swallowKept, drinkKept } = recent;
  return foodKept + killKept + carcassKept + swallowKept + drinkKept;
}

/** The share of the Energy a Species kept that came from each food source; null when it kept nothing. */
export function foodSharesOf(recent: RecentFoodWeb): Record<FoodSource, number> | null {
  const { foodKept, killKept, carcassKept, swallowKept, drinkKept } = recent;
  const kept = energyKeptOf(recent);
  if (kept <= 0) return null;
  return {
    food: foodKept / kept,
    kills: killKept / kept,
    carcasses: carcassKept / kept,
    swallows: swallowKept / kept,
    drinks: drinkKept / kept,
  };
}

/** The food source each role lives on. */
const SOURCE_OF_ROLE: Readonly<Record<NicheRole, FoodSource>> = {
  grazer: "food",
  hunter: "kills",
  "pack hunter": "kills",
  scavenger: "carcasses",
  swallower: "swallows",
  drinker: "drinks",
};

/**
 * The role of the largest food source, a tie going to the earlier in FOOD_SOURCES. A `held` role
 * keeps its source until another clearly leads it.
 */
function roleOf(
  shares: Record<FoodSource, number>,
  recent: RecentFoodWeb,
  held: NicheRole | null,
): NicheRole {
  const largest = FOOD_SOURCES.reduce((best, source) =>
    shares[source] > shares[best] ? source : best,
  );
  const heldSource = held === null ? largest : SOURCE_OF_ROLE[held];
  const clearlyLeads = shares[largest] - shares[heldSource] >= NICHE_RULES.holdPoints;
  switch (clearlyLeads ? largest : heldSource) {
    case "food":
      return "grazer";
    case "kills":
      return recent.kills > 0 && recent.packKills / recent.kills >= packShareFor(held)
        ? "pack hunter"
        : "hunter";
    case "carcasses":
      return "scavenger";
    case "swallows":
      return "swallower";
    case "drinks":
      return "drinker";
  }
}

/** The pack share that makes a hunter a pack hunter: further off for one `held` as either. */
function packShareFor(held: NicheRole | null): number {
  const { packShare, holdPoints } = NICHE_RULES;
  if (held === "hunter") return packShare + holdPoints;
  return held === "pack hunter" ? packShare - holdPoints : packShare;
}

/**
 * The cut-off to judge an average by: moved away from the side it was last read on, so that it has
 * to be clearly past `cutOff` to change sides. `wasAbove` is null at a first reading.
 */
function heldCutOff(cutOff: number, wasAbove: boolean | null): number {
  if (wasAbove === null) return cutOff;
  const margin = 1 + NICHE_RULES.holdShare;
  return wasAbove ? cutOff / margin : cutOff * margin;
}

/** The size word of an average Mass; null for one that is neither small nor large. */
function sizeOf(mass: number, held: Niche | null): Niche["size"] {
  const { smallMass, largeMass } = NICHE_RULES;
  if (mass < heldCutOff(smallMass, held && held.size !== "small")) return "small";
  return mass > heldCutOff(largeMass, held && held.size === "large") ? "large" : null;
}

/** How a Species living on live Boids moves, from its average Cruise speed and Stamina Rating; null for a grazer or scavenger. */
function movementOf(
  role: NicheRole,
  averages: Pick<NicheAverages, "cruiseSpeed" | "staminaRating">,
  held: Niche | null,
): NicheMovement | null {
  if (role === "grazer" || role === "scavenger") return null;
  const { ambusherCruiseSpeed, ambusherStaminaRating, enduranceStaminaRating } = NICHE_RULES;
  // A held grazer or scavenger counts as read without a movement word, so it must be clearly past a cut-off to gain one.
  const wasNoAmbusher = held && held.movement !== "ambush";
  if (
    averages.cruiseSpeed < heldCutOff(ambusherCruiseSpeed, wasNoAmbusher) &&
    averages.staminaRating < heldCutOff(ambusherStaminaRating, wasNoAmbusher)
  ) {
    return "ambush";
  }
  const enduranceCutOff = heldCutOff(enduranceStaminaRating, held && held.movement === "endurance");
  return averages.staminaRating > enduranceCutOff ? "endurance" : null;
}

/** What a Niche is read from besides the Food Web: a Species' averages over its living Boids. */
export interface NicheAverages {
  readonly mass: number;
  readonly closeness: number;
  readonly cruiseSpeed: number;
  readonly staminaRating: number;
}

/**
 * The Niche of a Species from its recent Food Web and its averages; null when it kept nothing.
 * `held` is its Niche at the reading before, whose words change only when clearly past a cut-off;
 * null at a first reading.
 */
export function nicheOf(
  recent: RecentFoodWeb,
  averages: NicheAverages,
  held: Niche | null = null,
): Niche | null {
  const shares = foodSharesOf(recent);
  if (shares === null) return null;
  const role = roleOf(shares, recent, held && held.role);
  const size = sizeOf(averages.mass, held);
  const herding =
    averages.closeness >= heldCutOff(NICHE_RULES.herdingCloseness, held && held.herding);
  const movement = movementOf(role, averages, held);
  return {
    role,
    size,
    herding,
    closeness: averages.closeness,
    movement,
    swallowedShare: shares.swallows,
    drunkShare: shares.drinks,
    label: [size, herding ? "herding" : null, movement, role].filter(Boolean).join(" "),
  };
}
