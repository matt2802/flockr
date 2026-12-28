# Stage 2: Ratings and Power — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reshape the Genome so that physical attributes are 0–20 Ratings priced by a soft Power budget with a pull back to 100, replace the size, approach and group Attitudes with size bands, replace cohesion and alignment with one Herding Trait, read "herding" Niches from behaviour, and retune once to pass the stage gate.

**Architecture:** A new core module, `src/core/ratings.ts`, owns the Rating maths: each Rating's physical quantity, Sight's split, prices and Power, and the pull. Each Boid's physical quantities and Power are worked out once when it is added, into a per-Boid cache beside the Mass laws (`PhysiqueCache`), and the hot path reads the cache. The harness reads herding from Boid positions in its closing-stretch samples, and reports the Power criterion.

**Tech Stack:** TypeScript, Vitest, React (Species Card only), PixiJS (Sight arc only), Node child processes (the harness).

**Spec:** `docs/superpowers/specs/2026-12-27-ratings-and-power-design.md`, which builds on `docs/superpowers/specs/2026-12-27-behaviour-model-design.md`. Read both first. Then read `docs/coding-standards.md`, `GLOSSARY.md`, ADRs 0001, 0003, 0004 and 0009, and `docs/superpowers/baselines/2026-12-27-stage-1.md`.

## Global Constraints

- The core stays pure and deterministic (ADR 0002): no `Math.random`, `Date` or frame time in `src/core`.
- The hot path allocates nothing and uses indexed `for` loops. Derived quantities (a Rating's quantity, Sight range and cone, Power, living cost) are worked out once per Boid in `deriveFromGenome`, never per tick.
- Glossary first: a term is in `GLOSSARY.md` before it names anything in code. `npm test` runs `tests/glossary-avoid-words.test.ts`, which fails on any _Avoid_ word in `src`, `scripts` or `tests`. Check new Avoid words against the code before adding them.
- Every balance number lives in `src/core/tunables.ts` (core), or in `NICHE_RULES`, `BALANCE_BAR` or `SUCCESS_CRITERIA` (harness). Tunables are design ratios, with a comment saying what each is relative to.
- Test through the seam (`src/core/index.ts`). Lint stops tests importing core internals. Test names use Glossary terms. Slow seeded tests stay coarse and live in `*.scenario.test.ts`.
- Commit by path. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- TDD loop: `npm run test:fast`. At the end of every task: `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm run test:fast` all green. Before the PR: `npm test`.
- Scenario tests that break because the model changed go to the retune (Task 10), not to the task that broke them. Mark each one `it.skip` with a `// Task 10:` comment saying why, and list it in the task's report.
- The stage gate, on every Landscape at the default Environment: no seed falls to 0 Boids; more Boids at Food regrowth 0.5× < 1× < 2×; at least 2 Species alive in 4 of 5 seeds. Everything else is reported, not required.
- Glossary names in code (fixed here so tasks agree): Ratings `speedRating`, `sightRating`, `biteRating`, `toughnessRating`; Traits `sightShape`, `herding`, `smallerAttitude`, `similarAttitude`, `largerAttitude`.

## Review Focus

1. **A Boid with every Rating at 0 (Power 0) reproduces.** The pull divides by Power, and a Child must not come out NaN: test in Task 6.
2. **The Mutation rate at its top bound (0.5)** gives a pull share above 1 unless it is capped. No Child's Power should overshoot past 100: test in Task 6.
3. **Sight at its extremes** (Sight Rating 0 or 20, Sight shape 0 or 1) gives a finite range within [10, 150] and a cone within [π/6, 2π]: test in Task 4.
4. **Two Boids whose sizes differ by a hair either side of a size band's edge** draw Attitudes that differ by a hair, with no jump: test in Task 7.
5. **A Newcomer drawn from the form** has Power near 100 in every draw, as the spec promises. Today's jitter across four Ratings can stray ±30, so a Newcomer's Seed takes the full pull to 100: test in Task 6.

---

### Task 1: Herding read from behaviour, in the harness

**Files:**

- Modify: `scripts/niches.ts`, `scripts/balance.mts`, `scripts/balanceBar.ts`
- Test: `tests/balance-niches.test.ts`

**Interfaces:**

- Produces, in `scripts/niches.ts`:

```ts
// NICHE_RULES gains (and loses herdingCohesion):
/** How far, in World units, a Boid looks for others of its Species when the harness reads herding. */
herdingRange: 25,
/** Average others of its own Species within herdingRange of each Boid at or above which a Species is herding. Provisional until Task 2 fixes it. */
herdingCloseness: 3,

/** Per Species id, the average number of other Boids of its own Species within `range` of each of its Boids, wrapping across edges when the World wraps. Species with no Boids are absent. */
export function closenessOf(snapshot: Pick<WorldSnapshot, "boids" | "width" | "height" | "wraparound">, range: number): Map<number, number>;

// nicheOf's second argument becomes:
averages: { readonly mass: number; readonly closeness: number }
// and Niche gains `readonly closeness: number`.
```

- In `balance.mts`, each run averages `closenessOf` over the activity samples it takes at or after `closingStart`, per Species, and passes it to `nicheOf` in place of `cohesionWeight`. With no sample in the stretch (a run shorter than one sample), it takes one at the end. The seed-ending "Niches:" line prints each Species' closeness to one decimal after its label, e.g. `Coral: herding grazer (4.2)`. Task 2 needs that number to calibrate.

- [ ] **Step 1: Write the failing tests** in `tests/balance-niches.test.ts`. Replace `cohesionWeight` with `closeness` in the existing ones (`average = { mass: 1, closeness: 0 }`, and the prefix test uses `closeness: NICHE_RULES.herdingCloseness` and just below it). Add tests that build a snapshot-shaped object by hand:
  - `"closeness counts the others of a Boid's own Species within the herding range"`: three Boids of Species 0 at (0,0), (10,0), (100,0), and one of Species 1 at (5,0), in a 1000 × 1000 walled World, with range 25. Closeness of Species 0 is (1 + 1 + 0) / 3; of Species 1 it is 0.
  - `"closeness wraps across edges in a wrapping World"`: two Boids of Species 0 at (2, 500) and (998, 500) in a 1000-wide wrapping World, closeness 1; walled, 0.
- [ ] **Step 2: Run** `npx vitest run tests/balance-niches.test.ts`. Expected: FAIL (`closenessOf` is not exported).
- [ ] **Step 3: Implement** `closenessOf` and the new `nicheOf` argument, then thread closeness through `balance.mts` and `balanceBar.ts` (the `cohesionWeight` field on a seed's averages becomes `closeness`). A plain double loop over the Boids is fine here: the harness isn't the hot path.
- [ ] **Step 4: Run** `npx vitest run tests/` then `npm run balance -- --seeds 1 --rates 1 --ticks 9000`. Expected: tests pass, and the run prints closeness beside each Niche.
- [ ] **Step 5: Commit** `scripts/niches.ts scripts/balance.mts scripts/balanceBar.ts tests/balance-niches.test.ts`: "Read herding from how closely a Species' Boids keep together".

### Task 2: Fix the herding threshold and re-read the stage-1 baseline

The simulation doesn't change in this task; only the harness's reading of it.

**Files:**

- Modify: `scripts/niches.ts` (`NICHE_RULES.herdingCloseness` only)
- Create: `docs/superpowers/baselines/2026-12-27-stage-2.md` (the re-read half; Task 10 adds the rest)

- [ ] **Step 1: Re-run "after plain starts".** In a scratch worktree at `f298986` (`git worktree add <scratchpad>/s1-after f298986`), cherry-pick Task 1's commit and run `npm ci`. Then run `npm run balance -- --landscape <name>` for each of classic, archipelago, canyons, oasis and riverlands, and save each output.
- [ ] **Step 2: Re-run "before plain starts".** Do the same in a worktree at `13318a6`, with `817fe2c` cherry-picked and then Task 1's commit. Resolve conflicts in the harness files by hand; this is the same commit stage 1 used for its "before".
- [ ] **Step 3: List every Species' closeness** from both re-reads' 1× seed endings: about 158 Species with a Niche. Sort them, and find the clearest gap between Species that keep apart and Species that clump. If there is no clear gap, take the widest gap above the median. Set `herdingCloseness` in the middle of that gap.
- [ ] **Step 4: Re-print the Niche lines under the fixed threshold.** The threshold doesn't change the simulation, so recompute the labels from the saved closeness values with a small throwaway script in the scratchpad. Or, if that's simpler, re-run with the threshold cherry-picked too. Then recompute the headline numbers: seeds with 3 Niches, distinct sets of Niches and commonest set per Landscape, before and after plain starts.
- [ ] **Step 5: Write the stage-2 baseline document's first half,** in the shape of the stage-1 baseline:
  - which commits ran;
  - the closeness distribution, as a sorted list or a text histogram, with the chosen gap marked;
  - per Landscape, the re-read "after plain starts" output;
  - a table of old-rule labels against new-rule labels for the headline numbers.

  State plainly how much commoner herding is under the new rule. The "before plain starts" re-read is used only for the threshold, so give its distribution, not its full output.

- [ ] **Step 6: Commit** `scripts/niches.ts docs/superpowers/baselines/2026-12-27-stage-2.md`: "Fix the herding threshold on the re-read stage-1 baseline". Remove the scratch worktrees.

### Task 3: Glossary and decisions

**Files:**

- Modify: `GLOSSARY.md`
- Create: `docs/adr/0010-physical-traits-are-ratings-priced-by-a-soft-power-budget.md`
- Modify: `docs/adr/0001-emergent-behaviour-through-continuous-selection.md`, `docs/adr/0003-physical-traits-trade-off-through-mass.md`

- [ ] **Step 1: Glossary.** Write the new entries and the rewrites the spec lists under _Decisions to record_.
  - **New entries:**
    - **Rating**: a physical Trait that is strictly better when free, from 0 to 20, mapped to a physical quantity; 10 is a plain Boid's.
    - **Power**: the sum of a Boid's Ratings' prices on a rising curve. It is 100 for a plain Boid. It costs a share of living Energy that grows with Mass^0.75, and Mutation pulls it towards 100.
    - **Sight shape**: how Sight's area is split between range and cone width.
    - **Herding**: one Trait from herd through ignore to avoid.
    - **Size bands**: the three Attitudes towards smaller Boids, Boids about its size and larger Boids, blended smoothly.
  - **Rewrites:** Trait, Attitude, Cue (relative size through the size bands, and Diet), Flocking Rule (separation is a law every Boid follows, and Herding is a Trait), Sight, Bite, Toughness, Upkeep, Mutation (the pull), Plain Seed, and any other entry that names a removed Trait or Cue (`grep -n "approach\|group size\|cohesion\|alignment" GLOSSARY.md`).
  - **Before adding any Avoid word,** grep `src scripts tests` for it.
- [ ] **Step 2: ADR 0010**, in the shape of ADRs 0003 and 0009: title, reasoning, **Considered Options**, **Consequences**.
  - **Considered options:** flat per-Trait costs (ADR 0003's rejected option, and why rising, shared, soft prices with a pull differ); pricing size in Power; a hard budget; no pull.
  - **Consequences:** the speed Rating is paid twice, through Power and through moving. Small Boids pay less living cost than before and big ones more, because the flat Sight and Bite costs now grow with Mass^0.75. Old Genomes don't load.
- [ ] **Step 3: Amend ADR 0001** (the Cue list and the Flocking Rules) and **ADR 0003** (a short note at the top pointing to ADR 0010, which reopens its pricing; the laws through Mass stand).
- [ ] **Step 4: Run** `npx vitest run tests/glossary-avoid-words.test.ts` and `npm run format:check`. Expected: PASS.
- [ ] **Step 5: Commit** the four files: "Name Ratings, Power, Herding and the size bands, and record ADR 0010".

### Task 4: The Rating maths

A pure module, tested through two seam queries. It doesn't touch the Genome yet.

**Files:**

- Create: `src/core/ratings.ts`
- Modify: `src/core/tunables.ts`, `src/core/index.ts`
- Test: `src/core/ratings.test.ts` (create)

**Interfaces:**

- Produces, in `src/core/ratings.ts`, exported from the seam:

```ts
export const RATING_NAMES = [
  "speedRating",
  "sightRating",
  "biteRating",
  "toughnessRating",
] as const;
export type RatingName = (typeof RATING_NAMES)[number];
/** The genes the Rating maths reads: the four Ratings and Sight shape. */
export type RatingGenes = { readonly [Name in RatingName]: number } & {
  readonly sightShape: number;
};

/** A Boid's physical quantities and Power, from its Ratings and Sight shape. */
export interface Physique {
  readonly speed: number; // World units per tick
  readonly sightRange: number; // World units, before Thicket
  readonly sightConeWidthRadians: number;
  readonly bite: number; // Health per Bite before Toughness
  readonly toughness: number; // as ADR 0006's Bite rule and massOf use it
  readonly power: number;
}
export function physiqueOf(genes: RatingGenes): Physique;
/** The Rating that gives `quantity` (clamped to what 0–20 can give): the inverse of the mapping, for Seeds and tests. Sight's quantity is its area. */
export function ratingOf(rating: RatingName, quantity: number): number;
```

- Produces (internal, for Tasks 5–6): `priceOf(rating: number): number`, `powerOfTraits(traits: Float64Array, base: number): number`, and `pullTowardsPower(traits: Float64Array, base: number, share: number): void` (Task 6 writes its body).
- Tunables (starting values; Task 10 may retune them):
  - `PLAIN_PHYSIQUE = { speed: 1.5, sightRange: 50, sightConeWidthRadians: 4π/3, bite: 1, toughness: 1 }`: today's default Seed quantities, the quantities at Rating 10. `PLAIN_SIGHT_AREA = 50² × (4π/3) / 2`.
  - `RATING_SCALES`, each Rating's quantity at 0, 10 and 20, mapped piecewise-linearly through those three points:
    - speed: 0.3, 1.5, 3
    - Sight area: 0.25×, 1× and 2× `PLAIN_SIGHT_AREA`
    - Bite: 0, 1, 4
    - Toughness: 0, 1, 5
  - `RATING_BOUNDS = { min: 0, max: 20 }`.
  - `POWER_PRICE_EXPONENT = 1.5`, with `priceOf(r) = (100 / RATING_NAMES.length) × (r / 10)^POWER_PRICE_EXPONENT`.
  - `SIGHT_SHAPE_BOUNDS = { min: 0, max: 1 }`. Cone width = `SIGHT_CONE_BOUNDS.min + shape × (max − min)` with `SIGHT_CONE_BOUNDS = { min: π/6, max: 2π }`. Range = `√(2 × area / width)`, clamped to `SIGHT_RANGE_BOUNDS = { min: 10, max: 150 }`. `PLAIN_SIGHT_SHAPE = (4π/3 − π/6) / (2π − π/6)` (7/11).
- In tunables, replace every reference to `DEFAULT_SEED.speed`, `DEFAULT_SEED.sightRange` or `TRAIT_BOUNDS.sightRange` with `PLAIN_PHYSIQUE` or `SIGHT_RANGE_BOUNDS`, so that Task 5 can drop those Traits.

- [ ] **Step 1: Write the failing tests** in `src/core/ratings.test.ts`:
  - `"every Rating at 10 gives a plain Boid's physique and a Power of 100"`: `physiqueOf` with every Rating at 10 and Sight shape 7/11 gives speed 1.5, Sight range 50, cone 4π/3, Bite 1, Toughness 1 and Power 100 (`toBeCloseTo`, 9 places).
  - `"each point of a Rating costs more Power than the last"`: for the speed Rating, Power(r+1) − Power(r) increases from r = 0 to r = 19.
  - `"ratingOf inverts each Rating's mapping"`: for each Rating and r in {0, 3, 10, 17, 20}, the quantity of r fed back to `ratingOf` gives r (Sight's quantity is range² × cone / 2 at shape 7/11, within the range clamp).
  - `"a wider Sight shape sees wider and nearer at the same Sight Rating"`: at Sight Rating 10, shape 0.9 against shape 0.3 has a wider cone and a shorter range, and the same area while neither is clamped.
  - **Review Focus 3**, `"Sight at its extremes stays within its bounds"`: for Sight Rating in {0, 20} × shape in {0, 1}, the range is finite and within [10, 150], and the cone within [π/6, 2π].
- [ ] **Step 2: Run** `npx vitest run src/core/ratings.test.ts`. Expected: FAIL (missing exports).
- [ ] **Step 3: Implement** `ratings.ts`, the tunables and the seam exports (`RATING_NAMES`, `physiqueOf`, `ratingOf`, `type RatingName`, `type Physique`). `pullTowardsPower` may throw "not yet" until Task 6.
- [ ] **Step 4: Run** `npm run test:fast`, `npm run typecheck`, `npm run lint`. Expected: all pass.
- [ ] **Step 5: Commit**: "Map Ratings to physical quantities and price them as Power".

### Task 5: Ratings in the Genome, and Power's living cost

The biggest task: the physical half of the Genome changes shape, and every reader follows.

**Files:**

- Modify: `src/core/genome.ts`, `tunables.ts`, `boids.ts`, `mass.ts`, `energy.ts`, `steering.ts`, `bites.ts`, `world.ts`, `traitStatistics.ts`, `landscapes.ts` (if it reads a removed Trait), `index.ts`
- Modify: `src/renderer/index.ts`, `src/ui/SpeciesCard.tsx`, `scripts/balance.mts`, `scripts/balanceBar.ts`
- Modify: every test that sets `speed`, `sightRange`, `sightConeWidthRadians`, `bite` or `toughness` (`grep -rln` them; about 200 lines across `src/core/*.test.ts` and `tests/`)
- Test: `src/core/power.test.ts` (create)

**Interfaces:**

- Consumes: Task 4's `physiqueOf`, `ratingOf`, `powerOfTraits`, `PLAIN_PHYSIQUE`, `RATING_BOUNDS`, `SIGHT_SHAPE_BOUNDS`, `PLAIN_SIGHT_SHAPE`.
- `TRAIT_NAMES`: `speed`, `sightRange`, `sightConeWidthRadians`, `bite` and `toughness` become `speedRating`, `sightRating`, `sightShape`, `biteRating` and `toughnessRating`, in the Physical part, with `size` kept. The bounds are `RATING_BOUNDS` and `SIGHT_SHAPE_BOUNDS`. `constrainSight` and `MAX_SIGHT_AREA` go.
- `BoidBuffers` gains a `PhysiqueCache` (in `boids.ts`, beside `MassLawCache`): `speed`, `sightRange`, `sightConeWidthRadians`, `bite`, `toughness` and `power`, each a `Float64Array`. They are filled in `deriveFromGenome` before `cacheMassLaws`, grown in `appendBoid` and copied in `keepBoids`.
- `cacheMassLaws` reads Toughness and speed from the physique cache. The living cost becomes `LIVING_ENERGY_PER_MASS × mass^LIVING_MASS_EXPONENT × ((1 − POWER_SHARE_OF_LIVING) + POWER_SHARE_OF_LIVING × power / 100)`.
  - `LIVING_ENERGY_PER_MASS` is written as `0.018 + PLAIN_FLAT_TRAIT_COSTS`, where `PLAIN_FLAT_TRAIT_COSTS = 50 × 0.0001 + (4π/3) × 0.001 + 1 × 0.005`. These are the flat Sight and Bite costs a plain Boid paid before stage 2; the comment says so. `POWER_SHARE_OF_LIVING = PLAIN_FLAT_TRAIT_COSTS / LIVING_ENERGY_PER_MASS`.
  - `TRAIT_ENERGY_PER_TICK` and the per-Trait loop go.
  - `MASS_1_UPKEEP` is worked out at Power 100 and `massOf(size, 0)`.
- `massLawsOf(genome: Pick<Genome, "size" | RatingName | "sightShape">)`.
- Hot-path readers use the cache: `energy.ts` and `moveBoids` read `boids.speed`, steering reads `boids.sightRange` and `boids.sightConeWidthRadians`, and `bites.ts` reads `boids.bite` and `boids.toughness`.
- `BoidSnapshot` gains `sightConeWidthRadians: number` and `power: number`. `sightRange` stays, cut in Thicket. The world.ts `SpeciesAverages` gains `power`, the average of each Boid's Power.
- Seeds:
  - `DEFAULT_SEED` / `PLAIN_HERBIVORE_SEED`: every Rating 10, `sightShape: PLAIN_SIGHT_SHAPE`.
  - `PLAIN_CARNIVORE_SEED`: `biteRating: ratingOf("biteRating", 2)`, with `toughnessRating` lowered so its Power is within 95–105. It keeps its Attitudes for now (Task 7 changes them).
- Species Card: Ratings in the Physical section, shown as `r.r / 20`, with the physical quantity in the row's `title` (speed in u/s, Sight as range and cone, Bite in Health/s, Toughness). Sight shape gets a row, and a Power row comes from `averages.power` (a Species with no Boids shows as other averages do).
- Renderer: the Sight arc and eye angle read `boid.sightConeWidthRadians`, and the eye angle normalises by `SIGHT_CONE_BOUNDS` (export it from the seam).
- Harness: `balance.mts` sums `physiqueOf(genome).toughness` where it summed `genome.toughness`, and prints `speedRating`. The Runaway filter in `balanceBar.ts` reads `speedRating` and `size`. The default `--traits` list is updated.

- [ ] **Step 1: Write the pin test first, and see it pass on the old model.** In `src/core/power.test.ts`, `"a plain Mass-1 Boid's Digestion is unchanged by Power"` asserts `massLawsOf(...).digestionEnergyPerTick` is close to `0.1370664` (6 places). On the current code that's `massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughness: 0 })`. Run it to confirm it passes, then change its argument to `toughnessRating: 0`. It now fails to compile, which is the failing state.
- [ ] **Step 2: Add the failing behaviour tests** to `power.test.ts`, through `createWorld` and the snapshot:
  - `"a Boid's Power is in its snapshot"`: a plain Boid reads `power` 100. A Boid with every Rating at 15 reads `physiqueOf(...)` 's Power.
  - `"a Boid of more Power spends more Energy living"`: two lone Boids with no Food, at `movementCost: 0` so moving costs nothing, of equal Mass. One has Power 100, the other about 150 (raise `sightRating` and `biteRating`, which add no Mass). After 60 ticks, the ratio of their Energy lost is close to `(1 − s) + s × P / 100`, with P the stronger one's snapshot `power` and s ≈ 0.4408 (`toBeCloseTo`, 2 places).
  - `"Power's living cost grows with Mass as living does"`: two Boids at Power 150, of size 2 and size 8. Each one's extra living cost over its own Power-100 twin is the same share of its own Digestion (`massLawsOf`).
  - `"the plain carnivore's Power is within 95–105"`.
- [ ] **Step 3: Run** `npx vitest run src/core/power.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement** the interfaces above.
- [ ] **Step 5: Migrate every test that set a removed Trait.** Replace each quantity with `ratingOf(<rating>, <quantity>)` from the seam. Where a quantity is out of reach (speed 0, say), use the nearest end (`speedRating: 0`) and check the test still means what it says. Sight tests set `sightRating` and `sightShape`. Delete tests of `constrainSight`, and replace them with a genome test that a Sight Rating and shape out of bounds are clamped.
- [ ] **Step 6: Run** `npm run test:fast`, `npm run typecheck`, `npm run lint`, `npm run format:check`. Expected: all pass, apart from scenario tests skipped per the Global Constraints, each listed in the report. Then run `npm run balance -- --seeds 1 --rates 1 --ticks 9000` and confirm it runs.
- [ ] **Step 7: Commit**: "Make speed, Sight, Bite and Toughness Ratings, and charge Power in living cost".

### Task 6: The pull to the middle

**Files:**

- Modify: `src/core/ratings.ts` (`pullTowardsPower`), `src/core/genome.ts` (`mutateTraits`), `src/core/newcomers.ts`, `src/core/tunables.ts`
- Test: `src/core/reproduction.test.ts`, `src/core/newcomers.test.ts`

**Interfaces:**

- Consumes: `powerOfTraits`, `priceOf`, `POWER_PRICE_EXPONENT`.
- Tunable: `POWER_PULL_AT_DEFAULT_MUTATION = 0.1`, the share of the way to 100 a Child's Power moves per Reproduction at the default Mutation rate.
- In `mutateTraits`, after jitter and constraints, call `pullTowardsPower(traits, childBase, Math.min(1, POWER_PULL_AT_DEFAULT_MUTATION × mutationRate / DEFAULT_ENVIRONMENT.mutationRate))`. The rate-0 early return stays, so a Child is an exact copy.
- `newcomerSeed` (`src/core/newcomers.ts`) applies the full pull (share 1) to the jittered Seed, so a Newcomer's Ratings take a random shape at Power 100. It does this through `pullTowardsPower` on a scratch buffer, outside the hot path.
- `pullTowardsPower`: with P the Power at `base`, target T = P + share × (100 − P). If P is 0 it does nothing. Otherwise it scales every Rating by f = (T / P)^(1 / POWER_PRICE_EXPONENT) and clamps to `RATING_BOUNDS`. This is exact because the price is a power of the Rating. If Task 10 changes the price curve's shape, the closed form must change with it.

- [ ] **Step 1: Write the failing tests** in `reproduction.test.ts`. Each places 200 Boids ready to reproduce on the first tick, with `movementCost: 0` and Energy at their Reproduction threshold, as the existing Reproduction tests do, and reads the Children after one tick:
  - `"Mutation pulls a Child's Power part of the way towards 100"`: parents with every Rating 15 (Power ≈ 183.7). The Children's mean Power is within 3 of P + 0.1 × (100 − P), where P is the parents' Power.
  - `"the pull keeps the shape of a Boid's Ratings"`: parents with speed Rating 18, Sight 10, Bite 4 and Toughness 4. The Children's mean speed Rating ÷ mean Sight Rating is within 5% of 1.8.
  - `"a weak Boid is pulled up towards 100"`: parents with every Rating 5. The Children's mean Power is above the parents'.
  - **Review Focus 1**, `"a Boid with every Rating at 0 reproduces without a NaN"`: every Child Trait is finite.
  - **Review Focus 2**, `"at the highest Mutation rate no Child's Power overshoots 100"`: `mutationRate: 0.5`, parents at Power ≈ 183.7. Every Child's Power is ≥ 100 − 1e-9.
  - The existing `"at a Mutation rate of 0 a Child is an exact copy"` test (or its equivalent) still passes.
  - **Review Focus 5**, in `src/core/newcomers.test.ts`, `"a Newcomer's Power is 100"`: 50 `createSpecies` actions of each kind (as that file builds them). Every Seed's `physiqueOf(seed).power` is within 0.5 of 100, and the Seeds' speed Ratings are not all equal.
- [ ] **Step 2: Run** `npx vitest run src/core/reproduction.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the pull.
- [ ] **Step 4: Run** `npm run test:fast`, `npm run typecheck`, `npm run lint`. Expected: all pass.
- [ ] **Step 5: Commit**: "Pull each Child's Power towards 100 as it mutates".

### Task 7: Size bands, without the approach and group-size Cues

**Files:**

- Modify: `src/core/genome.ts`, `attitudes.ts`, `steering.ts`, `boids.ts` (`groupSize` and `nextGroupSize` go), `tunables.ts` (`GROUP_RANGE` and `GROUP_CUE_HALF_SIZE` go, unless something else reads them), `src/ui/SpeciesCard.tsx`
- Modify: tests that set `sizeAttitude`, `approachAttitude` or `groupAttitude` (`attitudes.test.ts`, `bites.test.ts`, `kills.test.ts`, `foodWeb.test.ts`, `eatingTime.test.ts`, `tallies.test.ts`, `thicketSight.test.ts`, `tickOrder.test.ts`, `world.test.ts`, `speciation.test.ts`, `genome.test.ts`)
- Test: `src/core/attitudes.test.ts`

**Interfaces:**

- `TRAIT_NAMES`: `sizeAttitude`, `approachAttitude` and `groupAttitude` become `smallerAttitude`, `similarAttitude` and `largerAttitude` (`ATTITUDE_BOUNDS`, all 0 in `DEFAULT_SEED`).
- Tunable `SIZE_BANDS = { similarWithin: 0.05, distinctFrom: 0.2 }`, on the relative size Cue ρ = (other − own) / (other + own). With s = smoothstep(similarWithin, distinctFrom, |ρ|):
  - the larger weight is s when ρ > 0, else 0;
  - the smaller weight is s when ρ < 0, else 0;
  - the similar weight is 1 − s.
- `attitudeTowardsBoid` = the three weights × their Attitudes + `dietAttitude` × the other's Diet. Its `CueSource` loses `forwardX`, `forwardY` and `groupSize` if nothing else needs them there.
- `mayChaseBoids`: any size band Attitude > 0, or `dietAttitude > 0`.
- `PLAIN_CARNIVORE_SEED`: `smallerAttitude: 1`, `similarAttitude: 1`, `largerAttitude: 0`. It no longer sets the approach or size Attitude.
- Species Card rows: "Smaller Boids", "Boids its size", "Larger Boids".

- [ ] **Step 1: Write the failing tests** in `attitudes.test.ts`, reusing its `turnFrom` helper. Replace the size, approach and group-size tests with these:
  - `"a Boid chases another of about its size by its similar Attitude"`: watcher size 4, `similarAttitude: 3`, Coral of size 4 ahead to the north. The watcher turns north. With `similarAttitude: -3` it turns south.
  - `"a Boid treats much smaller and much larger Boids by their own bands"`: a Coral of size 1 ahead to the north. `smallerAttitude: 3` turns the watcher north, and `largerAttitude: 3` alone doesn't turn it. Then the mirror image with a Coral of size 15.
  - **Review Focus 4**, `"an Attitude changes smoothly as the other's size crosses a band edge"`: the watcher has `smallerAttitude: -4, similarAttitude: 4, largerAttitude: 0`. Over Coral sizes from 2.0 to 6.0 in steps of 0.01, the turn changes by less than 0.01 radians between neighbouring sizes.
  - `"no Attitude responds to which way another Boid heads or to its group"`: a Coral heading straight at the watcher and one heading away draw the same turn, and so do a lone Coral and one among five Corals out of Sight.
- [ ] **Step 2: Run** `npx vitest run src/core/attitudes.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the interfaces above, then migrate the tests listed under Files. A test that chased smaller Boids with `sizeAttitude: -1` now uses `smallerAttitude: 1` (and `similarAttitude: 1` where its prey is about its size). A test that chased fleeing Boids by approach uses the band its prey falls in.
- [ ] **Step 4: Run** `npm run test:fast`, `npm run typecheck`, `npm run lint`, `npm run format:check`. Expected: all pass, with skipped scenario tests listed.
- [ ] **Step 5: Commit**: "Respond to other Boids by size bands, and drop the approach and group-size Cues".

### Task 8: Herding, with separation as a law

**Files:**

- Modify: `src/core/genome.ts`, `steering.ts`, `tunables.ts`, `src/ui/SpeciesCard.tsx`
- Modify: `flocking.test.ts` and any test setting `separationWeight`, `alignmentWeight` or `cohesionWeight`
- Test: `src/core/flocking.test.ts`

**Interfaces:**

- `TRAIT_NAMES`: `separationWeight`, `alignmentWeight` and `cohesionWeight` become `herding` (`ATTITUDE_BOUNDS`, 1 in `DEFAULT_SEED`). It moves to a "Flocking" section of one row on the Species Card.
- Tunables: `SEPARATION_WEIGHT = 3`, `COHESION_PER_HERDING = 1`, `ALIGNMENT_PER_HERDING = 0.8`, today's default weights. So Herding 1 flocks as a plain Boid does today.
- Steering, when a Boid sees flockmates:
  - `desire += SEPARATION_WEIGHT × separation`;
  - plus, at `herding > 0`, `herding × (ALIGNMENT_PER_HERDING × alignment + COHESION_PER_HERDING × cohesion)`;
  - at `herding < 0`, plus `herding × COHESION_PER_HERDING × cohesion`, with no alignment.

- [ ] **Step 1: Write the failing tests** in `flocking.test.ts`. Replace the per-weight tests:
  - `"a herding Boid steers towards and aligns with its own Species"`: `herding: 2`. A flockmate ahead to the north, 40 units off and heading north, turns the watcher north.
  - `"an avoiding Boid steers away from its own Species"`: `herding: -2`, same set-up. The watcher turns south.
  - `"a Boid that ignores its Species still keeps its distance"`: `herding: 0`. A flockmate 10 units ahead to the north (inside the separation range) turns the watcher south, and one 40 units off doesn't turn it.
- [ ] **Step 2: Run** `npx vitest run src/core/flocking.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the interfaces above, then migrate the remaining tests.
- [ ] **Step 4: Run** `npm run test:fast`, `npm run typecheck`, `npm run lint`, `npm run format:check`. Expected: all pass, with skipped scenario tests listed.
- [ ] **Step 5: Commit**: "Replace cohesion and alignment with Herding, and make separation a law".

### Task 9: The Power criterion in the harness

**Files:**

- Modify: `scripts/balanceBar.ts`, `scripts/balance.mts`
- Test: `tests/balance-bar.test.ts`

**Interfaces:**

- `SUCCESS_CRITERIA` gains `powerBand: { min: 90, max: 110 }` and `powerShare: 0.75`.
- A seed ending's per-Species averages gain `power` (from `SpeciesSnapshot.averages.power`). The seed-ending line prints it after the existing averages.
- `judgeSuccessCriteria`'s "Power is kept in balance" condition, at the default rate, passes when in every seed at least `powerShare` of the Species alive at the end have an average Power within `powerBand`. The finding names the seeds and Species outside the band. With no Species alive in a seed, that seed is skipped.

- [ ] **Step 1: Write the failing tests** in `tests/balance-bar.test.ts`, in its existing style:
  - `"Power passes when three-quarters of each seed's Species are within 90–110"`: one seed with 4 Species at 95, 100, 108 and 130 passes.
  - `"Power fails and names the Species outside the band"`: one seed with 2 Species at 100 and 130 fails, and the finding includes the second Species' name.
- [ ] **Step 2: Run** `npx vitest run tests/balance-bar.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the interfaces above.
- [ ] **Step 4: Run** `npx vitest run tests/` and `npm run balance -- --seeds 1 --rates 1 --ticks 9000`. Expected: pass, and the Power line reports instead of "not checked".
- [ ] **Step 5: Commit**: "Report whether Power stays near 100".

### Task 10: Retune, and the stage-2 baseline

**Files:**

- Modify: `src/core/tunables.ts` (and Seeds there)
- Un-skip: every scenario test skipped by Tasks 5–8, fixed or with its expectation changed. Each change is justified in the commit.
- Modify: `docs/superpowers/baselines/2026-12-27-stage-2.md` (the second half)
- Modify: `docs/adr/0010-…` (Consequences, with what the retune found)

- [ ] **Step 1: Run the gate as it stands:** `npm run balance -- --landscape <name>` for all five Landscapes. Save each output in the scratchpad.
- [ ] **Step 2: Retune until the gate passes on every Landscape.**
  - **Tunables:** the Rating scales, `POWER_PRICE_EXPONENT`, `POWER_SHARE_OF_LIVING` (keep the Mass^0.75 scaling), `POWER_PULL_AT_DEFAULT_MUTATION`, `SIZE_BANDS`, the Speciation threshold (aim for about 1–3 Speciations per 10 minutes, as today), and the Plain Seeds within Power 95–105. If the price curve changes shape, keep the Task 4 and Task 6 tests true.
  - **Every tunable stays a design ratio, with its comment updated.** Don't trade the gate for the success criteria.
  - **Keep a log** of each change and its reason. For a quick loop, use `npm run balance -- --landscape <name> --seeds 1,2,3 --rates 1`. Confirm each candidate with the full runs.
- [ ] **Step 3: Un-skip the scenario tests** and make them pass, with coarse expectations only. Run `npm test`. Expected: all pass.
- [ ] **Step 4: Write the stage-2 baseline's second half:**
  - the commit the runs used;
  - per Landscape, the final output;
  - the retune log;
  - a before-against-after section. Its table has the stage-1 baseline's headline rows plus Power, comparing the re-read "after plain starts" (Task 2) with stage 2.

  Say plainly what moved and what didn't. In particular, say whether Runaway size or speed Traits fell, and whether carnivores survive less often.

- [ ] **Step 5: Update ADR 0010's Consequences** with what the retune found.
- [ ] **Step 6: Run** `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`. Expected: all pass.
- [ ] **Step 7: Commit**: "Retune stage 2 to the gate and record its baseline". The PR body (written when the branch finishes) lists:
  - the Niche-rule change (herding read from behaviour) and its threshold;
  - the calls marked "(Claude's call)" in the spec;
  - deviations from this plan;
  - deferred items.
