import { recordBittenToDeath, type BiteLedger } from "./bites";
import { keepBoids, type BoidBuffers } from "./boids";
import { leaveCarcass, NO_KILLERS, type CarcassSupply } from "./carcasses";
import { eatKill } from "./eating";
import { TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { worthAtDeathOf } from "./mass";
import { tallyKill, type RunningTallies } from "./tallies";
import type { TickSpecies } from "./tick";

/**
 * Why a Boid died: of its wounds, its Health brought to 0 by Bites, or of starvation, its Energy
 * run out. The two stay separate (ADR 0006). A new way to die, such as Hunt, is a new cause here.
 */
export type DeathCause = "wounds" | "starvation";

// Sharing a dead Boid out can leave a hair of it behind through rounding; anything below this
// share of what it was worth counts as eaten.
const LEFTOVER_ROUNDING = 1e-9;

/**
 * Settles every Death by wounds this tick: each Boid whose Health Bites have brought to 0. Its
 * killers, found by this tick's `bites`, eat it at once as a Carcass (`eatKill`), sharing it by
 * their Bites if it can't feed them all, and it leaves the rest. Each one Bitten this tick, as
 * all but a Boid placed already dead are, is written down in `bites` as Bitten to Death, so its
 * flockmates that saw it are still alarmed once it is gone (`recordBittenToDeath`).
 */
export function settleDeathsByWounds(
  boids: BoidBuffers,
  bites: BiteLedger,
  carcasses: CarcassSupply,
  tallies: Pick<RunningTallies, "deaths" | "killed" | "foodWeb">,
  species: Pick<TickSpecies, "died">,
): void {
  settleDeaths(boids, "wounds", boids.health, bites, carcasses, tallies, species);
}

/**
 * Tallies the kill of Boid `victim` against each Species with a Boid that Bit it this tick, as a
 * pack kill if two or more of them did. Returns the Species that killed it, whose Mouthfuls of its
 * Carcass count as eating its kill: the one whose Bites took the most Health from it this tick, the
 * lower id if two took as much, or `NO_KILLERS` if none Bit it. Counts in the Food Web's scratch
 * buffers, which it leaves all 0, so it allocates nothing.
 */
function tallyKillsOf(
  victim: number,
  bites: BiteLedger,
  species: Int32Array,
  web: RunningTallies["foodWeb"],
): number {
  const { biter, target, wound } = bites;
  const { biters, woundsBy } = web;
  for (let b = 0; b < bites.count; b++) {
    if (target[b] !== victim) continue;
    const s = species[biter[b] ?? 0] ?? 0;
    biters[s] = (biters[s] ?? 0) + 1;
    woundsBy[s] = (woundsBy[s] ?? 0) + (wound[b] ?? 0);
  }
  let killedBy = NO_KILLERS;
  let mostWounds = 0;
  for (let b = 0; b < bites.count; b++) {
    if (target[b] !== victim) continue;
    const s = species[biter[b] ?? 0] ?? 0;
    const count = biters[s] ?? 0;
    if (count === 0) continue;
    tallyKill(web, s, species[victim] ?? 0, count);
    const wounds = woundsBy[s] ?? 0;
    if (killedBy === NO_KILLERS || wounds > mostWounds || (wounds === mostWounds && s < killedBy)) {
      killedBy = s;
      mostWounds = wounds;
    }
    biters[s] = 0;
    woundsBy[s] = 0;
  }
  return killedBy;
}

/** Settles every Death by starvation this tick: each Boid whose Energy has run out. */
export function settleStarvations(
  boids: BoidBuffers,
  carcasses: CarcassSupply,
  tallies: Pick<RunningTallies, "deaths" | "killed" | "foodWeb">,
  species: Pick<TickSpecies, "died">,
): void {
  settleDeaths(boids, "starvation", boids.energy, null, carcasses, tallies, species);
}

/**
 * Settles every Death of `cause` this tick, by one rule whatever the cause (ADR 0006). Each Boid
 * whose `store` for that cause has run out is worth its meat, Energy left and Gut
 * (`worthAtDeathOf`). Its killers eat it first if Bites killed it, which only Deaths by wounds pass
 * `bites` to find. Whatever is left becomes its Carcass, which remembers the Species that killed
 * it, if any (`tallyKillsOf`). The dead Boid is removed, `species` is
 * told of it, and each Death is tallied by its cause. Killers' Mouthfuls are written down in `tallies.killed`.
 */
function settleDeaths(
  boids: BoidBuffers,
  cause: DeathCause,
  store: Float64Array,
  bites: BiteLedger | null,
  carcasses: CarcassSupply,
  tallies: Pick<RunningTallies, "deaths" | "killed" | "foodWeb">,
  species: Pick<TickSpecies, "died">,
): void {
  let deaths = 0;
  for (let i = 0; i < boids.count; i++) {
    if ((store[i] ?? 0) > 0) continue;
    deaths++;
    species.died(boids.species[i] ?? 0);
    if (bites && boids.bitten[i] === 1) {
      // The record keeps the Species the Boid died in. If a split later this Tick moves its
      // flockmates into the new Species, they miss this one Alarm: accepted, as a split falls on
      // one Tick in SPECIATION_CHECK_TICKS.
      recordBittenToDeath(bites, boids.x[i] ?? 0, boids.y[i] ?? 0, boids.species[i] ?? 0);
    }
    const worth = worthAtDeathOf(boids.mass[i] ?? 0, boids.energy[i] ?? 0, boids.gut[i] ?? 0);
    const killedBy = bites ? tallyKillsOf(i, bites, boids.species, tallies.foodWeb) : NO_KILLERS;
    const left = bites
      ? eatKill(carcasses, i, worth, bites, boids, tallies.killed, tallies.foodWeb)
      : worth;
    if (left <= worth * LEFTOVER_ROUNDING) continue;
    leaveCarcass(
      carcasses,
      boids.x[i] ?? 0,
      boids.y[i] ?? 0,
      boids.species[i] ?? 0,
      boids.traits[i * TRAIT_COUNT + TRAIT_INDEX.size] ?? 0,
      left,
      killedBy,
    );
  }
  if (deaths === 0) return;
  tallies.deaths[cause] += deaths;
  // Deaths are rare next to ticks, so the closure that compacts the buffers is made only then.
  keepBoids(boids, (i) => (store[i] ?? 0) > 0);
}
