import { appendBoid, deriveFromGenome, dietOf, type BoidBuffers } from "./boids";
import type { Environment } from "./environment";
import { mutateTraits, TRAIT_COUNT } from "./genome";
import { TWO_PI } from "./geometry";
import { burnHealth, heal } from "./health";
import { gestationTicksOf, reproductionEnergyOf, upkeepEnergyPerTickOf } from "./mass";
import { speedMovedOf } from "./movement";
import type { Random } from "./random";
import { pullTowardsPower } from "./ratings";
import type { RunningTallies } from "./tallies";
import { DEFAULT_ENVIRONMENT, POWER_PULL_AT_DEFAULT_MUTATION } from "./tunables";

/**
 * Charges every Boid its Upkeep and heals every wounded Boid that can pay for it. A Boid whose
 * Energy this runs out is starving: it burns Health for the rest (`burnHealth`) and heals nothing,
 * and if that takes the last of its Health it dies when Deaths by starvation are next settled
 * (`settleStarvations`). Moving is charged at the speed the Boid chose this tick, sprint or cruise
 * (`speedMovedOf`), before Thicket slows it, so Thicket never makes moving cheaper; a Boid its
 * Eating Time held still pays nothing for moving (ADR 0005).
 */
export function spendEnergy(boids: BoidBuffers, environment: Environment): void {
  const { energy, livingEnergyPerTick, mass } = boids;
  const { movementCost } = environment;
  for (let i = 0; i < boids.count; i++) {
    const speed = speedMovedOf(boids, i);
    const upkeep = upkeepEnergyPerTickOf(
      livingEnergyPerTick[i] ?? 0,
      mass[i] ?? 0,
      speed,
      movementCost,
    );
    const left = (energy[i] ?? 0) - upkeep;
    if (left > 0) {
      energy[i] = heal(boids, i, left);
    } else {
      energy[i] = 0;
      burnHealth(boids, i, -left);
    }
  }
}

/**
 * Splits every Boid with enough Energy for its Mass, and past its Gestation, into itself and a
 * Child of its Species, sharing the Energy evenly so none is made or lost, banked Energy included.
 * Each Boid's Gestation counts down a tick first; one with Energy enough but Gestation left waits,
 * and is counted in `tally.gestationWaits`. The parent and the Child then each start a gestation
 * time of their own Mass, so a Child born near the threshold to a parent that banked Energy can't
 * reproduce at once. The Child has its parent's Diet, and its Traits with Mutations at the
 * Environment's mutation rate. It starts where its parent is, facing a random way so the two part.
 * Called in the hot path, so a Child's Genome is written straight into its buffers, with nothing
 * allocated. `born` is told of every Child once it is complete; a Child always belongs to its
 * parent's Species. Each Child is counted in `tally`.
 */
export function reproduceBoids(
  boids: BoidBuffers,
  environment: Environment,
  random: Random,
  born: (child: number) => void,
  tally: Pick<RunningTallies, "reproductions" | "gestationWaits">,
): void {
  const parents = boids.count;
  for (let i = 0; i < parents; i++) {
    // Read from `boids` each time: appending a Child may replace any buffer to fit it.
    const gestationLeft = Math.max(0, (boids.gestationTicksLeft[i] ?? 0) - 1);
    boids.gestationTicksLeft[i] = gestationLeft;
    const energy = boids.energy[i] ?? 0;
    if (energy < reproductionEnergyOf(boids.mass[i] ?? 0)) continue;
    if (gestationLeft > 0) {
      tally.gestationWaits++;
      continue;
    }
    const shared = energy / 2;
    boids.energy[i] = shared;
    const child = appendBoid(
      boids,
      boids.species[i] ?? 0,
      boids.carnivore[i] === 1,
      shared,
      boids.x[i] ?? 0,
      boids.y[i] ?? 0,
      0,
      (boids.lineageDepth[i] ?? 0) + 1,
    );
    // Read after appending, which may have replaced the buffer to fit the Child.
    const { traits } = boids;
    mutateTraits(
      traits,
      i * TRAIT_COUNT,
      child * TRAIT_COUNT,
      dietOf(boids, i),
      environment.mutationRate,
      random,
    );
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
    boids.gestationTicksLeft[i] = gestationTicksOf(boids.mass[i] ?? 0);
    boids.gestationTicksLeft[child] = gestationTicksOf(boids.mass[child] ?? 0);
    boids.heading[child] = random() * TWO_PI;
    born(child);
    tally.reproductions++;
  }
}
