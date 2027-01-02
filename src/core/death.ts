import { recordBittenToDeath } from "./bites";
import { keepBoids, type BoidBuffers } from "./boids";
import { leaveCarcass, NO_KILLERS, type CarcassSupply } from "./carcasses";
import { TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { worthOfBoid } from "./mass";
import { packAt, tallyKill, type RunningTallies } from "./tallies";
import type { TickSpecies, TickWorld } from "./tick";

/**
 * Why a Boid died: of its wounds, its Health brought to 0 by Bites; of starvation, its Health
 * brought to 0 by burning it once its Energy had run out (ADR 0018); or swallowed whole
 * (Swallowing). Whichever takes the last of its Health is the cause. A new way to die, such as Hunt,
 * is a new cause here.
 */
export type DeathCause = "wounds" | "starvation" | "swallowed";

/** What finds who made a kill by wounds: this tick's Bites, and where its Boids were filed. */
type Wounding = Pick<TickWorld, "bites" | "contactGrid" | "bounds">;

/**
 * Settles every Death by wounds this tick: each Boid whose Health Bites have brought to 0. It
 * leaves its whole worth as a Carcass, remembering the killers this tick's Bites find, and they
 * eat it from the next Tick like any Carcass (ADR 0006, amended). Each one Bitten this tick, as
 * all but a Boid placed already dead are, is written down in the Bites as Bitten to Death, so its
 * flockmates that saw it are still alarmed once it is gone (`recordBittenToDeath`).
 */
export function settleDeathsByWounds(
  boids: BoidBuffers,
  wounding: Wounding,
  carcasses: CarcassSupply,
  tallies: Pick<RunningTallies, "deaths" | "foodWeb">,
  species: Pick<TickSpecies, "died">,
): void {
  settleDeaths(boids, "wounds", wounding, carcasses, tallies, species);
}

/**
 * Tallies the kill of Boid `victim` against each Species with a Boid that wounded it this tick, as
 * a pack kill if its pack is about the victim (`packAt`). The contact search filed the Boids in
 * `contactGrid` this Tick, before any Bite, and none has moved or gone since. Returns the Species
 * that killed it, whose Mouthfuls of its Carcass count as eating its kill: the one whose Bites took
 * the most Health from it this tick, the lower id if two took as much, or `NO_KILLERS` if none
 * wounded it. Counts in the Food Web's scratch buffers, which it leaves all 0, so it allocates
 * nothing.
 */
function tallyKillsOf(
  victim: number,
  boids: BoidBuffers,
  { bites, contactGrid, bounds }: Wounding,
  web: RunningTallies["foodWeb"],
): number {
  const { biter, target, wound } = bites;
  const { untallied, woundsBy } = web;
  const { species } = boids;
  const x = boids.x[victim] ?? 0;
  const y = boids.y[victim] ?? 0;
  for (let b = 0; b < bites.count; b++) {
    if (target[b] !== victim) continue;
    const s = species[biter[b] ?? 0] ?? 0;
    untallied[s] = 1;
    woundsBy[s] = (woundsBy[s] ?? 0) + (wound[b] ?? 0);
  }
  let killedBy = NO_KILLERS;
  let mostWounds = 0;
  for (let b = 0; b < bites.count; b++) {
    if (target[b] !== victim) continue;
    const s = species[biter[b] ?? 0] ?? 0;
    if (untallied[s] !== 1) continue;
    tallyKill(web, s, species[victim] ?? 0, packAt(contactGrid, boids, bounds, x, y, s));
    const wounds = woundsBy[s] ?? 0;
    if (killedBy === NO_KILLERS || wounds > mostWounds || (wounds === mostWounds && s < killedBy)) {
      killedBy = s;
      mostWounds = wounds;
    }
    untallied[s] = 0;
    woundsBy[s] = 0;
  }
  return killedBy;
}

/**
 * Settles every Death by starvation this tick: each Boid that burnt the last of its Health to pay
 * its Upkeep. It has no killer, even if it was Bitten this tick (ADR 0015). Those that died of their
 * wounds this tick are gone already, so any Boid now without Health starved.
 */
export function settleStarvations(
  boids: BoidBuffers,
  carcasses: CarcassSupply,
  tallies: Pick<RunningTallies, "deaths" | "foodWeb">,
  species: Pick<TickSpecies, "died">,
): void {
  settleDeaths(boids, "starvation", null, carcasses, tallies, species);
}

/**
 * Settles every Death of `cause` this tick, by one rule for wounds and starvation alike (ADR 0006);
 * a swallowed Boid leaves no Carcass, so Swallows are settled apart (`settleSwallows`). Each Boid
 * whose Health has run out leaves all it was worth, its meat, Energy left and Gut
 * (`worthAtDeathOf`), as its Carcass. `wounding`, given for a Death by wounds and null for any
 * other, finds the Species that killed it (`tallyKillsOf`), which the Carcass remembers. Carcasses
 * are indexed at the start of each Tick, so its killers eat it from the next. The dead Boid is
 * removed, `species` is told of it, and each Death is tallied by its cause.
 */
function settleDeaths(
  boids: BoidBuffers,
  cause: Exclude<DeathCause, "swallowed">,
  wounding: Wounding | null,
  carcasses: CarcassSupply,
  tallies: Pick<RunningTallies, "deaths" | "foodWeb">,
  species: Pick<TickSpecies, "died">,
): void {
  let deaths = 0;
  for (let i = 0; i < boids.count; i++) {
    if ((boids.health[i] ?? 0) > 0) continue;
    deaths++;
    species.died(boids.species[i] ?? 0);
    if (wounding !== null && boids.bitten[i] === 1) {
      // The record keeps the Species the Boid died in. If a split later this Tick moves its
      // flockmates into the new Species, they miss this one Alarm: accepted, as a split falls on
      // one Tick in SPECIATION_CHECK_TICKS.
      recordBittenToDeath(wounding.bites, boids.x[i] ?? 0, boids.y[i] ?? 0, boids.species[i] ?? 0);
    }
    const worth = worthOfBoid(boids, i);
    const killedBy =
      wounding === null ? NO_KILLERS : tallyKillsOf(i, boids, wounding, tallies.foodWeb);
    leaveCarcass(
      carcasses,
      boids.x[i] ?? 0,
      boids.y[i] ?? 0,
      boids.species[i] ?? 0,
      boids.traits[i * TRAIT_COUNT + TRAIT_INDEX.size] ?? 0,
      worth,
      killedBy,
    );
  }
  if (deaths === 0) return;
  tallies.deaths[cause] += deaths;
  // Deaths are rare next to ticks, so the closure that compacts the buffers is made only then.
  keepBoids(boids, (i) => (boids.health[i] ?? 0) > 0);
}
