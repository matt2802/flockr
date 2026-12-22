import type { BiteLedger } from "./bites";
import { keepBoids, type BoidBuffers } from "./boids";
import { CARCASS_SOURCE, leaveCarcass, type CarcassSupply } from "./carcasses";
import { eatKill } from "./eating";
import { TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { worthAtDeathOf } from "./mass";
import type { RunningTallies } from "./tallies";

/**
 * Why a Boid died: of its wounds, its Health brought to 0 by Bites, or of starvation, its Energy
 * run out. The two stay separate (ADR 0006). A new way to die, such as Hunt, is a new cause here.
 */
export type DeathCause = "wounds" | "starvation";

// Sharing a dead Boid out can leave a hair of it behind through rounding; anything below this
// share of what it was worth counts as eaten.
const LEFTOVER_ROUNDING = 1e-9;

/**
 * Settles every Death of `cause` this tick, by one rule whatever the cause (ADR 0006). Each Boid
 * whose store for that cause has run out (`storeOf`) is worth its meat, Energy left and Gut
 * (`worthAtDeathOf`). If Bites killed it, its killers, found by this tick's `bites`, eat it at once
 * as a Carcass (`eatKill`), sharing it by their Bites if it can't feed them all. Whatever is left
 * becomes its Carcass, the dead Boid is removed, and each Death is tallied by its cause. Killers'
 * Mouthfuls are written down in `tallies.killed`.
 */
export function settleDeaths(
  boids: BoidBuffers,
  cause: DeathCause,
  bites: BiteLedger,
  carcasses: CarcassSupply,
  tallies: Pick<RunningTallies, "deaths" | "killed">,
): void {
  const store = storeOf(boids, cause);
  let deaths = 0;
  for (let i = 0; i < boids.count; i++) {
    if ((store[i] ?? 0) > 0) continue;
    deaths++;
    const worth = worthAtDeathOf(boids.mass[i] ?? 0, boids.energy[i] ?? 0, boids.gut[i] ?? 0);
    const left =
      cause === "wounds"
        ? eatKill(carcasses, CARCASS_SOURCE, i, worth, bites, boids, tallies.killed)
        : worth;
    if (left <= worth * LEFTOVER_ROUNDING) continue;
    leaveCarcass(
      carcasses,
      boids.x[i] ?? 0,
      boids.y[i] ?? 0,
      boids.species[i] ?? 0,
      boids.traits[i * TRAIT_COUNT + TRAIT_INDEX.size] ?? 0,
      left,
    );
  }
  if (deaths === 0) return;
  tallies.deaths[cause] += deaths;
  // Deaths are rare next to ticks, so the closure that compacts the buffers is made only then.
  keepBoids(boids, (i) => (store[i] ?? 0) > 0);
}

/** The store whose running out is a Death of `cause`: Health for wounds, Energy for starvation. */
function storeOf(boids: BoidBuffers, cause: DeathCause): Float64Array {
  return cause === "wounds" ? boids.health : boids.energy;
}
