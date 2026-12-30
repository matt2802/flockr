// The balance harness's Niche reading, apart from its printing so that it can be tested. A Niche is
// read from a Species' Food Web over the closing stretch of a run, never stored in the World.

import type { Tallies, WorldSnapshot } from "../src/core";

/**
 * Every number the Niche rules use. Fixed in stage 1: later stages may only add labels for what
 * didn't exist before (spec, Measurement), as stage 3 adds the movement words and stage 4 the
 * feeding words.
 */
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
  /** How far, in World units, a Boid looks for others of its Species when the harness reads herding. */
  herdingRange: 25,
  /**
   * Average others of its own Species within herdingRange of each Boid at or above which a Species is herding.
   * Fixed on 2026-12-27 in the gap between 1.3 and 1.5 in the closeness values of the 158 Species of the re-read
   * stage 1 baseline (where the dense run of Species that keep apart ends); see
   * docs/superpowers/baselines/2026-12-27-stage-2.md.
   */
  herdingCloseness: 1.4,
  /**
   * A hunter or pack hunter averaging a Cruise speed below this (a share of its Sprint speed), and a
   * Stamina Rating below a plain Boid's, is an ambusher. The lower of 0.5 and the slowest baseline
   * hunter's cruise less 0.1, rounded down to 0.05: the 17 hunters ran from 0.81 to 0.98, so no
   * baseline hunter is an ambusher. Fixed on 2026-12-29 against the stage 3 baseline; see
   * docs/superpowers/baselines/2026-12-29-movement-and-drives.md.
   */
  ambusherCruiseSpeed: 0.5,
  /** A plain Boid's Stamina Rating, the default Seed's: an ambusher's average is below it (fixed by the spec). */
  ambusherStaminaRating: 10,
  /**
   * A hunter or pack hunter averaging a Stamina Rating above this (a plain Boid's is 10) is an
   * endurance hunter. The higher of 13 and the deepest baseline hunter's Stamina Rating plus 1,
   * rounded up to 0.5: the 17 hunters ran from 4.5 to 11.0, so no baseline hunter is an endurance
   * hunter. Fixed on 2026-12-29 against the stage 3 baseline; see
   * docs/superpowers/baselines/2026-12-29-movement-and-drives.md.
   */
  enduranceStaminaRating: 13,
  /**
   * The share of what a Species kept that came from Swallowing, at or above which it is a
   * swallower. The higher of a quarter (spec) and the highest baseline share rounded up to the next
   * 0.05 above it: the baseline's living Species swallowed up to 92.8% of what they kept
   * (Archipelago, 2×), so no baseline Species is a swallower. Fixed on 2026-12-29 against the
   * stage 4 baseline before the retune; see the stage 4 baseline of 2026-12-29 in
   * docs/superpowers/baselines/ (its name holds an Avoid word, so it isn't spelled out here).
   */
  swallowerShare: 0.95,
  /**
   * The same for Drinking: a drinker. The baseline's living Species drank at most 1.5% of what they
   * kept (Canyons, 0.5×), so it stays at a quarter. Fixed on 2026-12-29 against the stage 4
   * baseline before the retune; see the stage 4 baseline of 2026-12-29 in docs/superpowers/baselines/.
   */
  drinkerShare: 0.25,
} as const;

/** What one Species ate over the closing stretch, summed over the Species it ate. */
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

export type NicheRole = "grazer" | "hunter" | "pack hunter" | "scavenger" | "omnivore";

/** How a hunter or pack hunter moves, when it moves unlike a plain Boid. */
export type NicheMovement = "ambusher" | "endurance";

export interface Niche {
  readonly role: NicheRole;
  readonly size: "small" | "large" | null;
  readonly herding: boolean;
  /** The average others of its own Species near each of its Boids that the herding reading came from. */
  readonly closeness: number;
  /** "ambusher" for a slow-cruising hunter that tires quickly, "endurance" for one with a deep Stamina pool; null otherwise, and for every other role. */
  readonly movement: NicheMovement | null;
  /** The shares of what it kept that came from Swallowing and from Drinking. */
  readonly swallowedShare: number;
  readonly drunkShare: number;
  /** Whether those shares reach NICHE_RULES' swallower and drinker shares. */
  readonly swallower: boolean;
  readonly drinker: boolean;
  /**
   * "[small|large] [herding] [ambusher|endurance] [swallower] [drinker] role", e.g. "large herding
   * grazer" or "large swallower omnivore": two Species share a Niche when their labels match.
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
      swallowKept: now.swallowKept - (then?.swallowKept ?? 0),
      drinkKept: now.drinkKept - (then?.drinkKept ?? 0),
      kills: now.kills - (then?.kills ?? 0),
      packKills: now.packKills - (then?.packKills ?? 0),
    });
  }
  return recent;
}

/** Energy a Species kept from live Boids: its kills, and what it swallowed and drank. */
function liveMeatOf(recent: RecentFoodWeb): number {
  return recent.killKept + recent.swallowKept + recent.drinkKept;
}

function roleOf(recent: RecentFoodWeb, kept: number): NicheRole {
  const { specialistShare, packShare } = NICHE_RULES;
  if (recent.foodKept / kept >= specialistShare) return "grazer";
  const liveMeat = liveMeatOf(recent);
  if ((liveMeat + recent.carcassKept) / kept >= specialistShare) {
    if (liveMeat < recent.carcassKept) return "scavenger";
    return recent.kills > 0 && recent.packKills / recent.kills >= packShare
      ? "pack hunter"
      : "hunter";
  }
  return "omnivore";
}

/** Per Species id, the average number of other Boids of its own Species within `range` of each of its Boids, wrapping across edges when the World wraps. Species with no Boids are absent. */
export function closenessOf(
  snapshot: Pick<WorldSnapshot, "boids" | "width" | "height" | "wraparound">,
  range: number,
): Map<number, number> {
  const { boids, width, height, wraparound } = snapshot;
  const near = (offset: number, size: number): number =>
    wraparound ? offset - size * Math.round(offset / size) : offset;
  const neighbours = new Map<number, { boids: number; others: number }>();
  for (const boid of boids) {
    let count = 0;
    for (const other of boids) {
      if (other === boid || other.speciesId !== boid.speciesId) continue;
      const dx = near(other.x - boid.x, width);
      const dy = near(other.y - boid.y, height);
      if (dx * dx + dy * dy <= range * range) count++;
    }
    const sum = neighbours.get(boid.speciesId) ?? { boids: 0, others: 0 };
    sum.boids++;
    sum.others += count;
    neighbours.set(boid.speciesId, sum);
  }
  const closeness = new Map<number, number>();
  for (const [speciesId, sum] of neighbours) closeness.set(speciesId, sum.others / sum.boids);
  return closeness;
}

/** How a hunter or pack hunter moves, from its average Cruise speed and Stamina Rating; null for every other role. */
function movementOf(
  role: NicheRole,
  averages: { readonly cruiseSpeed: number; readonly staminaRating: number },
): NicheMovement | null {
  if (role !== "hunter" && role !== "pack hunter") return null;
  const { ambusherCruiseSpeed, ambusherStaminaRating, enduranceStaminaRating } = NICHE_RULES;
  if (
    averages.cruiseSpeed < ambusherCruiseSpeed &&
    averages.staminaRating < ambusherStaminaRating
  ) {
    return "ambusher";
  }
  return averages.staminaRating > enduranceStaminaRating ? "endurance" : null;
}

/** What a Niche is read from besides the Food Web: a Species' averages over its living Boids. */
export interface NicheAverages {
  readonly mass: number;
  readonly closeness: number;
  readonly cruiseSpeed: number;
  readonly staminaRating: number;
}

/** The Niche of a Species from its recent Food Web and its ending averages; null when it kept nothing over the closing stretch. */
export function nicheOf(recent: RecentFoodWeb, averages: NicheAverages): Niche | null {
  const kept = recent.foodKept + liveMeatOf(recent) + recent.carcassKept;
  if (kept <= 0) return null;
  const role = roleOf(recent, kept);
  const size =
    averages.mass < NICHE_RULES.smallMass
      ? "small"
      : averages.mass > NICHE_RULES.largeMass
        ? "large"
        : null;
  const herding = averages.closeness >= NICHE_RULES.herdingCloseness;
  const movement = movementOf(role, averages);
  const swallowedShare = recent.swallowKept / kept;
  const drunkShare = recent.drinkKept / kept;
  const swallower = swallowedShare >= NICHE_RULES.swallowerShare;
  const drinker = drunkShare >= NICHE_RULES.drinkerShare;
  const label = [
    size,
    herding ? "herding" : null,
    movement,
    swallower ? "swallower" : null,
    drinker ? "drinker" : null,
    role,
  ]
    .filter(Boolean)
    .join(" ");
  return {
    role,
    size,
    herding,
    closeness: averages.closeness,
    movement,
    swallowedShare,
    drunkShare,
    swallower,
    drinker,
    label,
  };
}
