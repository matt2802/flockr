import { biteDrain, recordBite, settleBites, type BiteEaters, type BiteLedger } from "./bites";
import { TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { nearestOffset } from "./geometry";
import { createNeighbourGrid, type NeighbourGrid } from "./neighbourGrid";
import { CARCASS_ENERGY_PER_SIZE, DEFAULT_SEED } from "./tunables";

/**
 * Every Carcass in the World. Carcasses live in parallel typed arrays, like Boids and Food, so that
 * the hot path can look them up without allocating.
 */
export interface CarcassSupply {
  /** How many Carcasses there are; the arrays below hold them at indices 0 to count − 1. */
  count: number;
  x: Float64Array;
  y: Float64Array;
  /** The Species of the Boid that died, whose own kind never Bites its Carcass. */
  species: Int32Array;
  /** The dead Boid's size Trait: how far its Carcass reaches from its centre. */
  size: Float64Array;
  energy: Float64Array;
  /** The Energy each Carcass held when it was left, which sets how fast it fades. */
  energyAtDeath: Float64Array;
  /** Finds the Carcasses near a point. Indexed once a tick, before any Boid looks for one. */
  readonly grid: NeighbourGrid;
  /** The largest `size` among the Carcasses as last indexed: how far a Carcass can reach. */
  largestSize: number;
  readonly width: number;
  readonly height: number;
}

// Room for a few Deaths before the arrays first have to grow.
const MIN_CARCASS_CAPACITY = 16;

export function createCarcassSupply(width: number, height: number): CarcassSupply {
  return {
    count: 0,
    x: new Float64Array(MIN_CARCASS_CAPACITY),
    y: new Float64Array(MIN_CARCASS_CAPACITY),
    species: new Int32Array(MIN_CARCASS_CAPACITY),
    size: new Float64Array(MIN_CARCASS_CAPACITY),
    energy: new Float64Array(MIN_CARCASS_CAPACITY),
    energyAtDeath: new Float64Array(MIN_CARCASS_CAPACITY),
    // Cells as wide as a typical Sight range, as for Boids and Food, so that looking for a Carcass
    // in Sight mostly visits the nine cells around a Boid.
    grid: createNeighbourGrid(width, height, DEFAULT_SEED.sightRange),
    largestSize: 0,
    width,
    height,
  };
}

/**
 * Leaves the Carcass of a Boid of `speciesId` and `size` that died at (x, y) with `energyLeft`.
 * It holds body value in proportion to the Boid's size, plus whatever Energy it had left.
 */
export function leaveCarcass(
  supply: CarcassSupply,
  x: number,
  y: number,
  speciesId: number,
  size: number,
  energyLeft: number,
): void {
  if (supply.count === supply.x.length) {
    const capacity = supply.count * 2;
    supply.x = growFloat64(supply.x, capacity);
    supply.y = growFloat64(supply.y, capacity);
    supply.species = growInt32(supply.species, capacity);
    supply.size = growFloat64(supply.size, capacity);
    supply.energy = growFloat64(supply.energy, capacity);
    supply.energyAtDeath = growFloat64(supply.energyAtDeath, capacity);
  }
  const energy = size * CARCASS_ENERGY_PER_SIZE + Math.max(0, energyLeft);
  const c = supply.count;
  supply.x[c] = x;
  supply.y[c] = y;
  supply.species[c] = speciesId;
  supply.size[c] = size;
  supply.energy[c] = energy;
  supply.energyAtDeath[c] = energy;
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

/** What eating Carcasses reads and changes of the Boids: the core's per-Boid buffers. */
export interface CarcassEaters extends BiteEaters {
  readonly count: number;
  readonly species: Int32Array;
  readonly x: Float64Array;
  readonly y: Float64Array;
}

// Where each Trait eating Carcasses reads sits within a Boid's stretch of the Trait buffer.
const SIZE = TRAIT_INDEX.size;
const CARCASS_ATTITUDE = TRAIT_INDEX.carcassAttitude;

/**
 * Every Boid whose Attitude towards Carcasses is to chase Bites each Carcass its body touches, as
 * it would a live Boid: the Bites stack, never drain more than a Carcass holds, and each biter
 * keeps what it drains scaled by the carnivore end of its Diet. A Carcass has no Toughness and
 * never Bites back. Like a live Boid, a Boid never Bites the Carcass of its own Species. Uses a
 * ledger of its own, since its targets are Carcasses rather than Boids. Run after moving, with the
 * Carcasses indexed this tick.
 */
export function biteCarcasses(
  supply: CarcassSupply,
  boids: CarcassEaters,
  ledger: BiteLedger,
  wraparound: boolean,
): void {
  if (supply.count === 0) return;
  const { traits, species, x: xs, y: ys } = boids;
  const { x: carcassXs, y: carcassYs, species: carcassSpecies, size: sizes, grid } = supply;
  const { width, height } = supply;
  for (let i = 0; i < boids.count; i++) {
    const traitBase = i * TRAIT_COUNT;
    if ((traits[traitBase + CARCASS_ATTITUDE] ?? 0) <= 0) continue;
    const x = xs[i] ?? 0;
    const y = ys[i] ?? 0;
    const size = traits[traitBase + SIZE] ?? 0;
    const drain = biteDrain(traits, i, 0);
    const candidates = grid.collectNear(x, y, size + supply.largestSize, wraparound);
    const found = grid.found;
    for (let f = 0; f < candidates; f++) {
      const c = found[f] ?? 0;
      if (carcassSpecies[c] === species[i]) continue;
      let dx = (carcassXs[c] ?? 0) - x;
      let dy = (carcassYs[c] ?? 0) - y;
      if (wraparound) {
        dx = nearestOffset(dx, width);
        dy = nearestOffset(dy, height);
      }
      const touching = size + (sizes[c] ?? 0);
      if (dx * dx + dy * dy > touching * touching) continue;
      recordBite(ledger, i, c, drain);
    }
  }
  settleBites(ledger, supply.energy, supply.count, boids);
}

// Fading takes the same amount off each tick, which rounding can leave a hair above zero after the
// last one; anything below this share of one tick's fading counts as gone.
const FADE_ROUNDING = 1e-6;

/**
 * Fades every Carcass by its share of `carcassFadeTicks`, so each lasts that many ticks unless
 * eaten first, then removes those with no Energy left. Reads the fade time each tick, so changing
 * the Environment changes how fast Carcasses already lying fade.
 */
export function fadeCarcasses(supply: CarcassSupply, carcassFadeTicks: number): void {
  const { energy, energyAtDeath } = supply;
  let kept = 0;
  for (let c = 0; c < supply.count; c++) {
    const fading = (energyAtDeath[c] ?? 0) / carcassFadeTicks;
    const left = (energy[c] ?? 0) - fading;
    if (left <= fading * FADE_ROUNDING) continue;
    supply.x[kept] = supply.x[c] ?? 0;
    supply.y[kept] = supply.y[c] ?? 0;
    supply.species[kept] = supply.species[c] ?? 0;
    supply.size[kept] = supply.size[c] ?? 0;
    energy[kept] = left;
    energyAtDeath[kept] = energyAtDeath[c] ?? 0;
    kept++;
  }
  supply.count = kept;
}

function growInt32(buffer: Int32Array, capacity: number): Int32Array {
  const grown = new Int32Array(capacity);
  grown.set(buffer);
  return grown;
}

function growFloat64(buffer: Float64Array, capacity: number): Float64Array {
  const grown = new Float64Array(capacity);
  grown.set(buffer);
  return grown;
}
