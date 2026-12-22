import { appendBoid, deriveFromGenome, keepBoids, type BoidBuffers } from "./boids";
import { leaveCarcass, type CarcassSupply } from "./carcasses";
import type { Environment } from "./environment";
import { mutateTraits, TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { TWO_PI } from "./geometry";
import { heal } from "./health";
import type { Random } from "./random";
import { reproductionEnergyOf } from "./energyCapacity";
import { MOVEMENT_ENERGY_PER_MASS_SPEED_SQUARED } from "./tunables";

/**
 * Charges every Boid for living and for moving, heals every wounded Boid that can pay for it, then
 * removes each Boid that has died, of starvation when its Energy has run out or of its wounds when
 * Bites have brought its Health to 0, leaving its Carcass where it died. The two never drain each
 * other, and a Boid dead of its wounds doesn't heal (ADR 0006). Moving costs Mass × speed²
 * (ADR 0003). Every Boid moves at its full speed each tick unless its Eating Time held it still, so
 * its movement charge depends on its Genome and the Environment alone, never on where it went, and
 * a held Boid pays none (ADR 0005).
 */
export function spendEnergy(
  boids: BoidBuffers,
  environment: Environment,
  carcasses: CarcassSupply,
): void {
  const { energy, health, livingEnergyPerTick, mass, traits, stoodStill } = boids;
  const movingEnergyPerMassSpeedSquared =
    MOVEMENT_ENERGY_PER_MASS_SPEED_SQUARED * environment.movementCost;
  let deaths = 0;
  for (let i = 0; i < boids.count; i++) {
    const speed = stoodStill[i] === 1 ? 0 : (traits[i * TRAIT_COUNT + TRAIT_INDEX.speed] ?? 0);
    const moving = (mass[i] ?? 0) * speed * speed * movingEnergyPerMassSpeedSquared;
    const left = heal(boids, i, (energy[i] ?? 0) - (livingEnergyPerTick[i] ?? 0) - moving);
    energy[i] = left;
    if (left <= 0 || (health[i] ?? 0) <= 0) deaths++;
  }
  // Deaths are rare next to ticks, so the closure that compacts the buffers is made only then.
  if (deaths === 0) return;
  keepBoids(boids, (i) => {
    const left = energy[i] ?? 0;
    if (left > 0 && (health[i] ?? 0) > 0) return true;
    leaveCarcass(
      carcasses,
      boids.x[i] ?? 0,
      boids.y[i] ?? 0,
      boids.species[i] ?? 0,
      traits[i * TRAIT_COUNT + TRAIT_INDEX.size] ?? 0,
      left,
      boids.gut[i] ?? 0,
    );
    return false;
  });
}

/**
 * Splits every Boid with enough Energy for its Mass into itself and a Child of its Species, sharing
 * the Energy evenly so none is made or lost. The Child's Genome is its parent's with Mutations at the
 * Environment's mutation rate. It starts where its parent is, facing a random way so the two part.
 * Children made this tick wait until the next to reproduce in turn. Called in the hot path, so a
 * Child's Genome is written straight into its buffers, with nothing allocated. `speciate` is shown
 * every Child once it is complete, and may move it into a new Species it founds.
 */
export function reproduceBoids(
  boids: BoidBuffers,
  environment: Environment,
  random: Random,
  speciate: (parent: number, child: number) => void,
): void {
  const parents = boids.count;
  for (let i = 0; i < parents; i++) {
    const energy = boids.energy[i] ?? 0;
    if (energy < reproductionEnergyOf(boids.mass[i] ?? 0)) continue;
    const shared = energy / 2;
    boids.energy[i] = shared;
    const child = appendBoid(
      boids,
      boids.species[i] ?? 0,
      shared,
      boids.x[i] ?? 0,
      boids.y[i] ?? 0,
      0,
      (boids.lineageDepth[i] ?? 0) + 1,
    );
    // Read after appending, which may have replaced the buffer to fit the Child.
    const { traits } = boids;
    mutateTraits(traits, i * TRAIT_COUNT, child * TRAIT_COUNT, environment.mutationRate, random);
    deriveFromGenome(boids, child);
    boids.heading[child] = random() * TWO_PI;
    speciate(i, child);
  }
}
