import type { BiteLedger } from "./bites";
import { keepBoids, type BoidBuffers } from "./boids";
import { leaveCarcass, type CarcassSupply } from "./carcasses";
import { carcassShareOf, TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { worthAtDeathOf } from "./mass";
import { mouthfulAskedOf, swallow } from "./mouthfuls";
import type { MouthfulTally } from "./tallies";

// Sharing a dead Boid out can leave a hair of it behind through rounding; anything below this
// share of what it was worth counts as eaten.
const LEFTOVER_ROUNDING = 1e-9;

/**
 * Whether Boid `k`, which Bit a Boid to Death this tick, eats its kill: it is still alive, its
 * Attitude towards Carcasses is to chase (the same as for eating any Carcass, so a herbivore that
 * kills in self-defence moves on), and it isn't already eating, since a Boid eats one thing at a
 * time.
 */
function eatsKill(boids: BoidBuffers, k: number): boolean {
  return (
    (boids.health[k] ?? 0) > 0 &&
    (boids.traits[k * TRAIT_COUNT + TRAIT_INDEX.carcassAttitude] ?? 0) > 0 &&
    (boids.eatingTicksLeft[k] ?? 0) <= 0
  );
}

/** The share of a dead Boid's Energy that Boid `k` keeps, by the carnivore end of its Diet. */
function shareOf(boids: BoidBuffers, k: number): number {
  return carcassShareOf(boids.traits[k * TRAIT_COUNT + TRAIT_INDEX.diet] ?? 0);
}

/**
 * Settles every Death by Bites this tick (ADR 0006). Each Boid whose Health this tick's Bites
 * brought to 0 is worth its meat, Energy left and Gut (`worthAtDeathOf`). Every Boid that Bit it
 * this tick and eats its kill (`eatsKill`) takes a Mouthful of it at once, by the law of any
 * Mouthful, and is held by its Eating Time. If together they ask for more than it is worth, each
 * gets no more than its share by the Health its Bite took, so the Boids that did most of the
 * killing eat most and the order Boids are visited in never changes who gets what. Whatever is
 * left, the shares of killers that don't eat among it, becomes its Carcass, and the dead Boid is
 * removed. Run straight after Biting, with its Bites still written down in `bites`, and before
 * Digestion, so a killer starts digesting its kill at once. Each Mouthful is written down in
 * `tally`.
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
  const { biter, target, wound } = bites;
  for (let v = 0; v < boids.count; v++) {
    if ((health[v] ?? 0) > 0) continue;
    const worth = worthAtDeathOf(boids.mass[v] ?? 0, boids.energy[v] ?? 0, boids.gut[v] ?? 0);
    let wounds = 0;
    let asked = 0;
    for (let b = 0; b < bites.count; b++) {
      if (target[b] !== v) continue;
      wounds += wound[b] ?? 0;
      const k = biter[b] ?? 0;
      if (eatsKill(boids, k)) asked += mouthfulAskedOf(boids, k, worth, shareOf(boids, k));
    }
    let left = worth;
    if (asked > 0) {
      const scarce = asked > worth;
      for (let b = 0; b < bites.count; b++) {
        if (target[b] !== v) continue;
        const k = biter[b] ?? 0;
        if (!eatsKill(boids, k)) continue;
        const share = shareOf(boids, k);
        const wanted = mouthfulAskedOf(boids, k, worth, share);
        const taken = scarce ? Math.min(wanted, (worth * (wound[b] ?? 0)) / wounds) : wanted;
        // A killer with no room for a whole Mouthful takes nothing, so it isn't counted as eating.
        if (!(taken > 0)) continue;
        // A kill is eaten as a Carcass, which has no Food Richness.
        swallow(boids, k, taken, share, 0, tally);
        left -= taken;
      }
    }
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
