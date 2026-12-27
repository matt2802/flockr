// The balance harness's Niche reading, apart from its printing so that it can be tested. A Niche is
// read from a Species' Food Web over the closing stretch of a run, never stored in the World.

import type { Tallies } from "../src/core";

/** Every number the Niche rules use. Fixed in stage 1: later stages may only add roles (spec, Measurement). */
export const NICHE_RULES = {
  /** The closing stretch of a run the Food Web is read over: two minutes at normal speed. */
  windowTicks: 7_200,
  /** The share of what a Species kept that makes it a specialist in Food, or in meat. */
  specialistShare: 0.75,
  /** The share of a hunter's kills made with others of its Species that makes it a pack hunter. */
  packShare: 0.5,
  /** Average Mass below which a Species is small, and above which it is large (a Mass-1 Boid is the default Seed's size). */
  smallMass: 0.5,
  largeMass: 2,
  /** Average cohesion Trait at or above which a Species is herding: twice the default Seed's. */
  herdingCohesion: 2,
} as const;

/** What one Species ate over the closing stretch, summed over the Species it ate. */
export interface RecentFoodWeb {
  readonly foodKept: number;
  readonly killKept: number;
  readonly carcassKept: number;
  readonly kills: number;
  readonly packKills: number;
}

export type NicheRole = "grazer" | "hunter" | "pack hunter" | "scavenger" | "omnivore";

export interface Niche {
  readonly role: NicheRole;
  readonly size: "small" | "large" | null;
  readonly herding: boolean;
  /** "[small|large] [herding] role", e.g. "large herding grazer": two Species share a Niche when their labels match. */
  readonly label: string;
}

/** A Species' Food Web summed over the Species it ate. */
function totalFoodWeb(tally: Tallies["foodWeb"][number]): RecentFoodWeb {
  let killKept = 0;
  let carcassKept = 0;
  let kills = 0;
  let packKills = 0;
  for (const meat of tally.meat) {
    killKept += meat.killKept;
    carcassKept += meat.carcassKept;
    kills += meat.kills;
    packKills += meat.packKills;
  }
  return { foodKept: tally.foodKept, killKept, carcassKept, kills, packKills };
}

/** Each Species' Food Web over the closing stretch: the end Tallies less the Tallies at its start, by Species id. Species absent at the start count from 0. */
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
      kills: now.kills - (then?.kills ?? 0),
      packKills: now.packKills - (then?.packKills ?? 0),
    });
  }
  return recent;
}

function roleOf(recent: RecentFoodWeb, kept: number): NicheRole {
  const { specialistShare, packShare } = NICHE_RULES;
  if (recent.foodKept / kept >= specialistShare) return "grazer";
  if ((recent.killKept + recent.carcassKept) / kept >= specialistShare) {
    if (recent.killKept < recent.carcassKept) return "scavenger";
    return recent.kills > 0 && recent.packKills / recent.kills >= packShare
      ? "pack hunter"
      : "hunter";
  }
  return "omnivore";
}

/** The Niche of a Species from its recent Food Web and its ending averages; null when it kept nothing over the closing stretch. */
export function nicheOf(
  recent: RecentFoodWeb,
  averages: { readonly mass: number; readonly cohesionWeight: number },
): Niche | null {
  const kept = recent.foodKept + recent.killKept + recent.carcassKept;
  if (kept <= 0) return null;
  const role = roleOf(recent, kept);
  const size =
    averages.mass < NICHE_RULES.smallMass
      ? "small"
      : averages.mass > NICHE_RULES.largeMass
        ? "large"
        : null;
  const herding = averages.cohesionWeight >= NICHE_RULES.herdingCohesion;
  const label = [size, herding ? "herding" : null, role].filter(Boolean).join(" ");
  return { role, size, herding, label };
}
