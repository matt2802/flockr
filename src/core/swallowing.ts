import { recordBittenToDeath, type BiteLedger } from "./bites";
import { keepBoids, type BoidBuffers } from "./boids";
import type { WorldBounds } from "./bounds";
import { growInt32 } from "./buffers";
import type { ContactLedger } from "./contacts";
import { CARCASS_EATING, isHeld } from "./eating";
import { fillGut, hasRoomFor } from "./gut";
import { worthOfBoid } from "./mass";
import type { NeighbourGrid } from "./neighbourGrid";
import { packAt, tallyKill, tallySwallowKept, type RunningTallies } from "./tallies";
import type { TickSpecies } from "./tick";
import { SWALLOW_MASS_RATIO } from "./tunables";

// Swallowing (spec §2): a Boid that eats meat takes a much smaller Boid of another Species it
// touches whole into its Gut, with no fight and no Eating Time. It is settled from the Tick's one
// contact search, before Biting, so a swallowed Boid never Bites back.

// Room for a few Swallow candidates a tick before the ledger first has to grow.
const MIN_LEDGER_CAPACITY = 16;

/** This tick's Swallow candidates, reused across ticks. */
export interface SwallowLedger {
  /** How many candidates are written down; the arrays below hold them at indices 0 to count − 1. */
  count: number;
  swallower: Int32Array;
  prey: Int32Array;
}

export function createSwallowLedger(): SwallowLedger {
  return {
    count: 0,
    swallower: new Int32Array(MIN_LEDGER_CAPACITY),
    prey: new Int32Array(MIN_LEDGER_CAPACITY),
  };
}

/**
 * Writes down `swallower` swallowing `prey` as a candidate if it may: it eats meat
 * (`CARCASS_EATING.mayChase`) and isn't held by its Eating Time, the prey's Mass is at most
 * SWALLOW_MASS_RATIO of its own, and its Gut has room for the prey's whole worth, as taken.
 */
function considerSwallow(
  boids: BoidBuffers,
  candidates: SwallowLedger,
  swallower: number,
  prey: number,
): void {
  const { mass } = boids;
  if (!CARCASS_EATING.mayChase(boids.traits, swallower) || isHeld(boids, swallower)) return;
  // A Boid placed with no Health dies of its wounds this tick and leaves its worth as a Carcass.
  if (!((boids.health[prey] ?? 0) > 0)) return;
  const preyMass = mass[prey] ?? 0;
  if (preyMass > SWALLOW_MASS_RATIO * (mass[swallower] ?? 0)) return;
  const worth = worthOfBoid(boids, prey);
  if (!hasRoomFor(boids, swallower, worth)) return;
  if (candidates.count === candidates.swallower.length) {
    const capacity = candidates.count * 2;
    candidates.swallower = growInt32(candidates.swallower, capacity);
    candidates.prey = growInt32(candidates.prey, capacity);
  }
  candidates.swallower[candidates.count] = swallower;
  candidates.prey[candidates.count] = prey;
  candidates.count++;
}

/**
 * Whether Boid `a` comes before Boid `b`: the heavier first, then by where it is, left to right and
 * then top to bottom, so the order Boids are placed in never shows. Only two Boids at the very same
 * spot fall back on their index.
 */
function comesBefore(boids: BoidBuffers, a: number, b: number): boolean {
  const { mass, x, y } = boids;
  const massA = mass[a] ?? 0;
  const massB = mass[b] ?? 0;
  if (massA !== massB) return massA > massB;
  const xA = x[a] ?? 0;
  const xB = x[b] ?? 0;
  if (xA !== xB) return xA < xB;
  const yA = y[a] ?? 0;
  const yB = y[b] ?? 0;
  if (yA !== yB) return yA < yB;
  return a < b;
}

/**
 * Sorts the candidates in place: heaviest swallower first, each swallower's candidates together,
 * heaviest prey first. An insertion sort, since a tick has few candidates and it allocates nothing.
 */
function sortCandidates(boids: BoidBuffers, candidates: SwallowLedger): void {
  const { swallower, prey } = candidates;
  for (let k = 1; k < candidates.count; k++) {
    const s = swallower[k] ?? 0;
    const p = prey[k] ?? 0;
    let at = k;
    while (at > 0) {
      const before = swallower[at - 1] ?? 0;
      const goesFirst =
        s === before ? comesBefore(boids, p, prey[at - 1] ?? 0) : comesBefore(boids, s, before);
      if (!goesFirst) break;
      swallower[at] = before;
      prey[at] = prey[at - 1] ?? 0;
      at--;
    }
    swallower[at] = s;
    prey[at] = p;
  }
}

/**
 * Settles this tick's Swallows from `contacts` (spec §2). Each one: flags the prey `swallowed`;
 * puts its whole worth into the swallower's Gut with no Eating Time; tallies it, as a pack kill if
 * the swallower's pack is about the prey (`packAt`, from `grid` as the contact search filed it).
 *
 * Every candidate is judged on the Boids as they stood before any Swallow, then they go by Mass,
 * never by the order Boids or pairs are visited in: the heaviest swallower takes its heaviest prey
 * first. A Boid swallows at most one Boid a tick, and a Boid swallowed this tick swallows nothing,
 * since any heavier Boid that could swallow it has had its turn already. Called in the hot path;
 * allocates nothing once the ledger has grown to fit.
 */
export function swallowBoids(
  boids: BoidBuffers,
  contacts: ContactLedger,
  grid: NeighbourGrid,
  bounds: WorldBounds,
  candidates: SwallowLedger,
  tallies: Pick<RunningTallies, "swallowing" | "foodWeb">,
): void {
  const { swallowed } = boids;
  swallowed.fill(0, 0, boids.count);
  candidates.count = 0;
  const { lower, higher } = contacts;
  for (let c = 0; c < contacts.count; c++) {
    const a = lower[c] ?? 0;
    const b = higher[c] ?? 0;
    considerSwallow(boids, candidates, a, b);
    considerSwallow(boids, candidates, b, a);
  }
  if (candidates.count === 0) return;
  sortCandidates(boids, candidates);
  const { swallower, prey } = candidates;
  const { species } = boids;
  let current = -1;
  let done = false;
  for (let k = 0; k < candidates.count; k++) {
    const s = swallower[k] ?? 0;
    if (s !== current) {
      current = s;
      done = false;
    }
    const p = prey[k] ?? 0;
    if (done || swallowed[s] === 1 || swallowed[p] === 1) continue;
    done = true;
    swallowed[p] = 1;
    const worth = worthOfBoid(boids, p);
    const kept = fillGut(boids, s, worth);
    tallies.swallowing.taken += worth;
    tallies.swallowing.kept += kept;
    const eater = species[s] ?? 0;
    const eaten = species[p] ?? 0;
    tallySwallowKept(tallies.foodWeb, eater, eaten, kept);
    const pack = packAt(grid, boids, bounds, boids.x[p] ?? 0, boids.y[p] ?? 0, eater);
    tallyKill(tallies.foodWeb, eater, eaten, pack);
  }
}

/**
 * Removes every Boid swallowed this tick, after Deaths by wounds. Each is a Death by Swallowing
 * with no Carcass, told to `species`. It is recorded as Bitten to Death (`recordBittenToDeath`),
 * so flockmates that saw it are alarmed next tick.
 */
export function settleSwallows(
  boids: BoidBuffers,
  bites: BiteLedger,
  tallies: Pick<RunningTallies, "deaths">,
  species: Pick<TickSpecies, "died">,
): void {
  const { swallowed } = boids;
  let deaths = 0;
  for (let i = 0; i < boids.count; i++) {
    if (swallowed[i] !== 1) continue;
    deaths++;
    const speciesId = boids.species[i] ?? 0;
    species.died(speciesId);
    recordBittenToDeath(bites, boids.x[i] ?? 0, boids.y[i] ?? 0, speciesId);
  }
  if (deaths === 0) return;
  tallies.deaths.swallowed += deaths;
  // Deaths are rare next to ticks, so the closure that compacts the buffers is made only then.
  keepBoids(boids, (i) => swallowed[i] !== 1);
}
