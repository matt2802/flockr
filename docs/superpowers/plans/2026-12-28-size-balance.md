# Size balance — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make small, medium and big Boids all viable. Ratings cost absolute Energy, Reproduction has a smaller size edge, every Mouthful has a fixed part of Eating Time, two Food band Attitudes replace the Food Attitude, and the Landscapes lean different ways. Then retune once, so mixed Food can hold a small and a big Species, uniform Food a medium one, and Boid counts stay within the hot path's budget.

**Architecture:** Three Mass laws change in `src/core/mass.ts`: the living cost, reproduction Energy and Eating Time. Each is unchanged at Mass 1. The Food Attitude becomes two Traits, `smallFoodAttitude` and `richFoodAttitude`. They are blended per Food by its Food Richness in the eater's own Mouthfuls. Steering uses the blend to pick the Food target, and eating uses it to decide whether to eat. The harness gains a reported "size endings" line, and a Balance Bar condition that caps mean Boids at the end.

**Tech Stack:** TypeScript, Vitest, React (Species Card only), Node child processes (the harness).

**Spec:** `docs/superpowers/specs/2026-12-28-size-balance-design.md`, which builds on `docs/superpowers/specs/2026-12-27-behaviour-model-design.md` and stage 2's `docs/superpowers/specs/2026-12-27-ratings-and-power-design.md`. Read the spec first. Then read:

- `docs/coding-standards.md`;
- `GLOSSARY.md`;
- ADRs 0003, 0005, 0007 and 0010;
- `docs/superpowers/baselines/2026-12-27-stage-2.md`.

The spike that measured sections 1 and 2 left local branches `spike/size-drift-v1b` (absolute Power pricing) and `spike/size-drift-v2` (Reproduction Energy at Mass^0.75), one commit each, in `src/core/mass.ts`. They are useful references, not code to merge.

## Global Constraints

- **Pure and deterministic core.** The core stays pure and deterministic (ADR 0002): no `Math.random`, `Date` or frame time in `src/core`.
- **The hot path allocates nothing,** and uses indexed `for` loops. The Food band blend is a few arithmetic operations per candidate Food, with no arrays or objects made per tick.
- **Glossary first.** A term is in `GLOSSARY.md` before it names anything in code. `tests/glossary-avoid-words.test.ts` fails on any _Avoid_ word in `src`, `scripts` or `tests`. "Handling time" is already an Avoid word: the fixed part is "the fixed part of Eating Time".
- **Every balance number lives in `src/core/tunables.ts`** (core), or in `NICHE_RULES`, `BALANCE_BAR` or `SUCCESS_CRITERIA` (harness). Each is a design ratio, with a comment saying what it is relative to.
- **Mass-1 anchors don't move.** A plain Mass-1 Boid's Upkeep, Digestion, Mouthful, whole Eating Time (10 ticks) and reproduction Energy stay as they are. Every law below must equal today's at Mass 1.
- **Test through the seam** (`src/core/index.ts`); lint stops tests importing core internals. Test names use Glossary terms. Slow seeded tests stay coarse and live in `*.scenario.test.ts` or `defaultWorld.test.ts`.
- **Commits.** Commit by path. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Checks.** The TDD loop is `npm run test:fast`. At the end of every task, `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm run test:fast` must all be green. Before the PR, run `npm test`.
- **Scenario tests broken by a model change go to the retune** (Task 9), not to the task that broke them. Mark each `it.skip` with a `// Task 9:` comment saying why, and list it in the task's report.
- **The gate.** On every Landscape at the default Environment:
  - no seed falls to 0 Boids;
  - more Boids at Food regrowth 0.5× < 1× < 2×;
  - at least 2 Species alive in 4 of 5 seeds;
  - mean Boids at the end under 2,000 at every rate of the dial.

  The size endings and the existing success criteria are reported, not required.

- **Names in code,** fixed here so tasks agree:
  - Traits `smallFoodAttitude` and `richFoodAttitude`, replacing `foodAttitude`;
  - tunables `POWER_MASS_EXPONENT`, `REPRODUCTION_MASS_EXPONENT`, `EATING_TIME_FIXED_SHARE` and `FOOD_BANDS`.

## Review Focus

1. **The smallest Boid (size 1, no Toughness, Mass 1/16) eating a crumb.** A Mouthful cut short to a sliver still holds it for the whole fixed part of Eating Time, and never for a negative or NaN time. Test in Task 4.
2. **A Boid with every Rating at 0 (Power 0) at the smallest Mass.** Its living cost stays positive and finite. Test in Task 2.
3. **Energy Capacity at the smallest and largest Mass.** It is at least the reproduction Energy, so every Boid can still reproduce under the new Reproduction Energy law. Test in Task 3.
4. **A Boid that flees small Food and chases rich Food,** with a crumb nearer than a bush in Sight. It heads for the bush, and doesn't eat a crumb it touches. Test in Task 7.
5. **Plain continuity.** A Boid whose two Food band Attitudes are equal behaves exactly as today's Food Attitude of that value, at any Food Richness and Mass, including a huge Boid whose Mouthful dwarfs every Food. Test in Task 7.

---

### Task 1: Glossary, ADR 0011, ADR amendments and the sprint plan

**Files:**

- Modify: `GLOSSARY.md`, `docs/adr/0003-*.md`, `docs/adr/0005-*.md`, `docs/adr/0007-*.md`, `docs/adr/0010-*.md`, `docs/superpowers/specs/2026-12-27-behaviour-model-design.md`
- Create: `docs/adr/0011-size-is-balanced-by-absolute-rating-prices-and-food-grain.md`

**Interfaces:**

- Produces: the Glossary entry **Food bands**, which later tasks name in code as `smallFoodAttitude` and `richFoodAttitude`.

- [ ] **Step 1: Glossary.**
  - Add **Food bands**. These are the two Attitudes a Boid has towards Food, by its Food Richness measured in the Boid's own Mouthfuls (the Cue):
    - towards small Food, below about one Mouthful;
    - towards rich Food, from several Mouthfuls up.

    They blend smoothly between. _Avoid_: food preference, taste.

  - Rewrite:
    - **Attitude** and **Cue**: the Food Attitude becomes the Food bands.
    - **Food**: a Boid eats a Food it touches when its Food band Attitude towards that Food is to chase.
    - **Eating Time**: a fixed part, the same at any Mass, plus a part that grows with Mass. A Mouthful cut short pays the whole fixed part and its share of the rest.
    - **Power**: its share of living cost is absolute Energy, the same at any Mass.
    - **Reproduction** and **Mass**: the Energy needed grows with Mass, but more slowly, so small Boids no longer breed proportionally faster.
    - **Energy Capacity**, if its wording names the old law.
  - Keep "Handling time" on Eating Time's Avoid list.
  - Before adding the Avoid words "food preference" and "taste", grep `src`, `scripts` and `tests` for them.
- [ ] **Step 2: ADR 0011,** in the shape of ADRs 0009 and 0010.
  - **Title:** the decision.
  - **Context:** the spike's findings, from the spec's "What the spike found".
  - **Decision:**
    - Power's share in absolute Energy (`POWER_MASS_EXPONENT`);
    - Reproduction Energy at Mass^0.75 (`REPRODUCTION_MASS_EXPONENT`), with the consequence the spec states: a full store lasts the same at any size, and small Boids still run dry sooner through the Gut;
    - the fixed part of Eating Time;
    - the Food bands;
    - Landscapes leaning a size.
  - **Considered Options:** the spec's A, B and C, and Power priced by Mass^1 (measured worse).
  - **Consequences:** write "to be filled in by the retune (Task 9)".
- [ ] **Step 3: Amendment notes.** Add an italic note, in the style of those in ADRs 0001 and 0003, to each of:
  - 0003 (the Reproduction Energy law);
  - 0005 (the fixed part of Eating Time, and the Food bands replacing the Food Attitude);
  - 0007 (Landscapes lean a size);
  - 0010 (Power's share priced in absolute Energy).

  Each points to ADR 0011.

- [ ] **Step 4: The sprint design doc.**
  - In its Stages list, insert "**2b. Size balance.**" between stages 2 and 3, with one line and the spec's path.
  - Under Feeding, after "Small meals are eaten on the move", add a note: stage 4's spec must keep the fixed part of Eating Time for every Mouthful, or replace small Boids' edge on crumbs with another, or this stage is undone (size-balance spec).
- [ ] **Step 5: Check and commit.**

Run: `npx vitest run tests/glossary-avoid-words.test.ts && npm run format:check`. Expected: PASS.

```bash
git add GLOSSARY.md docs/adr docs/superpowers/specs/2026-12-27-behaviour-model-design.md
git commit -m "Glossary and ADR 0011 for size balance" -- GLOSSARY.md docs/adr docs/superpowers/specs/2026-12-27-behaviour-model-design.md
```

---

### Task 2: Ratings cost absolute Energy

**Files:**

- Modify: `src/core/mass.ts` (`livingEnergyPerTickOf`), `src/core/tunables.ts`
- Test: `src/core/power.test.ts`

**Interfaces:**

- Produces, in `tunables.ts`:

```ts
/**
 * The power of Mass that Power's share of living cost grows with (ADR 0011). 0: a Rating costs the
 * same Energy at any size, as the absolute speed, Sight and Bite it gives are the same at any size.
 * At Mass 1 any value gives today's cost. The retune may raise it towards LIVING_MASS_EXPONENT.
 */
export const POWER_MASS_EXPONENT = 0;
```

- The living cost becomes `LIVING_ENERGY_PER_MASS × ((1 − s) × mass^LIVING_MASS_EXPONENT + s × mass^POWER_MASS_EXPONENT × power / PLAIN_POWER)`, with `s = POWER_SHARE_OF_LIVING`. Rewrite the function's doc comment to say why.

- [ ] **Step 1: Write the failing tests** in `power.test.ts`, using its `livingOver` helper. Small Boids are `{ size: 2, toughnessRating: 0 }`, Mass 1/4.

```ts
it("charges a small Boid the same Energy for Power as a big one, since Power buys the same speed and Sight at any size", () => {
  // Power 150 against Power 100 costs the same extra Energy per tick at Mass 1/4 as at Mass 1.
  const [smallPlain, smallStrong, bigPlain, bigStrong] = livingOver(
    [
      { size: 2, toughnessRating: 0 },
      { size: 2, toughnessRating: 0, ...stronger },
      { toughnessRating: 0 },
      { toughnessRating: 0, ...stronger },
    ],
    100,
  );
  const smallExtra = (smallStrong?.lost ?? NaN) - (smallPlain?.lost ?? NaN);
  const bigExtra = (bigStrong?.lost ?? NaN) - (bigPlain?.lost ?? NaN);
  expect(smallExtra).toBeGreaterThan(0);
  expect(smallExtra / bigExtra).toBeCloseTo(1, 2);
});

it("keeps a Boid of Power 0 at the smallest size paying a positive, finite living cost", () => {
  const zeros = { size: 1, speedRating: 0, sightRating: 0, biteRating: 0, toughnessRating: 0 };
  const [tiny] = livingOver([zeros], 50);
  expect(tiny?.power).toBe(0);
  expect(Number.isFinite(tiny?.lost)).toBe(true);
  expect(tiny?.lost ?? 0).toBeGreaterThan(0);
});
```

Keep the existing test "a plain Mass-1 Boid's Digestion is unchanged by Power", and any test pinning a Mass-1 Boid's Upkeep. They must stay green unchanged.

- [ ] **Step 2: Run them.** `npx vitest run src/core/power.test.ts`. Expected: the first fails (today the ratio is 0.25^0.75 ≈ 0.354). The second may already pass. That's fine: it pins Review Focus 2.
- [ ] **Step 3: Implement** the tunable and the law.
- [ ] **Step 4: Run the tests.**
  - `npx vitest run src/core/power.test.ts`: expected PASS.
  - `npm run test:fast`: any non-scenario test whose expectation depended on the old Mass scaling of Power, fix to the new law, and name it in the report.
- [ ] **Step 5: Commit.**

```bash
git add src/core/mass.ts src/core/tunables.ts src/core/power.test.ts
git commit -m "Price Power in absolute Energy, the same at any Mass" -- src/core/mass.ts src/core/tunables.ts src/core/power.test.ts
```

---

### Task 3: A smaller edge in Reproduction

**Files:**

- Modify: `src/core/mass.ts` (`reproductionEnergyOf`), `src/core/tunables.ts`
- Test: `src/core/reproduction.test.ts`, or `src/core/energyCapacity.test.ts` if that suits better

**Interfaces:**

- Produces, in `tunables.ts`:

```ts
/**
 * The power of Mass that the Energy needed for Reproduction grows with (ADR 0011). Below 1, as living
 * costs and Digestion grow with LIVING_MASS_EXPONENT, so a small Boid no longer breeds proportionally
 * faster on the same Food, and so no longer evolves faster. At Mass 1 any value gives today's
 * REPRODUCTION_ENERGY_PER_MASS. The retune may move it between 0.75 and 1.
 */
export const REPRODUCTION_MASS_EXPONENT = 0.75;
```

- `reproductionEnergyOf(mass) = REPRODUCTION_ENERGY_PER_MASS × mass ** REPRODUCTION_MASS_EXPONENT`. Energy Capacity stays `ENERGY_CAPACITY_PER_REPRODUCTION_ENERGY × reproductionEnergyOf(mass)`. Update `REPRODUCTION_ENERGY_PER_MASS`'s comment and the function's doc comment.

- [ ] **Step 1: Write the failing tests,** through `massLawsOf`, with `PLAIN_HERBIVORE_SEED` and `toughnessRating: 0`:

```ts
it("needs Energy for Reproduction growing with Mass as Digestion does, so a small Boid breeds no faster for its size", () => {
  const small = massLawsOf({ ...PLAIN_HERBIVORE_SEED, size: 2, toughnessRating: 0 });
  const plain = massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 });
  // Ticks of full Digestion to earn the Energy to reproduce: the same at Mass 1/4 as at Mass 1.
  expect(small.reproductionEnergy / small.digestionEnergyPerTick).toBeCloseTo(
    plain.reproductionEnergy / plain.digestionEnergyPerTick,
    6,
  );
  expect(plain.reproductionEnergy).toBeCloseTo(60, 9); // unchanged at Mass 1
});

it("lets every Boid hold the Energy it needs to reproduce, at the smallest and largest sizes", () => {
  for (const size of [1, 15]) {
    const laws = massLawsOf({ ...PLAIN_HERBIVORE_SEED, size, toughnessRating: 0 });
    expect(laws.energyCapacity).toBeGreaterThanOrEqual(laws.reproductionEnergy);
  }
});
```

Read `REPRODUCTION_ENERGY_PER_MASS` before trusting the 60. If it isn't 60, use its value, read through a Mass-1 Boid's laws on main.

- [ ] **Step 2: Run them.** Expected: the first fails, and the second passes (it pins Review Focus 3).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the tests, then `npm run test:fast`. Fix any non-scenario test that read the old proportional law, and name it in the report.
- [ ] **Step 5: Commit**, with the message "Need Energy for Reproduction growing with Mass^0.75". Add and commit by path.

---

### Task 4: The fixed part of Eating Time

**Files:**

- Modify: `src/core/mass.ts` (`eatingTicksOf`, plus a new internal `heldTicksOf`), `src/core/eating.ts` (`swallow`), `src/core/tunables.ts`
- Test: `src/core/eatingTime.test.ts`

**Interfaces:**

- Produces, in `tunables.ts`:

```ts
/**
 * The share of a Mass-1 Boid's whole Eating Time that is fixed, the same at any Mass, and paid in
 * full by every Mouthful, even one cut short (ADR 0011). A small Boid at a bush pays it on each of
 * its many tiny Mouthfuls; a big Boid on crumbs pays it for each scrap. So crumbs favour small Boids,
 * bushes big ones, and Food of a few Mouthfuls a medium one.
 */
export const EATING_TIME_FIXED_SHARE = 0.5;
```

- In `mass.ts`:

```ts
/** The fixed part of every Mouthful's Eating Time, in ticks: EATING_TIME_FIXED_SHARE of a Mass-1 Boid's whole one. */
const EATING_TIME_FIXED_TICKS = EATING_TIME_FIXED_SHARE * EATING_TIME_TICKS_PER_MASS;
/** The ticks a whole Mouthful holds a Boid of `mass` still: the fixed part, and the rest growing with Mass. Unchanged at Mass 1. */
export function eatingTicksOf(mass: number): number; // fixed + (EATING_TIME_TICKS_PER_MASS − fixed) × mass ** EATING_TIME_MASS_EXPONENT
/** The ticks a Mouthful of `taken`, out of a whole one of `mouthful`, holds a Boid of `mass` still: the whole fixed part, and its share of the rest. */
export function heldTicksOf(mass: number, taken: number, mouthful: number): number;
```

- `swallow` sets `eatingTicksLeft[i] = heldTicksOf(mass, taken, mouthfulOf(mass))`. The fixed part applies to every Mouthful: Food, Carcass and kill.
- `MOUTHFUL_ENERGY_PER_MASS` is defined from `EATING_TIME_TICKS_PER_MASS`. Leave it as it is, so the Mouthful and every Food's Energy stay unchanged.

- [ ] **Step 1: Update and add tests** in `eatingTime.test.ts`.
  - **Replace** "holds a Boid for only the part of its Eating Time that a part Mouthful is of a whole one". The new test holds a plain Mass-1 Boid for the whole fixed part plus its share of the rest. Use its `firstMouthful` helper: a half Mouthful holds it for about `5 + 5 / 2` ticks against about 10 for a whole one, each within 1 tick. Name it "holds a Boid for the whole fixed part of its Eating Time and its share of the rest, for a part Mouthful".
  - Add:

```ts
it("holds even the smallest Boid for the whole fixed part on a sliver of Food, and never for a negative time", () => {
  const tiny = { size: 1, toughnessRating: 0 };
  const sliver = firstMouthful(tiny, 1e-6);
  expect(sliver.heldTicks).toBeGreaterThanOrEqual(4);
  expect(sliver.heldTicks).toBeLessThanOrEqual(6);
});

it("makes a small Boid take in less per tick held at a bush, for its Digestion, than a plain Boid", () => {
  // A rich Food the small Boid takes many Mouthfuls of: the fixed part weighs on each.
  const small = firstMouthful({ size: 2, toughnessRating: 0 }, 1000);
  const plain = firstMouthful({ toughnessRating: 0 }, 1000);
  const smallLaws = massLawsOf({ ...PLAIN_HERBIVORE_SEED, size: 2, toughnessRating: 0 });
  const plainLaws = massLawsOf({ ...PLAIN_HERBIVORE_SEED, toughnessRating: 0 });
  expect(small.taken / small.heldTicks / smallLaws.digestionEnergyPerTick).toBeLessThan(
    plain.taken / plain.heldTicks / plainLaws.digestionEnergyPerTick,
  );
});
```

- Keep "holds a big Boid still longer than a small one, though it takes in more per tick held". It must stay green.
- Check that a whole Mouthful still holds a plain Mass-1 Boid for about 10 ticks. That's the Mass-1 anchor. Add the check if no existing test pins it.
- [ ] **Step 2: Run them.** `npx vitest run src/core/eatingTime.test.ts`. Expected: the replaced test and the sliver test fail on today's code.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the tests and `npm run test:fast`. Fix any non-scenario test that read the old proportional hold, and name it.
- [ ] **Step 5: Commit**, with the message "Give every Mouthful a fixed part of Eating Time". Add and commit by path.

---

### Task 5: The harness: size endings, and a cap on Boids

**Files:**

- Modify: `scripts/balanceBar.ts`, `scripts/balance.mts`
- Test: `tests/balance-bar.test.ts`

**Interfaces:**

- Produces, in `balanceBar.ts`:

```ts
// BALANCE_BAR gains:
/** The most Boids a seed may average at the end, at every rate of the dial: the hot path's budget (coding standards). */
mostMeanBoids: 2000,

// SUCCESS_CRITERIA gains:
sizeEndings: {
  /** A herbivore Species counts once it holds at least this many Boids at the end... */
  establishedBoids: 10,
  /** ...and at least this share of the seed's herbivores, whichever is larger. */
  establishedShare: 0.05,
  /** Two established herbivore Species whose average Masses differ by at least this much make a split. */
  splitRatio: 2.5,
  /** A seed ends medium when its established herbivores are all within this ratio of each other... */
  mediumRatio: 1.5,
  /** ...and all within these Masses (the Niche rules' small and large lines). */
  mediumMass: { min: 0.5, max: 2 },
},

export type Verdict = "pass" | "fail" | "not checked" | "reported";

// BarJudgement gains: readonly crowding: Condition;  // and `overall` counts it
// SuccessReport gains: readonly sizeEndings: Condition; // verdict "reported"

/** Per seed at the default rate: its established herbivore Species' average Masses, and how it ended. */
export function sizeEndingsOf(runs: readonly BarRun[], defaultRate: number): readonly SizeEnding[];
export interface SizeEnding {
  readonly seed: number;
  readonly herbivoreMasses: readonly number[]; // established herbivores, by Diet ≤ CARNIVORE_DIET_THRESHOLD
  readonly ending: "split" | "medium" | "other";
}
```

- **The `crowding` condition:** fail when any rate's mean Boids at the end, over its seeds, is 2,000 or more. Its finding names the rate and the mean.
- **The `sizeEndings` condition:** verdict `"reported"`. Its finding reads like "splits in seeds 2, 4; medium in 1, 3; median herbivore Mass 0.62", where the median is over every established herbivore Species at the default rate.
- **The seed-ending line** in `balance.mts` prints each seed's established herbivore Masses, to 2 places.
- **Printing:** wherever verdicts are printed, `"reported"` prints as `REPORT`.
- **Unchanged:** the "Landscapes differ" and "3 of 25 seeds" lines are summed across Landscapes in the baseline document (Task 9). The harness runs one Landscape at a time and doesn't judge them.

- [ ] **Step 1: Write the failing tests,** in `tests/balance-bar.test.ts`, with its fixture helpers:
  - A seed with herbivore Species of Mass 0.3 (40 Boids) and 1.0 (30 Boids) is a split.
  - The same seed with the Mass-0.3 Species at 3 Boids, out of 300 herbivores, is not a split: that Species isn't established.
  - A seed with one herbivore Species of Mass 1.0 is medium, and one with Masses 0.8 and 1.1 is medium.
  - A seed whose only herbivore Species has Mass 0.3 is other.
  - A carnivore Species is never counted.
  - `crowding` fails when the 2× runs average 2,100 Boids at the end, and passes at 1,900. `overall` fails with it.
  - `sizeEndings.verdict` is `"reported"`, and its finding names the split and medium seeds.
- [ ] **Step 2: Run.** `npx vitest run tests/balance-bar.test.ts`. Expected: FAIL, since the new names aren't defined.
- [ ] **Step 3: Implement,** then print both in `balance.mts`.
- [ ] **Step 4: Verify.**
  - `npx vitest run tests/` passes.
  - Run `npm run balance -- --landscape classic --seeds 1 --rates 1 --ticks 6000`. It prints the size endings line and the crowding line. Paste both into the report.
- [ ] **Step 5: Commit**, with the message "Report size endings, and cap mean Boids at the hot path's budget". Add and commit by path.

---

### Task 6: Mechanism check (stop point)

**Files:**

- Create: `docs/superpowers/baselines/2026-12-28-size-balance.md` (its first section)

**Interfaces:**

- Consumes: Tasks 2–5. No code changes are committed. Any probe value is reverted before committing.

- [ ] **Step 1: Run** at full length, in the background, saving the outputs under the scratchpad path the controller gives:
  - `npm run balance -- --landscape classic --seeds 1,2,3,4,5 --rates 1`;
  - the same for `oasis` and `archipelago`.
- [ ] **Step 2: Probe the fixed part** on Classic at `EATING_TIME_FIXED_SHARE` 0.25 and 0.75. Use the same command, with the tunable changed locally and not committed.
- [ ] **Step 3: Write the baseline's first section,** "Mechanism check". Cover:
  - a table, per run, of size endings per seed, median herbivore Mass, Boids at the end, carnivores alive and Runaway size count, against stage 2's numbers for those Landscapes;
  - whether any seed split;
  - what the probes showed;
  - the machine (`uname -m`) and the commit.
- [ ] **Step 4: The stop rule.** If no run, probes included, has a split seed, report **BLOCKED**, with the table and what was tried. Don't go on. The spec makes the rest of the stage wait on this check, so the controller takes it to the user. If any run splits, report DONE.
- [ ] **Step 5: Commit** the document only, with the message "Size balance: mechanism check".

---

### Task 7: Food bands

**Files:**

- Modify:
  - `src/core/genome.ts`, `src/core/tunables.ts`, `src/core/attitudes.ts` (the blend), `src/core/steering.ts` (target choice), `src/core/food.ts` (`FOOD_SOURCE`), `src/core/eating.ts` (whatever the per-Food eating rule needs);
  - `src/ui/SpeciesCard.tsx`, `scripts/balance.mts` (trait list);
  - every test that names `foodAttitude` (about 20 files: `grep -rln foodAttitude src scripts tests`).
- Test: `src/core/food.test.ts` (target choice and eating), `src/core/attitudes.test.ts` (continuity)

**Interfaces:**

- **Traits:** `foodAttitude` goes, and `smallFoodAttitude` and `richFoodAttitude` take its place in `TRAIT_NAMES`, with `ATTITUDE_BOUNDS`.
  - Seeds: `DEFAULT_SEED`, the plain herbivore and the plain carnivore get both equal to their old `foodAttitude` (1, 1, 0).
  - Every other place the old Trait appears (Newcomer jitter, Species Card, harness trait list, tests) is migrated.
- **Tunable:**

```ts
/**
 * Where the Food bands meet, in the eater's own Mouthfuls of a Food's Food Richness (ADR 0011): below
 * smallBelowMouthfuls a Food is small Food, above richAboveMouthfuls rich Food, blending smoothly
 * between (smoothstep, as SIZE_BANDS do). In its own Mouthfuls, the same crumb is a meal to a small
 * Boid and a scrap to a big one.
 */
export const FOOD_BANDS = { smallBelowMouthfuls: 1, richAboveMouthfuls: 4 } as const;
```

- **The blend,** in `attitudes.ts`, uses the existing smoothstep helper:

```ts
/** A Boid's Attitude towards a Food of `foodRichness`, from its Food bands, for its whole Mouthful of `mouthful`. */
export function foodBandAttitudeOf(
  smallFoodAttitude: number,
  richFoodAttitude: number,
  foodRichness: number,
  mouthful: number,
): number;
```

- **Steering:** of the Food in Sight, a Boid heads for the one with the highest blended Attitude ÷ distance, among Food it chases (positive blend). If it chases none it sees, the nearest Food in Sight pulls it with its blended Attitude (negative flees, 0 ignores), as today's Food Attitude does. Write this as a Food-specific search beside `findNearestInSight` in `sight.ts`. It reads each candidate's `energyWhenGrown` and the eater's cached Mouthful (`MassLawCache`), and allocates nothing. Equal Attitudes must reproduce today's nearest-Food choice exactly: Attitude ÷ distance ranks Food by distance when every Food has the same Attitude.
- **Eating:** a Boid eats the nearest Food it touches towards which its blended Attitude is positive. The quick pre-filter "either Food band positive" can stand in for today's `chases(foodAttitude)` before the per-Food check. Carcass eating is unchanged.
- **Species Card:** the one Food row becomes two, "Small Food" and "Rich Food", formatted like the other Attitude rows.

- [ ] **Step 1: Glossary check.** "Food bands" is in `GLOSSARY.md` (Task 1). Name nothing that isn't.
- [ ] **Step 2: Write the failing tests,** through the seam, in `food.test.ts`. Use a roomy World, a lone Boid and placed Food: the file's `boidNearOneFood`-style helpers, or Food Patches of a chosen richness.
  - "heads for rich Food over nearer small Food when it flees small Food and chases rich Food": a crumb (0.5 Mouthfuls) 40 units ahead-left, a bush (10 Mouthfuls) 80 units ahead-right, `smallFoodAttitude: -2, richFoodAttitude: 2`. After 15 ticks it is nearer the bush than the crumb.
  - "doesn't eat small Food it touches when it doesn't chase small Food": placed on a crumb with `smallFoodAttitude: 0, richFoodAttitude: 2`, it gains no Energy from Food over 20 ticks.
  - "judges Food by its own Mouthfuls, so a crumb is rich Food to a tiny Boid": a size-1 Boid on Food of 0.5 plain Mouthfuls (8 of its own) with `smallFoodAttitude: 0, richFoodAttitude: 2` eats it.
- [ ] **Step 3: Write the continuity test** in `attitudes.test.ts` or `food.test.ts`: "a Boid whose Food bands are equal moves and eats exactly as one Food Attitude of that value did".
  - Run the same seeded World twice, with every Boid's two Food bands set equal (both 1, then both 2).
  - Compare Boid positions and Energy after 300 ticks against a recorded expectation. Record that expectation from the code at the start of this task, with `foodAttitude` 1 and 2, before changing any code, and say so in the test's comment.
  - Include one Boid of size 15, whose Mouthful dwarfs every Food. This pins Review Focus 5.
- [ ] **Step 4: Run.** Expected: the new behaviour tests fail. The continuity test passes against the recording on today's code.
- [ ] **Step 5: Implement.** Migrate every `foodAttitude` reader and test, and rename by meaning: a test with `foodAttitude: 0` becomes both bands 0. Scenario tests that break go to Task 9 as `it.skip`.
- [ ] **Step 6: Verify.** `npm run test:fast`, typecheck, lint and format are all green. Then `grep -rn foodAttitude src scripts tests` finds nothing.
- [ ] **Step 7: Commit**, with the message "Replace the Food Attitude with Food bands". Add and commit by path, every file touched.

---

### Task 8: Canyons grows medium Food

**Files:**

- Modify: `src/core/tunables.ts` (`CANYONS_LAYOUT`), `src/core/canyons.ts` if needed
- Test: `src/core/canyons.test.ts`

**Interfaces:**

- **Every Valley** grows Food at `DEFAULT_FOOD_RICHNESS_MOUTHFULS` (2): medium Food, so a medium Species can take everything.
  - `poorValleys`, `richFoodMouthfuls` and `poorFoodMouthfuls` are replaced by one `foodMouthfuls: DEFAULT_FOOD_RICHNESS_MOUTHFULS`, with a comment on the lean.
  - Drop the now-unused rich and poor draw, so the Random Seed's other draws stay in a stable order. Say in the report if the Canyons layout changes because of this.
- **The Food Budget is unchanged.**

- [ ] **Step 1: Write the failing test,** in `canyons.test.ts`: "grows medium Food in every Valley". For seeds 1–3, every Food Patch's richness equals `foodRichnessOfMouthfuls(2)`. Read it through `DEFAULT_FOOD_RICHNESS`, if the seam exports it in those units; check `food.ts`. Replace any test that asserts a rich-and-poor mix.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** `npm run test:fast` is green. Canyons' scenario test, if it breaks, goes to Task 9.
- [ ] **Step 5: Commit**, with the message "Canyons grows medium Food in every Valley". Add and commit by path.

---

### Task 9: Retune, and the size-balance baseline

**Files:**

- Modify: `src/core/tunables.ts`, every test skipped with `// Task 9:`, `docs/superpowers/baselines/2026-12-28-size-balance.md` (its second section), `docs/adr/0011-*.md` (Consequences)

**Interfaces:**

- Consumes: everything above.

- [ ] **Step 1: Baseline the built model.** Before tuning, run all five Landscapes at full length (`--seeds 1,2,3,4,5 --rates 0.5,1,2`), in the background, two at a time. Save the outputs.
- [ ] **Step 2: Retune** until the gate passes on every Landscape, the four stage-gate lines plus crowding. Aim at the reported size endings: at least 3 of 25 seeds split, at least 3 medium, and the Landscapes' median herbivore Mass spanning at least 2×.
  - **May move:** `POWER_MASS_EXPONENT` (0 to 0.75), `REPRODUCTION_MASS_EXPONENT` (0.75 to 1), `EATING_TIME_FIXED_SHARE`, `FOOD_BANDS`, the Landscapes' Food richnesses (keeping each lean), the Speciation threshold, and anything else needed.
  - **May not move:** `NICHE_RULES` or the Mass-1 anchors.
  - Keep a log of each change, its reason and its effect.
  - Confirm every candidate on all five Landscapes before committing it.
  - If after a serious effort the gate can't pass on some Landscape, report BLOCKED with the evidence. Don't weaken the gate.
- [ ] **Step 3: Restore every `// Task 9:` skip.** Each one is fixed by the retune, or its coarse expectation is changed where the model honestly changed what's reasonable, with the reason in the commit and the report.
- [ ] **Step 4: Write the baseline's second section.**
  - The retune log.
  - Per Landscape: the gate lines, size endings per seed, median herbivore Mass, mean Boids at 0.5×/1×/2×, carnivores alive, Runaway size and speed, Power criterion and Niche sets.
  - A before-and-after table against stage 2's baseline, with headline lines:
    - Runaway size;
    - Boids at 1× and 2×;
    - seeds that split (of 25);
    - seeds that end medium (of 25);
    - the Landscapes' median herbivore Mass, lowest and highest;
    - carnivores alive;
    - distinct Niche sets.
  - The machine and the commit.
  - Fill in ADR 0011's Consequences honestly, misses included.
- [ ] **Step 5: Verify.** `npm test` (the full suite), typecheck, lint and format are all green. Every scenario test is restored, with no `it.skip` left.
- [ ] **Step 6: Commit** the tunables and restored tests, then the docs, by path, with messages that say what moved and why.
