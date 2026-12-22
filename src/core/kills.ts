import type { BiteLedger } from "./bites";
import { keepBoids, type BoidBuffers } from "./boids";
import { CARCASS_SOURCE, leaveCarcass, type CarcassSupply } from "./carcasses";
import { eatKill } from "./eating";
import { TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { worthAtDeathOf } from "./mass";
import type { MouthfulTally } from "./tallies";

// Sharing a dead Boid out can leave a hair of it behind through rounding; anything below this
// share of what it was worth counts as eaten.
const LEFTOVER_ROUNDING = 1e-9;

/**
 * Settles every Death by Bites this tick (ADR 0006). Each Boid whose Health this tick's Bites
 * brought to 0 is worth its meat, Energy left and Gut (`worthAtDeathOf`). Its killers eat it at
 * once as a Carcass (`eatKill`), by the rule for who may eat any Carcass, sharing it by their Bites
 * if it can't feed them all. Whatever is left, the shares of killers that don't eat among it,
 * becomes its Carcass, and the dead Boid is removed. Run straight after Biting, with its Bites
 * still written down in `bites`, and before Digestion, so a killer starts digesting its kill at
 * once. Each Mouthful is written down in `tally`.
 */
export function eatKills(
  boids: BoidBuffers,
  bites: BiteLedger,
  carcasses: CarcassSupply,
  tally: MouthfulTally,
): void {
  const { health } = boids;
  let deaths = 0;
  for (let v = 0; v < boids.count; v++) {
    if ((health[v] ?? 0) <= 0) deaths++;
  }
  if (deaths === 0) return;
  for (let v = 0; v < boids.count; v++) {
    if ((health[v] ?? 0) > 0) continue;
    const worth = worthAtDeathOf(boids.mass[v] ?? 0, boids.energy[v] ?? 0, boids.gut[v] ?? 0);
    const left = eatKill(carcasses, CARCASS_SOURCE, v, worth, bites, boids, tally);
    if (left <= worth * LEFTOVER_ROUNDING) continue;
    leaveCarcass(
      carcasses,
      boids.x[v] ?? 0,
      boids.y[v] ?? 0,
      boids.species[v] ?? 0,
      boids.traits[v * TRAIT_COUNT + TRAIT_INDEX.size] ?? 0,
      left,
    );
  }
  // Deaths are rare next to ticks, so the closure that compacts the buffers is made only then.
  keepBoids(boids, (i) => (health[i] ?? 0) > 0);
}
