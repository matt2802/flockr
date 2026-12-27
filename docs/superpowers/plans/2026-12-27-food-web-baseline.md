# Stage 1: the measuring stick — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Measure where each Species' Energy comes from and what Niche it fills, start every World from plain Seeds, and record a baseline that stages 2–4 are judged against.

**Architecture:** The core gains per-Species Food Web tallies in `WorldSnapshot.tallies` (the seam grows by one field). The harness reads the tallies over a closing window, labels each surviving Species' Niche, judges the loosened stage gate and reports the success criteria. Landscapes start from two Plain Seeds; Templates and Acclimatisation are removed, and a Newcomer's Seed is drawn near the Plain Seed of its kind.

**Tech Stack:** TypeScript, Vitest, React (the new-Species form only), Node child processes (the harness).

**Spec:** `docs/superpowers/specs/2026-12-27-behaviour-model-design.md`, sections _Success_, _Constraints_ (the stage gate), _Starting Species and Newcomers_, _Measurement_ and _Stages_ (stage 1). Read it first.

## Global Constraints

- The core stays pure and deterministic (ADR 0002): no `Math.random`, `Date` or frame time in `src/core`.
- The hot path allocates nothing and uses indexed `for` loops; Food Web tallying happens in it.
- Glossary first: every term below is in `GLOSSARY.md` before it names anything in code. `npm test` runs `tests/glossary-avoid-words.test.ts`, which reads the Avoid lists from the Glossary.
- Every balance number lives in `src/core/tunables.ts` (core) or in one exported constant per harness module (`BALANCE_BAR`, `SUCCESS_CRITERIA`, `NICHE_RULES`).
- Test through the seam (`src/core/index.ts`); test names in Glossary terms; slow seeded scenario tests stay coarse and live in `*.scenario.test.ts`.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Commit by path.
- TDD loop: `npm run test:fast`. Before the PR: `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`.
- The stage gate (spec, _Constraints_), on every Landscape at the default Environment: no seed falls to 0 Boids; more Boids the faster Food regrows across 0.5×, 1×, 2×; at least 2 Species (not Families) alive in 4 of 5 seeds. Everything else is reported, not required.

## Review Focus

1. **A Species founded mid-run** (by Speciation, or created by the user) must get a Food Web tally row from its first tick, and its kills must count against the right Species: test in Task 1.
2. **A kill where Boids of two Species both Bit the victim** counts one kill for each Species, and a pack kill only for the Species that had 2+ biters: test in Task 1.
3. **A Species with no Boids, or one that ate nothing in the window**, gets no Niche (null) rather than a division by zero or a bogus "omnivore": test in Task 2.
4. **A run shorter than the Niche window** (`--ticks 3000`) reads the window from tick 0 rather than crashing: test in Task 2 (`recentFoodWebOf` with a start snapshot at tick 0).
5. **A `createSpecies` action with no `kind`** still makes a Species with the default Seed, as today, so old tests and the Player's flows keep working: test in Task 5.

---

### Task 1: Food Web tallies in the core

**Files:**

- Modify: `GLOSSARY.md` (entries **Tallies**, **Food Web**)
- Modify: `src/core/tallies.ts`, `src/core/eating.ts`, `src/core/death.ts`, `src/core/world.ts` (threading the tally and growing it when a Species is added)
- Modify: `src/core/index.ts` (export the new types)
- Test: `src/core/foodWeb.test.ts` (create)

**Interfaces:**

- Produces (on the seam, in `src/core/tallies.ts`, exported from `src/core/index.ts`):

```ts
/** What one Species has eaten since the World began, by where it came from. */
export interface SpeciesFoodWebTally {
  readonly speciesId: number;
  /** Energy its Boids kept, into their Guts, from Food (Fertile Ground's included). */
  readonly foodKept: number;
  /** What it ate of each other Species, one entry per Species it has eaten or killed any of, by id. */
  readonly meat: readonly MeatTally[];
}

export interface MeatTally {
  /** The Species eaten or killed. */
  readonly speciesId: number;
  /** Energy kept from Mouthfuls of its kills of this Species. */
  readonly killKept: number;
  /** Energy kept from Carcasses of this Species, whoever made them. */
  readonly carcassKept: number;
  /** Boids of this Species that at least one of its Boids Bit on the killing Tick. */
  readonly kills: number;
  /** Of those kills, the ones where two or more of its Boids Bit on the killing Tick. */
  readonly packKills: number;
}

// Tallies gains:
readonly foodWeb: readonly SpeciesFoodWebTally[]; // one per Species the World has had, in id order
```

- [ ] **Step 1: Update the Glossary.** **Tallies**: add "and, for each Species, the Energy it kept from Food and from each other Species' kills and Carcasses, and the kills it took part in, alone or with others of its Species: the counts the **Food Web** is read from." **Food Web**: add "It is read from the **Tallies** over a recent stretch of **Ticks**." Commit with the tests below.

- [ ] **Step 2: Write the failing tests** in `src/core/foodWeb.test.ts`, building Worlds through `createWorld` as `src/core/kills.test.ts` does (copy its `placed` and `HUNTER`/`EATS_KILLS`/`DOOMED` style; `mutationRate: 0`):
  - `"a Species' Food Web tallies count the Energy its Boids keep from Food"`: one herbivore on a Food Patch, 200 ticks; `foodWeb[0].foodKept > 0` and equals `tallies.foodKept`.
  - `"a kill is tallied against the killer's Species and the Species killed"`: one hunter that eats kills, behind one doomed prey (kills.test.ts's first-tick kill set-up); after 1 tick, `foodWeb[KILLERS].meat` has one entry with `speciesId: PREY`, `kills: 1`, `packKills: 0`, `killKept > 0`; `foodWeb[PREY].meat` is empty.
  - `"two Boids of one Species Biting on the killing Tick tally a pack kill"`: two hunters touching one doomed prey; `kills: 1`, `packKills: 1`.
  - `"Boids of two Species Biting one victim each tally the kill"`: a third Species of hunter; both killer Species get `kills: 1` against PREY, neither a pack kill.
  - `"a killer that moves on still tallies its kill, and keeps nothing"`: a hunter with `MOVES_ON`; `kills: 1`, `killKept: 0`.
  - `"Carcass Mouthfuls are tallied against the Species whose Carcass it was"`: a prey Boid placed with `energy: 0` (it starves into a Carcass) beside a scavenger (`diet: 1, carcassAttitude: 1, speed: 0.2`); after 100 ticks the scavenger's entry for PREY has `carcassKept > 0`, `kills: 0`.
  - `"a Species created mid-run has a Food Web row from its first tick"`: submit `createSpecies` at tick 5; after tick 6, `foodWeb` has one row per Species, the new one all zeros with `meat: []`.
  - `"the Food Web tallies add up to the World's Mouthful tallies"`: `DEFAULT_WORLD`, Random Seed 1, 1,200 ticks; Σ `foodKept` = `tallies.foodKept`, Σ `killKept` = `tallies.killKept`, Σ `carcassKept` = `tallies.carcassKept` (`toBeCloseTo`, 6 digits).

- [ ] **Step 3: Run them and see them fail.** `npx vitest run src/core/foodWeb.test.ts`. Expected: FAIL, `foodWeb` is undefined.

- [ ] **Step 4: Implement.** Keep running per-Species counts in `RunningTallies` (food kept per eater Species; for each eater Species × Species eaten, kill kept, Carcass kept, kills, pack kills). Grow them when the Species registry adds a Species, outside the hot path; index them by Species id in the hot path. Attribute Food Mouthfuls by the eater's Species, Carcass Mouthfuls by the Carcass's `species`, kill Mouthfuls by the victim's Species (`eatKill`). Count kills in `death.ts` when a Boid dies of this tick's Bites, from the Bite ledger: one kill per Species with a biter of the victim, a pack kill when it had two or more. Count with a scratch buffer reused across ticks, so nothing allocates. `tallySnapshotOf` builds `foodWeb`, listing in `meat` only the Species with some non-zero count, sorted by id.

- [ ] **Step 5: Run the tests and see them pass.** `npx vitest run src/core/foodWeb.test.ts src/core/tallies.test.ts`, then `npm run test:fast`. Expected: PASS.

- [ ] **Step 6: Commit.** `git add -- GLOSSARY.md src/core/tallies.ts src/core/eating.ts src/core/death.ts src/core/world.ts src/core/index.ts src/core/foodWeb.test.ts && git commit -m "Tally each Species' Food Web: Food, kills and Carcasses by Species" -- <same paths>`

---

### Task 2: Niche reading in the harness

**Files:**

- Modify: `GLOSSARY.md` (new entry **Niche**)
- Create: `scripts/niches.ts`
- Test: `tests/balance-niches.test.ts`

**Interfaces:**

- Consumes: `Tallies`, `SpeciesFoodWebTally` (Task 1).
- Produces (`scripts/niches.ts`):

```ts
/** Every number the Niche rules use. Fixed in stage 1: later stages may only add roles (spec, Measurement). */
export const NICHE_RULES = {
  /** The closing stretch of a run the Food Web is read over: two minutes at normal speed. */
  windowTicks: 7_200,
  /** The share of what a Species kept that makes it a specialist in Food, or in meat. */
  specialistShare: 0.75,
  /** The share of a hunter's kills made with others of its Species that makes it a pack hunter. */
  packShare: 0.5,
  /** Average Mass below which a Species is small, and above which it is large (a Mass-1 Boid is the default Seed's size). */
  smallMass: 0.5,
  largeMass: 2,
  /** Average cohesion weight at or above which a Species is herding: twice the default Seed's. */
  herdingCohesion: 2,
} as const;

/** What one Species ate over the window, summed over the Species it ate. */
export interface RecentFoodWeb {
  readonly foodKept: number;
  readonly killKept: number;
  readonly carcassKept: number;
  readonly kills: number;
  readonly packKills: number;
}

export type NicheRole = "grazer" | "hunter" | "pack hunter" | "scavenger" | "omnivore";

export interface Niche {
  readonly role: NicheRole;
  readonly size: "small" | "large" | null;
  readonly herding: boolean;
  /** "[small|large] [herding] role", e.g. "large herding grazer": two Species share a Niche when their labels match. */
  readonly label: string;
}

/** Each Species' Food Web over the window: the end Tallies less the Tallies at its start, by Species id. Species absent at the start count from 0. */
export function recentFoodWebOf(start: Tallies, end: Tallies): Map<number, RecentFoodWeb>;

/** The Niche of a Species from its recent Food Web and its ending averages; null when it kept nothing over the window. */
export function nicheOf(
  recent: RecentFoodWeb,
  averages: { readonly mass: number; readonly cohesionWeight: number },
): Niche | null;
```

The rules, in order: kept = foodKept + killKept + carcassKept; 0 → null. foodKept / kept ≥ specialistShare → grazer. (killKept + carcassKept) / kept ≥ specialistShare → hunter if killKept ≥ carcassKept, else scavenger; a hunter with kills > 0 and packKills / kills ≥ packShare is a pack hunter. Otherwise omnivore. Size: mass < smallMass → small, mass > largeMass → large. Herding: cohesionWeight ≥ herdingCohesion.

- [ ] **Step 1: Add **Niche** to the Glossary:** "A descriptive label, like **Predator**, for the way of life a **Species** has settled into: what it eats, as its **Food Web** shows (Food, kills, alone or as a pack, or **Carcasses**), its size, and whether it herds. Read by the balance harness from how a Species lives, never stored in the **World**. Two Species fill the same Niche when their labels match." _Avoid_: Role (that is part of a label), archetype.

- [ ] **Step 2: Write the failing tests** in `tests/balance-niches.test.ts`:
  - `"a Species that kept nothing over the window has no Niche"`: all zeros → `null`.
  - `"a Species living on Food is a grazer"`: food 80, kill 20 → role `grazer`.
  - `"a Species living on its kills is a hunter, and a pack hunter when most kills are shared"`: kill 90, carcass 10, kills 10, packKills 4 → `hunter`; packKills 5 → `pack hunter`.
  - `"a Species living on Carcasses more than kills is a scavenger"`: kill 30, carcass 60, food 10 → `scavenger`.
  - `"a Species with no specialism is an omnivore"`: food 50, kill 50 → `omnivore`.
  - `"size and herding prefix the label"`: grazer at mass 2.5, cohesion 2 → label `"large herding grazer"`; mass 0.4, cohesion 1 → `"small grazer"`; mass 1 → `"grazer"`.
  - `"the recent Food Web is the end Tallies less the start's, and a Species founded in the window counts from 0"`: build two `Tallies`-shaped objects by hand (start has Species 0; end has Species 0 and 1) and check the differences, summed over `meat`.

- [ ] **Step 3: Run them and see them fail.** `npx vitest run tests/balance-niches.test.ts`. Expected: FAIL, module not found.

- [ ] **Step 4: Implement `scripts/niches.ts`** to the interfaces and rules above.

- [ ] **Step 5: Run the tests and see them pass.** Same command. Expected: PASS.

- [ ] **Step 6: Commit** `GLOSSARY.md scripts/niches.ts tests/balance-niches.test.ts`: "Read each Species' Niche from its recent Food Web in the harness".

---

### Task 3: The stage gate and the success criteria in the Balance Bar and harness

**Files:**

- Modify: `GLOSSARY.md` (entry **Balance Bar**)
- Modify: `scripts/balanceBar.ts`, `scripts/balance.mts`, `tests/balance-bar.test.ts`
- Create: `docs/superpowers/baselines/2026-12-27-stage-1.md`

**Interfaces:**

- Consumes: `recentFoodWebOf`, `nicheOf`, `NICHE_RULES`, `RecentFoodWeb`, `Niche` (Task 2); `Runaway` (`scripts/runaways.ts`).
- Produces (`scripts/balanceBar.ts`):

```ts
export const BALANCE_BAR = {
  randomSeeds: [1, 2, 3, 4, 5],
  ticks: 36_000,
  /** How many Species must be alive at the end of a seed for it to count: Species, not Families (stage gate, spec Constraints). */
  speciesNeeded: 2,
  seedsWithSpecies: 4,
  dial: [0.5, 1, 2],
} as const;

/** What the success criteria ask: reported in stages 1–3, the gate from stage 4 (spec, Success). */
export const SUCCESS_CRITERIA = {
  /** Carnivores (by their own Diet) alive at the end, in this many seeds. */
  seedsWithCarnivores: 4,
  /** Living Species in different Niches, in this many seeds. */
  nichesNeeded: 3,
  seedsWithNiches: 4,
  /** No one set of Niches may end more than this many seeds. */
  mostSeedsSharingNiches: 3,
} as const;

// EndingAverages gains: readonly cohesionWeight: number;
// SpeciesEnding gains:  readonly recentFoodWeb: RecentFoodWeb | null;   // null when it has no Boids

export interface BarJudgement {
  readonly species: Condition; // replaces `families`
  readonly collapse: Condition;
  readonly dial: Condition;
  readonly overall: Verdict;
}

export interface SuccessReport {
  readonly carnivores: Condition;
  readonly niches: Condition;
  readonly differentEndings: Condition;
  /** Always "not checked" in stage 1: Power arrives in stage 2. */
  readonly power: Condition;
  /** Pass when no run at the default rate flags size or speed as a Runaway Trait. */
  readonly runaways: Condition;
}

export function judgeSuccessCriteria(
  runs: readonly BarRun[],
  defaultRate: number,
  runaways: readonly Runaway[],
): SuccessReport;

/** The Niches of a run's living Species, in Species order, with each Species' name; Species with no Niche left out. */
export function nichesAtEnd(
  species: readonly SpeciesEnding[],
): { readonly name: string; readonly niche: Niche }[];
```

`judgeBalanceBar` keeps its signature and judges `species` (living Species count ≥ `speciesNeeded` in `seedsWithSpecies` of the seeds, scaled by share as `judgeFamilies` does today) in place of Families. `familiesAlive` and `familyEndings` stay for reporting.

- [ ] **Step 1: Update **Balance Bar** in the Glossary:** "at least 2 **Species** alive in 4 of the seeds" in place of Families; add: "Beside it the harness reports how far the **World** is from the behaviour model's success criteria (carnivores alive, Species in different **Niches**, different endings across seeds, no **Runaway** size or speed), which it judges but doesn't require until they become part of the bar."

- [ ] **Step 2: Write the failing tests** in `tests/balance-bar.test.ts`. Update the Families tests to Species (a seed with one Family that has speciated into 2 living Species now counts). Add:
  - `"carnivores alive in 4 of 5 seeds pass the carnivore criterion"`: runs whose living Species have average Diet > 0.5 in 4 seeds pass; 3 fail.
  - `"Species in 3 different Niches in 4 of 5 seeds pass the Niche criterion"`: hand-built `recentFoodWeb`s giving grazer, hunter, scavenger.
  - `"the same set of Niches ending 4 of 5 seeds fails the different-endings criterion"`, and 3 of 5 passes.
  - `"Power is not checked in stage 1"`: verdict `"not checked"`.
  - `"a size or speed Runaway Trait at the default rate fails the Runaway criterion"`; a `bite` Runaway alone passes.
  - `"the success criteria never decide the bar's verdict"`: runs failing every criterion still get `overall: "pass"` from `judgeBalanceBar` when the gate passes.

- [ ] **Step 3: Run them and see them fail.** `npx vitest run tests/balance-bar.test.ts`. Expected: FAIL.

- [ ] **Step 4: Implement** the interfaces above in `scripts/balanceBar.ts`.

- [ ] **Step 5: Wire up the harness** (`scripts/balance.mts`): each run takes the World's Tallies at tick `max(0, ticks − NICHE_RULES.windowTicks)` and at the end, fills `recentFoodWeb` and `cohesionWeight` in each `SpeciesEnding`, and the parent prints, per seed at the default rate, each living Species' name and Niche label, then the stage gate (as today) and the success report, one line per Condition, under a heading saying they are reported, not required. Run `npm run balance -- --seeds 1 --rates 1 --ticks 7200` and check the output shows a Niche for each living Species and both reports.

- [ ] **Step 6: Record the "before plain starts" baseline.** Run `npm run balance -- --landscape <name>` for each of classic, archipelago, canyons, oasis, riverlands (today's Template line-ups). Create `docs/superpowers/baselines/2026-12-27-stage-1.md` with a section **Before plain starts** holding, per Landscape: the stage gate verdicts, the success report, and each seed's Niche line-up, copied from the output. Note at its top that the gate shown is the stage gate, and which commit it was run on.

- [ ] **Step 7: Run `npm run test:fast`, then commit** `GLOSSARY.md scripts/balanceBar.ts scripts/balance.mts tests/balance-bar.test.ts docs/superpowers/baselines/2026-12-27-stage-1.md`: "Judge the stage gate by Species, and report Niches and the success criteria".

---

### Task 4: Plain Seeds and plain Line-ups

**Files:**

- Modify: `GLOSSARY.md` (new **Plain Seed**; rewrite **Line-up**, **Landscape**, **Herbivore / Carnivore**)
- Create: `docs/adr/0009-worlds-and-newcomers-start-from-plain-seeds.md`
- Modify: `docs/adr/0007-worlds-laid-out-by-landscapes-under-a-food-budget.md` (amendment line), `docs/adr/0008-newcomers-acclimatised-not-protected.md` (a first line: "Superseded by ADR 0009.")
- Modify: `src/core/tunables.ts`, `src/core/lineUps.ts`, `src/core/classic.ts`, `src/core/archipelago.ts`, `src/core/canyons.ts`, `src/core/oasis.ts`, `src/core/riverlands.ts`
- Test: `src/core/landscapes.test.ts`, `src/core/defaultWorld.test.ts`, `src/core/*.scenario.test.ts`, `tests/seamHelpers.ts`

**Interfaces:**

- Produces (`src/core/tunables.ts`):

```ts
/** The plain herbivore every Landscape starts with: the default Seed, which leans towards no Niche. */
export const PLAIN_HERBIVORE_SEED: Genome = DEFAULT_SEED;
/**
 * The plain carnivore: the plain herbivore's body, with just enough to live on meat: it keeps all of
 * a meat Mouthful, ignores Food, eats Carcasses and kills, and chases what runs from it or is
 * smaller. Provisional: stage 2 reshapes every Attitude.
 */
export const PLAIN_CARNIVORE_SEED: Genome = {
  ...DEFAULT_SEED,
  diet: 1,
  foodAttitude: 0,
  carcassAttitude: 1,
  approachAttitude: -1,
  sizeAttitude: -1,
  bite: 2,
};
```

- Produces (`src/core/lineUps.ts`, replacing `LineUpRecipe`, `TemplateOdds` and `lineUpFrom`):

```ts
/** A plain Line-up: one Species from each Plain Seed, herbivore first, named and coloured from the palette by `random`, never repeating. */
export function plainLineUp(random: Random): SpeciesDefinition[];
```

Classic keeps its fixed Line-up, Coral with `PLAIN_HERBIVORE_SEED` and Blue with `PLAIN_CARNIVORE_SEED`. Every other Landscape's `lineUp` is `plainLineUp`. The `lineUp` fields leave `CANYONS_LAYOUT`, `ARCHIPELAGO_LAYOUT`, `OASIS_LAYOUT` and `RIVERLANDS_LAYOUT`. `GRAZER_CENTRE` and `HUNTER_CENTRE` stay until Task 5 removes the Templates that use them.

- [ ] **Step 1: Write the docs.** Glossary **Plain Seed**: "One of the two **Seeds** every **Landscape** starts its **World** from: the plain herbivore, which is the default Seed, and the plain carnivore, the same body living on meat. Neither leans towards a **Niche**, so every Niche a World ends with has come from evolution and **Speciation**. A **Newcomer's** Seed is drawn near the Plain Seed of its kind." Rewrite **Line-up** (one Species from each Plain Seed; Classic's names are fixed as Coral and Blue, the others drawn from a fixed palette), **Landscape** (drop "Template" from its Avoid list) and **Herbivore / Carnivore** (drop the Template and Acclimatisation uses). ADR 0009, in the shape of the others: title "Worlds and Newcomers start from Plain Seeds"; the reasoning from the spec's _Starting Species and Newcomers_ (Templates start Species already leaning towards a Niche, which defeats the success test; under a Power budget a Newcomer needs no acclimatising); **Considered Options**: keep Templates for Line-ups; keep Acclimatisation; start from one Species only; **Consequences**: Landscapes differ in terrain only; carnivores may die out more often until stage 3 (stage gate, spec); Newcomers get no help beyond a Seed near a Plain Seed. ADR 0007: an amendment line saying Line-ups are now plain (ADR 0009).

- [ ] **Step 2: Change the tests first.**
  - `landscapes.test.ts`: `"%s starts with herbivore and carnivore Species, each named and coloured apart"` now also expects exactly 2 Species: the first with Diet 0 and `foodAttitude` 1, the second with Diet 1 and `foodAttitude` 0, both with the same `size`, `speed`, `sightRange` and `toughness` (the same body). The Plain Seeds are not exported from the seam, so the interface doesn't grow. Keep `"%s draws its line-up from its Random Seed, another from another"`. `Classic` `"starts with 300 Coral herbivores and 40 Blue carnivores"` is unchanged.
  - `defaultWorld.test.ts`: `"keeps both herbivores and carnivores alive…"` becomes `"keeps at least 2 Species alive without collapsing, at its Mutation rate of 0.05"` (≥ 2 living Species and no fall to 0 at 20,000 ticks, seeds 1–3), with a comment that carnivore survival returns as a requirement in stage 4. Keep `"its carnivore Seed, among herbivores, gains Energy from what it kills within a bounded time"` as it is: the plain carnivore must be able to hunt.
  - `canyons.scenario.test.ts`: as `defaultWorld`. `archipelago`, `oasis`, `riverlands` scenario tests: "at least 2 Species Families" → "at least 2 Species", using a new `livingSpecies(snapshot)` helper in `tests/seamHelpers.ts`.

- [ ] **Step 3: Run them and see them fail.** `npx vitest run src/core/landscapes.test.ts`. Expected: FAIL on the plain Seeds.

- [ ] **Step 4: Implement** the interfaces above.

- [ ] **Step 5: Run the tests.** `npm run test:fast`, then the scenario tests: `npx vitest run src/core/*.scenario.test.ts src/core/defaultWorld.test.ts`. Expected: PASS. If a scenario test fails on the gate's terms, don't loosen it further: note the failing Landscape and seed for Task 6's retune, and mark the test `it.fails` only with the user's say-so.

- [ ] **Step 6: Commit** the paths above: "Start every Landscape from the two Plain Seeds (ADR 0009)".

---

### Task 5: Newcomers drawn near a Plain Seed; Templates and Acclimatisation removed

**Files:**

- Modify: `GLOSSARY.md` (rewrite **Newcomer**; remove **Template** and **Acclimatisation**; update **Spawn** or **Species** if they mention either)
- Delete: `src/core/templates.ts`, `src/core/templates.test.ts`, `src/core/acclimatise.ts`, `src/core/acclimatise.test.ts`, `src/ui/templateChoices.ts`, `src/ui/templateChoices.test.ts`
- Create: `src/core/newcomers.ts`, `src/core/newcomers.test.ts`, `src/ui/newcomerKinds.ts`, `src/ui/newcomerKinds.test.ts`
- Modify: `src/core/world.ts` (the `createSpecies` action), `src/core/tunables.ts` (remove `TEMPLATES`, `TEMPLATE_JITTER`, `ACCLIMATISED_JITTER`, `GRAZER_CENTRE`, `HUNTER_CENTRE`; add `NEWCOMER_JITTER`), `src/core/index.ts`, `src/ui/SpeciesPanel.tsx`

**Interfaces:**

- Produces (`src/core/newcomers.ts`, `NewcomerKind` exported from `src/core/index.ts`):

```ts
export type NewcomerKind = "herbivore" | "carnivore";
/** A Newcomer's Seed: the Plain Seed of its kind with every Trait jittered by NEWCOMER_JITTER, but the Thicket Attitude, which every Seed starts at ignore. */
export function newcomerSeed(kind: NewcomerKind, random: Random): Genome;
```

- `NEWCOMER_JITTER` (tunables): `STARTING_JITTER_IN_MUTATIONS * DEFAULT_ENVIRONMENT.mutationRate`, Template jitter's value, described by that relation.
- The `createSpecies` action: `template?: TemplateChoice` becomes `kind?: NewcomerKind`. With a kind, the Seed is `newcomerSeed(kind, random)`, drawn as the action applies; without one, the default Seed, as today.
- Produces (`src/ui/newcomerKinds.ts`): `NEWCOMER_KINDS: readonly { kind: NewcomerKind; label: string }[]` = `[{ kind: "herbivore", label: "Random herbivore" }, { kind: "carnivore", label: "Random carnivore" }]`; `DEFAULT_NEWCOMER_KIND: NewcomerKind = "herbivore"`. `SpeciesPanel`'s `newTemplate` becomes `newKind`, and its select lists `NEWCOMER_KINDS`.

- [ ] **Step 1: Update the Glossary.** **Newcomer**: "A **Species** the user creates in a running **World**, and that Species' **Boids**. Its **Seed** is drawn near the **Plain Seed** of the kind the user picks, herbivore or carnivore, so it starts as an equal, with no help beyond that (ADR 0009)." Remove **Template** and **Acclimatisation**, and every reference to them.

- [ ] **Step 2: Write the failing tests.**
  - `src/core/newcomers.test.ts` (through the seam, via `createSpecies` with `kind`): `"a Newcomer's Seed is drawn near the Plain Seed of its kind"` (every Trait within `NEWCOMER_JITTER` × its range of the Plain Seed; carnivore Diet stays > 0.5, herbivore ≤ 0.5); `"two Newcomers of one kind start from different Seeds"`; `"a Newcomer's Seed replays from the Random Seed"`; `"every Newcomer starts its Thicket Attitude at ignore"`; `"a Newcomer's Seed doesn't depend on the Boids living in the World"` (the same action in a crowded and an empty World with the same Random Seed and draw history gives the same Seed); `"a Species created without a kind starts from the default Seed"` (Review Focus 5).
  - `src/ui/newcomerKinds.test.ts`: offers exactly the two kinds, herbivore first and default.

- [ ] **Step 3: Run them and see them fail.** `npx vitest run src/core/newcomers.test.ts src/ui/newcomerKinds.test.ts`. Expected: FAIL.

- [ ] **Step 4: Implement**, deleting the Template and Acclimatisation modules and their tests, and fixing every import (`npm run typecheck` lists them).

- [ ] **Step 5: Run** `npm run typecheck`, `npm run lint`, `npm run test:fast`. Expected: all pass, including `glossary-avoid-words` and `lint-boundaries`.

- [ ] **Step 6: Check the form in the browser.** `npm run dev`; create a Random carnivore Species and Spawn it; it appears in the Species list with a carnivore look.

- [ ] **Step 7: Commit** every path above (use `git rm` for the deletions): "Draw Newcomers near a Plain Seed; remove Templates and Acclimatisation (ADR 0009)".

---

### Task 6: The plain-start baseline, and a retune only if the gate fails

**Files:**

- Modify: `docs/superpowers/baselines/2026-12-27-stage-1.md`
- Modify, only if retuning: `src/core/tunables.ts`

- [ ] **Step 1: Run the harness on every Landscape.** `npm run balance -- --landscape <name>` for classic, archipelago, canyons, oasis, riverlands.

- [ ] **Step 2: If every Landscape passes the stage gate,** go to Step 4.

- [ ] **Step 3: Otherwise retune, with these levers only and in this order,** rerunning the failing Landscapes after each: (a) `PLAIN_CARNIVORE_SEED`'s `bite`, `approachAttitude` and `sizeAttitude`, staying a carnivore that leans towards no Niche (same body as the herbivore); (b) `STARTING_HERBIVORES_PER_CARNIVORE`; (c) `DEFAULT_ENVIRONMENT.speciationThreshold`, if the gate fails because one Species is all that's left. Describe each changed tunable by its relation to others (coding standards). If the gate still fails, stop and report to the user with the numbers; don't change other tunables. Rerun all five Landscapes after the last change.

- [ ] **Step 4: Record the baseline.** Add a section **After plain starts** to the baseline file, as in Task 3, plus a short comparison with **Before plain starts**: carnivore survival, Niches per seed, distinct endings, Runaway Traits, and any retune made, with the numbers changed.

- [ ] **Step 5: Run the full suite.** `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`. Expected: all pass.

- [ ] **Step 6: Commit** the baseline file (and `src/core/tunables.ts` if retuned): "Record stage 1's baseline from plain starts".

- [ ] **Step 7: Open the PR** for `feat/food-web-baseline` with `gh pr create`: the body summarises the stage, links the spec and the baseline file, lists the stage gate verdicts per Landscape and the success report against the "before" run, and ends with the attribution line.
