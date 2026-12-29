import { growFloat64, growInt32 } from "./buffers";
import {
  CARCASS_EATING,
  createMouthfulLedger,
  type MouthfulLedger,
  type TargetSource,
} from "./eating";
import { leaveFertileGround, type FoodSupply } from "./food";
import { TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { createNeighbourGrid, type NeighbourGrid } from "./neighbourGrid";
import { SIGHT_CELL_SIZE } from "./sight";
import type { FertileGroundTally } from "./tallies";

/**
 * Every Carcass in the World. Carcasses live in parallel typed arrays, like Boids and Food, so that
 * the hot path can find them without allocating.
 */
export interface CarcassSupply {
  /** How many Carcasses there are; the arrays below hold them at indices 0 to count − 1. */
  count: number;
  x: Float64Array;
  y: Float64Array;
  /** The Species of the Boid that died, whose own kind never eats its Carcass. */
  species: Int32Array;
  /**
   * The Species that killed each Carcass's Boid, whose Mouthfuls of it count as eating its kill:
   * the one whose Bites took the most Health on the killing Tick. `NO_KILLERS` for a Death no Bite
   * brought about.
   */
  killedBy: Int32Array;
  /** The dead Boid's size Trait: how far its Carcass reaches from its centre. */
  size: Float64Array;
  energy: Float64Array;
  /** The Energy each Carcass held when it was left, which sets how fast it fades. */
  energyAtDeath: Float64Array;
  /** The Energy each Carcass has lost by fading so far, as against what was eaten from it. */
  energyFaded: Float64Array;
  /** Finds the Carcasses near a point. Indexed once a tick, before any Boid looks for one. */
  readonly grid: NeighbourGrid;
  /** The largest `size` among the Carcasses as last indexed: how far a Carcass can reach. */
  largestSize: number;
  /** The Mouthfuls Boids take from Carcasses this tick, shared out once all are known. */
  readonly mouthfuls: MouthfulLedger;
}

/** A Carcass's `killedBy` when no Bite brought its Boid's Death about. */
export const NO_KILLERS = -1;

// Room for a few Deaths before the arrays first have to grow.
const MIN_CARCASS_CAPACITY = 16;

export function createCarcassSupply(width: number, height: number): CarcassSupply {
  return {
    count: 0,
    x: new Float64Array(MIN_CARCASS_CAPACITY),
    y: new Float64Array(MIN_CARCASS_CAPACITY),
    species: new Int32Array(MIN_CARCASS_CAPACITY),
    killedBy: new Int32Array(MIN_CARCASS_CAPACITY),
    size: new Float64Array(MIN_CARCASS_CAPACITY),
    energy: new Float64Array(MIN_CARCASS_CAPACITY),
    energyAtDeath: new Float64Array(MIN_CARCASS_CAPACITY),
    energyFaded: new Float64Array(MIN_CARCASS_CAPACITY),
    grid: createNeighbourGrid(width, height, SIGHT_CELL_SIZE),
    largestSize: 0,
    mouthfuls: createMouthfulLedger(),
  };
}

/**
 * Leaves the Carcass of a Boid of `speciesId` and `size` that died at (x, y), holding `energy`:
 * all it was worth (`worthAtDeathOf`), whatever killed it, so a kill's killers eat it from the next
 * Tick like any Carcass. `killedBy` is the Species that killed it, or `NO_KILLERS`.
 */
export function leaveCarcass(
  supply: CarcassSupply,
  x: number,
  y: number,
  speciesId: number,
  size: number,
  energy: number,
  killedBy: number,
): void {
  if (supply.count === supply.x.length) {
    const capacity = supply.count * 2;
    supply.x = growFloat64(supply.x, capacity);
    supply.y = growFloat64(supply.y, capacity);
    supply.species = growInt32(supply.species, capacity);
    supply.killedBy = growInt32(supply.killedBy, capacity);
    supply.size = growFloat64(supply.size, capacity);
    supply.energy = growFloat64(supply.energy, capacity);
    supply.energyAtDeath = growFloat64(supply.energyAtDeath, capacity);
    supply.energyFaded = growFloat64(supply.energyFaded, capacity);
  }
  const c = supply.count;
  supply.x[c] = x;
  supply.y[c] = y;
  supply.species[c] = speciesId;
  supply.killedBy[c] = killedBy;
  supply.size[c] = size;
  supply.energy[c] = energy;
  supply.energyAtDeath[c] = energy;
  supply.energyFaded[c] = 0;
  supply.count++;
}

/**
 * Files every Carcass into the grid by position. Call once a tick, before any Boid looks for a
 * Carcass; Deaths and fading later in the tick change the Carcasses, so the next tick re-indexes.
 */
export function indexCarcasses(supply: CarcassSupply): void {
  supply.grid.rebuild(supply.x, supply.y, supply.count);
  let largestSize = 0;
  for (let c = 0; c < supply.count; c++) {
    const size = supply.size[c] ?? 0;
    if (size > largestSize) largestSize = size;
  }
  supply.largestSize = largestSize;
}

/**
 * Carcasses as eating sees them, by the same law as Food (ADR 0005), eaten by whoever
 * `CARCASS_EATING` says: a Boid eats the touching Carcass whose edge is nearest its own, never one
 * of its own Species. A Carcass eaten to nothing stays until Carcasses next fade. Its killers'
 * Mouthfuls of it are tallied as eating their kill.
 */
export const CARCASS_SOURCE: TargetSource<CarcassSupply> = {
  ...CARCASS_EATING,
  speciesOf: (supply) => supply.species,
  killedByOf: (supply) => supply.killedBy,
  nearestReached(supply, eaters, i, bounds) {
    const { x: carcassXs, y: carcassYs, species: carcassSpecies, size: sizes, grid } = supply;
    const x = eaters.x[i] ?? 0;
    const y = eaters.y[i] ?? 0;
    const size = eaters.traits[i * TRAIT_COUNT + TRAIT_INDEX.size] ?? 0;
    const species = eaters.species[i] ?? 0;
    let nearest = -1;
    let nearestGap = 0;
    const candidates = grid.collectNear(x, y, size + supply.largestSize, bounds.wraparound);
    const found = grid.found;
    for (let f = 0; f < candidates; f++) {
      const c = found[f] ?? 0;
      if (carcassSpecies[c] === species) continue;
      const dx = bounds.offsetX((carcassXs[c] ?? 0) - x);
      const dy = bounds.offsetY((carcassYs[c] ?? 0) - y);
      const gap = Math.sqrt(dx * dx + dy * dy) - size - (sizes[c] ?? 0);
      if (gap > 0) continue;
      if (nearest !== -1 && (gap > nearestGap || (gap === nearestGap && c > nearest))) continue;
      nearest = c;
      nearestGap = gap;
    }
    return nearest;
  },
};

// Fading takes the same amount off each tick, which rounding can leave a hair above zero after the
// last one; anything below this share of one tick's fading counts as gone.
const FADE_ROUNDING = 1e-6;
// Eating a Carcass to nothing can leave a hair of it through rounding; a Carcass that faded away
// less than this share of what it was left with leaves no Fertile Ground.
const EATEN_ROUNDING = 1e-9;

/**
 * Fades every Carcass by its share of `carcassFadeTicks`, so each lasts that many ticks unless
 * eaten first, then removes those with no Energy left. Each one removed leaves Fertile Ground in
 * `food` where it lay, holding all the Energy it lost by fading: what was eaten of it doesn't come
 * back, so a Carcass eaten before it faded leaves none. Each is written down in `tally`. Reads the
 * fade time each tick, so changing the Environment changes how fast Carcasses already lying fade.
 */
export function fadeCarcasses(
  supply: CarcassSupply,
  carcassFadeTicks: number,
  food: FoodSupply,
  tally: FertileGroundTally,
): void {
  const { energy, energyAtDeath, energyFaded } = supply;
  let kept = 0;
  for (let c = 0; c < supply.count; c++) {
    const fading = (energyAtDeath[c] ?? 0) / carcassFadeTicks;
    const left = (energy[c] ?? 0) - fading;
    if (left <= fading * FADE_ROUNDING) {
      // Whatever it still holds fades with it, so that none of its Energy is lost.
      const fadedAway = (energyFaded[c] ?? 0) + (energy[c] ?? 0);
      if (fadedAway > (energyAtDeath[c] ?? 0) * EATEN_ROUNDING) {
        leaveFertileGround(food, supply.x[c] ?? 0, supply.y[c] ?? 0, fadedAway);
        tally.count++;
        tally.energy += fadedAway;
      }
      continue;
    }
    supply.x[kept] = supply.x[c] ?? 0;
    supply.y[kept] = supply.y[c] ?? 0;
    supply.species[kept] = supply.species[c] ?? 0;
    supply.killedBy[kept] = supply.killedBy[c] ?? NO_KILLERS;
    supply.size[kept] = supply.size[c] ?? 0;
    energy[kept] = left;
    energyAtDeath[kept] = energyAtDeath[c] ?? 0;
    energyFaded[kept] = (energyFaded[c] ?? 0) + fading;
    kept++;
  }
  supply.count = kept;
}
