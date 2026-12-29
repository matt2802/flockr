import { appendBoid, deriveFromGenome, type BoidBuffers } from "./boids";
import { wasHeldThisTick } from "./eating";
import type { Environment } from "./environment";
import { mutateTraits, TRAIT_COUNT } from "./genome";
import { TWO_PI } from "./geometry";
import { heal } from "./health";
import { reproductionEnergyOf, upkeepEnergyPerTickOf } from "./mass";
import type { Random } from "./random";
import { pullTowardsPower } from "./ratings";
import type { RunningTallies } from "./tallies";
import { DEFAULT_ENVIRONMENT, POWER_PULL_AT_DEFAULT_MUTATION } from "./tunables";

/**
 * Charges every Boid its Upkeep and heals every wounded Boid that can pay for it. A Boid whose
 * Energy this runs out has starved, and dies when Deaths by starvation are next settled
 * (`settleDeaths`). Every Boid moves at its full speed each tick unless its Eating Time held it
 * still, so its Upkeep depends on its Genome and the Environment alone, never on where it went,
 * and a held Boid pays nothing for moving (ADR 0005).
 */
export function spendEnergy(boids: BoidBuffers, environment: Environment): void {
  const { energy, livingEnergyPerTick, mass, sprintSpeed: speeds } = boids;
  const { movementCost } = environment;
  for (let i = 0; i < boids.count; i++) {
    const speed = wasHeldThisTick(boids, i) ? 0 : (speeds[i] ?? 0);
    const upkeep = upkeepEnergyPerTickOf(
      livingEnergyPerTick[i] ?? 0,
      mass[i] ?? 0,
      speed,
      movementCost,
    );
    energy[i] = heal(boids, i, (energy[i] ?? 0) - upkeep);
  }
}

/**
 * Splits every Boid with enough Energy for its Mass into itself and a Child of its Species, sharing
 * the Energy evenly so none is made or lost. The Child's Genome is its parent's with Mutations at the
 * Environment's mutation rate. It starts where its parent is, facing a random way so the two part.
 * Children made this tick wait until the next to reproduce in turn. Called in the hot path, so a
 * Child's Genome is written straight into its buffers, with nothing allocated. `speciate` is shown
 * every Child once it is complete, and may move it into a new Species it founds. Each Child is
 * counted in `tally`.
 */
export function reproduceBoids(
  boids: BoidBuffers,
  environment: Environment,
  random: Random,
  speciate: (parent: number, child: number) => void,
  tally: Pick<RunningTallies, "reproductions">,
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
    // The rest of Mutation: the Child's Power pulled towards 100. Done here, not in `mutateTraits`,
    // because ratings.ts reads genome.ts at load. A rate of zero leaves an exact copy.
    if (environment.mutationRate > 0) {
      const share = Math.min(
        1,
        (POWER_PULL_AT_DEFAULT_MUTATION * environment.mutationRate) /
          DEFAULT_ENVIRONMENT.mutationRate,
      );
      pullTowardsPower(traits, child * TRAIT_COUNT, share);
    }
    deriveFromGenome(boids, child);
    boids.heading[child] = random() * TWO_PI;
    speciate(i, child);
    tally.reproductions++;
  }
}
