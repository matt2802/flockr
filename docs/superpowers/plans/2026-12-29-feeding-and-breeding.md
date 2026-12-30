# Feeding and Breeding — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Gestation, Swallowing and Feeding style (drink to kill), trim the feeding rules to one Gut-room rule with kills eaten as Carcasses, make the success criteria (option C) the Balance Bar, then retune once.

**Architecture:**

- **Gestation** is a law through Mass in `mass.ts` (`gestationTicksOf`). `reproduceBoids` counts a per-Boid `gestationTicksLeft` down and reproduces only at 0; parent and Child both start a new gestation time.
- **The trim.** One rule for what fits, `hasRoomFor` in `gut.ts`, serves Mouthfuls, Swallows and drinks; Sated is the same test for a whole Mouthful. `eatKill` and `settleKill` go: every Death leaves its whole worth as a Carcass, eaten from the next Tick by the Carcass rule.
- **Swallowing.** A new contact search (`contacts.ts`) finds touching pairs once a Tick. `swallowing.ts` settles Swallows from those pairs, heaviest swallower first, before `biteBoids` reads the same pairs. Swallowed Boids are removed after Deaths by wounds.
- **Drinking.** The free Trait `feedingStyle` splits each Bite, after Toughness, into a kill part (Health) and a drink part (the victim's Energy into the biter's Gut), on a curve like Diet's. Drinks are settled with the Bites. A per-Boid record of who drank most lets starvation name a drunk-dry Boid's killer.
- **Harness.** The deepest fall in a World's Boid count, swallower and drinker labels with floors, and the Balance Bar as option C: Power and Runaway Traits become reported.

**Tech Stack:** TypeScript, Vitest, React (Species Card only), Node child processes (the harness).

**Spec:** `docs/superpowers/specs/2026-12-29-feeding-and-breeding-design.md` (binding). Its "(Claude's call)" items and its "Settled after the builder check" section are decided. It builds on `docs/superpowers/specs/2026-12-27-behaviour-model-design.md`. Read the spec first. Then read:

- `docs/coding-standards.md`;
- `GLOSSARY.md`;
- ADRs 0003, 0005, 0006, 0010 and 0011;
- `docs/superpowers/baselines/2026-12-29-movement-and-drives.md`.

**New modules:**

- `src/core/contacts.ts`: the one contact search, shared by Swallowing and Biting.
- `src/core/swallowing.ts`: Swallowing.

Everything else changes in place.

## Global Constraints

- **A pure, deterministic core** (ADR 0002): no `Math.random`, `Date` or frame time in `src/core`. No new mechanic draws from the World's random generator.
- **The hot path allocates nothing,** and uses indexed `for` loops. New ledgers grow by doubling, like the Bite ledger. Sorting the Swallow candidates is an in-place insertion sort: they are few.
- **Order independence.** Values another Boid reads are read as they stood at the start of the settling, through scratch buffers committed after the loop:
  - Bites and drinks come from the contact pairs and are settled together;
  - every drink on a victim is granted from its Energy before any is taken;
  - Swallows go by Mass, never by the order Boids or pairs are visited in.
- **Glossary first.** A term is in `GLOSSARY.md` before it names anything in code. `tests/glossary-avoid-words.test.ts` fails on any _Avoid_ word in `src`, `scripts` or `tests`, case-insensitively. **Add no allowance to that test: reword.** The words most likely to slip in here:
  - breeding, spawning, offspring (use Reproduction, Child). The stage's name "Feeding and breeding" must never appear in a comment or test name;
  - cooldown, pregnancy (use Gestation);
  - engulfing, gulping (use Swallowing);
  - draining, leeching, parasitism, drain (use Drinking, drink);
  - attack type, attack, damage, hit (use Feeding style, Bite, wound);
  - satiated, satiety, fullness, stomach, belly, reserve, max energy (use Sated, Gut, Energy Capacity);
  - corpse, body (use Carcass; "touch" for contact);
  - step, level, weight, life, drift.
- **Every balance number lives in `src/core/tunables.ts`** (core), or in `NICHE_RULES`, `BALANCE_BAR` or `SUCCESS_CRITERIA` (harness). Each is a design ratio, with a comment saying what it is relative to.
- **Tests read tunables by name, never as literals,** because the retune moves them. Export from `src/core/index.ts` whatever a test needs.
- **Mass-1 anchors don't move.** A plain Mass-1 Boid's Upkeep, Digestion, Reproduction Energy, Mouthful and Eating Time are unchanged. Every Mouthful of Food or of a Carcass keeps the whole fixed part of Eating Time (ADR 0011). Swallows and drinks set no Eating Time.
- **Neutral values are today's Boid,** where the spec allows. A Boid of Feeding style 1 Bites exactly as today: kill share 1, drink share 0. Before its second Reproduction, Gestation changes nothing.
- **The continuity test** (`src/core/continuity.test.ts`, Task 3 Step 1) is recorded from the code at the base commit, before any core change. **What it pins:** Feeding style 1, the one Gut-room rule for specialists, Swallowing never firing between plain-size Boids, and Gestation adding nothing before a second Reproduction. Bites land, but no kill falls in its window. **What it can't pin:** a kill (the trim changes how one is eaten), Gestation itself, and a generalist's Sated reading. Tasks 3–10 keep it green.
- **Test through the seam** (`src/core/index.ts`); lint stops tests importing core internals. Test names use Glossary terms. Slow seeded tests stay coarse and live in `*.scenario.test.ts` or `defaultWorld.test.ts`.
- **Seeded scenario tests hold on arm64 and x64.** The core isn't bit-identical across them (#105).
  - Judge by "N of 5 Random Seeds", the way the Balance Bar does, never by one seed's outcome.
  - Keep each test under CI's 120 s timeout. CI runs 1.5–2× slower than a local machine: one World per test (`oncePerRandomSeed`).
- **Tests that pin an older mechanic.** A non-scenario test whose wound expectation the Plain Seeds' Feeding style of 0.95 would change gets `feedingStyle: 1` in its Boids' Genomes. Keep its expectation. A test that pins a rule this stage drops is rewritten by its task to the new rule. Name every such test in the task's report.
- **Scenario tests broken by a model change go to the retune** (Task 10), not to the task that broke them. Mark each `it.skip` with a `// Task 10:` comment saying why, and list it in the task's report.
- **Commits.** Commit by path: `git add -- <paths> && git commit -m "<message>" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- <paths>`.
- **Checks.** The TDD loop is `npm run test:fast`. At the end of every task, `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm run test:fast` must all be green. Before the PR, run `npm test`.
- **Harness runs.** Run them in the background, two Landscapes at a time, saving outputs under the scratchpad path the controller gives. Each doc records the machine (`uname -m`) and the commit.
- **Names in code,** fixed here so tasks agree:
  - Trait: `feedingStyle`.
  - Tunables: `GESTATION_PER_CAPACITY_FILL`, `GESTATION_MASS_EXPONENT`, `SWALLOW_MASS_RATIO`, `DRINK_PER_DIGESTION`, `FEEDING_STYLE_CURVE_EXPONENT`.
  - Per-Boid buffers copied by `keepBoids`: `gestationTicksLeft`, `swallowed`, `drunkBy`, `drunkByDrinkers`. Scratch, grown but not copied: `drinkAskedBy`, `drinkAskedOf`.
  - Death cause: `"swallowed"`.
  - Tallies: `gestationWaits`, `swallows`, `swallowTaken`, `swallowKept`, `drinks`, `drinkTaken`, `drinkKept`, `drunkDry`. The Food Web gains `swallowKept` and `drinkKept` per Species eaten.

## Review Focus

1. **A swallower whose Gut has no room for the whole worth.** It swallows nothing, and the two meet as before: they fight if either's Attitude is to chase. Test in Task 7.
2. **Drinking from a Boid with less Energy than a drink.** The drinker takes only what is there, the victim's Energy never goes below 0, and it starves that Tick, its Carcass naming the drinker's Species. A victim whose Health also reaches 0 dies of its wounds. Test in Task 8.
3. **Gestation for a Child of a Child.** Each generation waits its own gestation time, so a Boid placed with Energy for many Reproductions doubles its line once per gestation time, not once a tick. Test in Task 3.
4. **Swallowing order within a Tick.** When two swallowers touch one Boid, the heavier gets it. In a chain, a Boid swallowed this Tick swallows nothing, and a Boid swallows at most one a Tick. The outcome is the same whatever order the Boids are placed in. Test in Task 7.
5. **Alarm from a swallowed flockmate.** A Boid that saw a flockmate swallowed is fully alarmed the next Tick, as if it had seen it Bitten to Death. Test in Task 7.

---

### Task 1: Glossary, ADR 0013 and the ADR amendments

**Files:**

- Modify:
  - `GLOSSARY.md`;
  - `docs/adr/0003-*.md`, `0005-*.md`, `0006-*.md`, `0010-*.md`;
  - `docs/superpowers/specs/2026-12-27-behaviour-model-design.md`.
- Create: `docs/adr/0013-bites-split-between-drinking-and-killing-by-feeding-style.md`

**Interfaces:**

- Produces the Glossary terms later tasks name in code: **Gestation**, **Swallowing**, **Drinking** (and a drink), **Feeding style**.

- [ ] **Step 1: Glossary.**
  - **Add**, with the spec's Avoid words: **Gestation** (Avoid: cooldown, pregnancy); **Swallowing** (Avoid: engulfing, gulping); **Drinking**, defining a drink (Avoid: draining, leeching, parasitism); **Feeding style** (Avoid: attack type). Grep `src`, `scripts` and `tests` for each Avoid word first, and reword any hit in this commit.
  - **Rewrite** each entry the spec lists:
    - **Bite**: split by Feeding style; may take Energy; no more sharing a kill by Bites.
    - **Death**: three ways; swallowed leaves no Carcass; drunk dry is starvation, killed by the drinker.
    - **Eating Time**: not for swallowed Boids or drinks.
    - **Mouthful**: the one rule for what fits; no more "a Boid it has just killed".
    - **Sated**: no room for a whole Mouthful, whatever the Boid eats.
    - **Energy Capacity**: binds under Gestation.
    - **Reproduction**: Gestation, for parent and Child; banked Energy shared evenly.
    - **Balance Bar**: the gate (option C), with Power and Runaway Traits reported.
    - **Energy**: drinking Bites take it.
    - **Gut**, **Carcass** (a kill leaves it whole), **Diet**, **Food Web**, **Tallies**, **Niche** (swallower, drinker) and **Trait** (Feeding style among the free Traits).
  - **Make consistent** any other entry that now says otherwise: **Digestion** and **Gut fill** ("rarely happens", "its share of a whole Mouthful"), **Power** (Feeding style outside it), and **Child**.
- [ ] **Step 2: ADR 0013,** in the shape of ADRs 0011 and 0012.
  - **Title:** "Bites split between drinking and killing by Feeding style". Head: "_Reopens ADR 0006._"
  - **Context:** why whales and mosquitoes can't evolve (spec, Intent), and what ADR 0006 guarded against.
  - **Decision:** spec §3 and §4, every bullet, with "why this keeps Biting without killing in check".
  - **Considered Options:** Bites that move no Energy (0006); Feeding style priced through Power (fails ADR 0010's Rating test); a drink end that can't kill at all.
  - **Consequences:** write "to be filled in by the retune (Task 10)".
- [ ] **Step 3: Amendment notes,** in italics, in the style of those in ADRs 0003 and 0010:
  - 0003: Gestation, a new law through Mass, with no ADR of its own.
  - 0005: the one rule for what fits; Sated simplified; small meals on the move; Swallowing; Digestion pausing at capacity now binds.
  - 0006: "_Reopened by ADR 0013_" at its head. Further down, the trim: a kill leaves a whole Carcass, with no sharing by Bites.
  - 0010: Feeding style is a free Trait by the Rating test.
- [ ] **Step 4: The sprint design doc.**
  - Where it says stage 4 makes the full success criteria the gate (Constraints, and "The Balance Bar changes"), add a note: option C, with Power and Runaway Traits reported (user, 2026-12-29).
  - Add the spec's path to the stage 4 item.
- [ ] **Step 5: Check and commit.** Run `npx vitest run tests/glossary-avoid-words.test.ts && npm run format:check`. Expected: PASS. Commit with "Glossary and ADR 0013 for Feeding and breeding".

---

### Task 2: The deepest fall, and stage 3 measured by it

**Files:**

- Modify: `scripts/balanceBar.ts`, `scripts/balance.mts`
- Test: `tests/balance-bar.test.ts`
- Create: `docs/superpowers/baselines/2026-12-29-feeding-and-breeding.md` (its first section)

**Interfaces:**

- **In `balanceBar.ts`:**

```ts
// SUCCESS_CRITERIA gains:
/** The deepest fall is read from this tick on, so every World's settling from its starting line-up is left out, the same for every stage measured. */
deepestFall: { fromTick: 6_000 },
// BarRun gains: readonly checkpointTicks: readonly number[]; // the tick of each boidCounts entry
/**
 * The deepest fall in a run's Boid count: the largest (earlier − later) / earlier over every pair
 * of checkpoints at or after `fromTick`, the earlier first; 0 when the count never falls.
 * A checkpoint with 0 Boids is never the earlier one.
 */
export function deepestFallOf(
  boidCounts: readonly number[],
  checkpointTicks: readonly number[],
  fromTick: number,
): number;
// SuccessReport gains: readonly deepestFall: Condition; // "reported", judged over every rate
```

- **The `deepestFall` finding** names each rate of the dial in order, over that rate's runs, e.g. "median 31%, worst 58% at 0.5×; median 24%, worst 40% at 1×; …".
- **`balance.mts`** fills `checkpointTicks` from the ticks it records at. Each seed's summary line prints its deepest fall.

- [ ] **Step 1: Write the failing tests** in `balance-bar.test.ts`:
  - **"the deepest fall is the largest drop from any checkpoint to a later one, as a share of the earlier".**
    - `deepestFallOf([100, 200, 120, 150, 60], [0, 3000, 6000, 9000, 12000], 3000)` is 0.7.
    - With `fromTick` 6000 it is 0.6.
    - A rising count `[1, 2, 3]` gives 0.
    - `[0, 5, 2]` from 0 gives 0.6: the 0 is never the earlier checkpoint.
  - **"reports the deepest fall's median and worst at each rate".** Two runs at 1×, with falls of 0.2 and 0.6, give a finding containing "median 40%, worst 60% at 1×". The verdict is `"reported"`.
  - Update the `BarRun` fixtures with `checkpointTicks`.
- [ ] **Step 2: Run them.** `npx vitest run tests/balance-bar.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement,** and print the finding after the success criteria's others.
- [ ] **Step 4: Verify** typecheck, lint, format and `npm run test:fast`. Then commit the code and tests: "Report the deepest fall in a World's Boid count".
- [ ] **Step 5: Measure stage 3.** The core is untouched, so this is "stage 3's build, on main before any change". Run `npm run balance -- --landscape <name> --seeds 1,2,3,4,5 --rates 0.5,1,2` for all five Landscapes.
- [ ] **Step 6: Write the baseline's first section,** "Stage 3, measured by stage 4's harness". Cover:
  - per Landscape and rate, the deepest fall's median and worst, and each seed's fall at 1×;
  - the gate lines and mean Boids at each rate;
  - carnivores alive, Niche sets, Digestion paused at capacity, and kills per minute;
  - that the opening 6,000 ticks are left out, and why;
  - the machine and the commit.

  Task 4 compares against the Classic and Archipelago rows, and Tasks 9 and 10 against all of them.

- [ ] **Step 7: Commit** the doc: "Feeding and breeding: stage 3 measured by the deepest fall".

---

### Task 3: Gestation

**Files:**

- Create: `src/core/gestation.test.ts`
- Modify:
  - `src/core/continuity.test.ts` (Step 1, before any other change);
  - `src/core/tunables.ts`, `mass.ts`, `boids.ts`, `energy.ts`, `tallies.ts`, `world.ts` (snapshot), `index.ts`;
  - `src/core/reproduction.test.ts`;
  - `scripts/balance.mts` (one activity line).

**Interfaces:**

- **In `tunables.ts`:**

```ts
/**
 * A Mass-1 Boid's gestation time, as a multiple of the ticks it takes to go from the Energy a
 * parent keeps (half its Reproduction Energy) to its Energy Capacity, digesting flat out while
 * cruising at the plain herbivore's Cruise speed. At 1 a well-fed Boid reaches its capacity about
 * as gestation ends, and one feeding at under half that rate never waits on it.
 */
export const GESTATION_PER_CAPACITY_FILL = 1;
/** The power of Mass that gestation time grows with, about real animals' law: a Mass-0.33 Boid waits about 0.76 as long as a Mass-1 one, a Mass-2.25 Boid about 1.22 times as long. */
export const GESTATION_MASS_EXPONENT = 0.25;
```

- **In `mass.ts`:**
  - A private `GESTATION_TICKS`, worked out from the Mass-1 laws. It is `GESTATION_PER_CAPACITY_FILL × (ENERGY_CAPACITY_PER_REPRODUCTION_ENERGY − 0.5) × REPRODUCTION_ENERGY_PER_MASS / (DIGESTION_ENERGY_PER_MASS − cruising Upkeep)`. The cruising Upkeep is that of a Mass-1 Boid of Power 100 moving at `DEFAULT_SEED.cruiseSpeed × PLAIN_PHYSIQUE.sprintSpeed` at the default movement cost. It comes to about 640 ticks today.
  - Its comment names the spec's `GESTATION_TICKS`, so a reader finds it.

```ts
/** The ticks a Boid of `mass` waits after it reproduces or is born before it can reproduce: GESTATION_TICKS × mass^GESTATION_MASS_EXPONENT. Read once per Reproduction, so not cached. */
export function gestationTicksOf(mass: number): number;
// MassLaws gains: readonly gestationTicks: number;
```

- **Buffers.** `BoidBuffers` gains `gestationTicksLeft: Float64Array`. It is grown in `appendBoid` at 0, so a placed or Spawned Boid starts with no gestation left, and copied in `keepBoids`.
- **`reproduceBoids`**, for each parent i:
  - it counts `gestationTicksLeft[i]` down by 1, to no lower than 0;
  - with Energy enough but gestation left, it adds 1 to `gestationWaits` and doesn't reproduce;
  - otherwise it reproduces as today, sharing Energy evenly;
  - it then sets parent and Child each to `gestationTicksOf` their own Mass.
- **Tallies.** `RunningTallies` and `Tallies` gain `gestationWaits: number`: Boid-ticks in which a Boid with Energy enough to reproduce waited on Gestation.
- **`BoidSnapshot`** gains `gestationTicksLeft: number`.
- **`index.ts`** exports `GESTATION_PER_CAPACITY_FILL` and `GESTATION_MASS_EXPONENT`.
- **The harness** adds the activity line "Gestation: Boids waiting with Energy enough to reproduce, % Boid-ticks".

- [ ] **Step 1: Record the continuity expectation, before changing any code.** Add a second case to `continuity.test.ts`: "a Boid of Feeding style 1, before its second Reproduction, lives exactly as before stage 4".
  - **Layout.** Reuse the file's layout with the neutral Drive values.
    - The hunters Bite weakly: `biteRating: 2`. They wound the grazers without killing one in the window.
    - The odd-numbered grazers start at 0.9 × their Reproduction Energy, so some reproduce.
    - Mutation is 0.
  - **Window.** Run `TICKS_BEFORE_SECOND_REPRODUCTION = 200` ticks. A guard asserts it is under `reproductionEnergy / 2 / digestionEnergyPerTick` for both Genomes (`massLawsOf`): fewer ticks than any parent needs to earn back its Reproduction Energy, so Gestation can't bind. Say so in a comment.
  - **Preconditions.** Assert that the window shows Bites > 0, Reproductions > 0 and kills = 0, so the case shows what it exercises.
  - **Record** every Boid's x, y and Energy from the code at the base commit, and say so in the comment. Compare to 6 decimal places.
  - Task 5 adds `feedingStyle: 1` to this case's Genomes. The stage 3 case stays until Task 6.
- [ ] **Step 2: Write the failing tests** in `gestation.test.ts`:
  - **Review Focus 3: "spaces each Boid's Reproductions by its gestation time, a Child's and a Child of a Child's too".**
    - One Boid, Mass 1 (`toughnessRating: 0`), Mutation 0, no Food. It is placed at 20 × its Reproduction Energy, enough for three doublings after Upkeep.
    - G = `massLawsOf(genome).gestationTicks`, and k = `Math.ceil(G)`.
    - The population is 2 after tick 1, still 2 at tick k, 4 at tick k + 1, still 4 at tick 2k, and 8 at tick 2k + 1.
  - **"grows gestation time with Mass to GESTATION_MASS_EXPONENT".** For Genomes of size 2 and 8 (Toughness 0), `gestationTicks` ratio equals `(mass ratio) ** GESTATION_MASS_EXPONENT` to 9 places.
  - **"a Boid waiting on Gestation banks Energy past its Reproduction Energy, up to its Energy Capacity, where Digestion pauses with its Gut waiting".**
    - A Boid is placed at exactly its Reproduction Energy, in a big Food Patch at the richest Food richness.
    - By tick `Math.ceil(G)`, the parent's Energy is above its `reproductionEnergy` and at most its `energyCapacity`.
    - `gestationWaits` > 0 and `digestionPaused` > 0.
  - **"starts a placed Boid with no gestation left, and a Child with its own".** After tick 1 of the first test, the parent's and the Child's `gestationTicksLeft` are each G to 9 places.
  - **Delete** `reproduction.test.ts`'s "goes on tick after tick while Boids have Energy enough", which the first test replaces. Name it in the report.
- [ ] **Step 3: Run them.** `npx vitest run src/core/gestation.test.ts src/core/continuity.test.ts`. Expected: the new tests fail; both continuity cases pass.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Verify.**
  - Typecheck, lint, format and `npm run test:fast` are all green, continuity included.
  - Fix tests that expect back-to-back Reproductions by the rule, naming each.
  - Scenario tests go to Task 10.
- [ ] **Step 6: Commit,** with "Gestation: a parent and its Child wait a gestation time growing with Mass".

---

### Task 4: The Gestation mechanism check

**Files:**

- Modify: `docs/superpowers/baselines/2026-12-29-feeding-and-breeding.md` (its second section)
- Modify, only if Step 3 adopts a probe: `src/core/tunables.ts`

**Interfaces:**

- Consumes: Task 2's stage 3 rows for Classic and Archipelago at 1×, and Task 3's Gestation. This task commits no other code. Revert any probe value that isn't adopted.

- [ ] **Step 1: Run** Gestation alone: `npm run balance -- --landscape classic --seeds 1,2,3,4,5 --rates 1`, and the same for `archipelago`.
- [ ] **Step 2: Apply the stop rule.** It trips only if the median deepest fall at 1× is deeper than stage 3's by more than 10 percentage points on **both** Landscapes.
- [ ] **Step 3: If it trips, probe.** Change one tunable at a time, locally, and rerun both Landscapes:
  - `GESTATION_PER_CAPACITY_FILL` at 0.5 and at 2;
  - `GESTATION_MASS_EXPONENT` at 0 and at 0.5 (0.25 is the start).

  If a probe clears the rule, adopt the one with the lowest median fall across the two Landscapes. Commit it with its numbers in the message. The retune may move it later. If none clears it, keep the spec's starting values.

- [ ] **Step 4: Write the baseline's second section,** "Gestation mechanism check". Cover:
  - a table per Landscape: stage 3 against Gestation (and each probe run), with the deepest fall's median and worst, each seed's fall, mean Boids at the end, carnivores alive, Digestion paused at capacity, and Boids waiting on Gestation;
  - the rule's verdict, and what was tried;
  - the machine and the commit.
- [ ] **Step 5: Commit** the doc: "Feeding and breeding: Gestation mechanism check".
- [ ] **Step 6: Report.** **DONE** if the rule didn't trip, or a probe cleared it. **DONE_WITH_CONCERNS** if it still trips, with the table and what was tried. This is a recorded finding, not a halt: the other tasks go ahead.

---

### Task 5: Genome: Feeding style

**Files:**

- Modify: `src/core/genome.ts`, `src/core/tunables.ts`, `src/ui/SpeciesCard.tsx`, `src/core/continuity.test.ts`
- Test: `src/core/genome.test.ts`, `src/core/power.test.ts`

**Interfaces:**

- **`TRAIT_NAMES`** gains `"feedingStyle"` right after `"diet"`, so the Species Card's "Diet and Attitudes" section stays contiguous. Its doc: "Feeding style: how a Bite splits, after Toughness, between drinking the victim's Energy (0) and taking its Health (1). Free, outside Power."
- **`TRAIT_BOUNDS.feedingStyle`** is `{ min: 0, max: 1 }`.
- **`DEFAULT_SEED.feedingStyle`** is `0.95`, with a comment. It is near the kill end and not on it (spec Constraints), so evolution has a slope towards drinking. `PLAIN_CARNIVORE_SEED` inherits it.
- **The Species Card row:**
  - section "Diet and Attitudes", label "Feeding style";
  - format `${Math.round(value * 100)}% kill`, Spread in %;
  - tooltip: "How its Bite splits between drinking Energy into its Gut (0%) and taking Health (100%). A mixed style does each job worse than a specialist."
- **Species Codes.** The code has no Species Code parser (grep finds none), so the Genome's new shape needs nothing there.

- [ ] **Step 1: Write the failing tests.**
  - In `genome.test.ts`: "starts both Plain Seeds near the kill end of Feeding style, never on it". `feedingStyle` is in (0.9, 1) for both.
  - In `power.test.ts`: "leaves Feeding style outside Power". `physiqueOf` Power is equal, to 9 places, at `feedingStyle` 0 and 1.
- [ ] **Step 2: Run them.** `npx vitest run src/core/genome.test.ts src/core/power.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** No mechanic reads the Trait yet. Add `feedingStyle: 1` to the stage 4 continuity case's Genomes, with a comment: the kill end is today's Bite.
- [ ] **Step 4: Verify.**
  - Typecheck, lint, format and `npm run test:fast` are all green.
  - Scenario tests broken by the new jitter draw go to Task 10.
- [ ] **Step 5: Commit,** with "Add Feeding style to the Genome, starting near the kill end".

---

### Task 6: The trim

**Files:**

- Modify:
  - `src/core/gut.ts`, `eating.ts`, `death.ts`, `carcasses.ts` (doc), `tallies.ts`, `world.ts`, `tick.ts` (docs);
  - `scripts/balance.mts`;
  - `tests/seamHelpers.ts`.
- Test:
  - `src/core/kills.test.ts`, `digestion.test.ts`, `foodWeb.test.ts`, `tallies.test.ts`, `bites.test.ts`, `continuity.test.ts`;
  - `src/core/defaultWorld.test.ts` (the kill test).

**Interfaces:**

- **In `gut.ts`** (`ROOM_ROUNDING` moves here):

```ts
/**
 * The one rule for what fits (ADR 0005, amended): whether Boid i's Gut has room for all of
 * `taken`, as taken, before its Diet scales it, allowing for rounding. A Mouthful asks it of a
 * whole Mouthful, a Swallow of the swallowed Boid's whole worth, a drink of the drink.
 */
export function hasRoomFor(boids: GutStores, i: number, taken: number): boolean;
/** Sated: no room for a whole Mouthful, `hasRoomFor(boids, i, mouthfulOf(mass))` false. Read for snapshots. */
export function isSated(boids: GutStores, i: number): boolean;
```

- **`eating.ts`:**
  - `mouthfulAskedOf(eaters, i, left)` asks `hasRoomFor` of a whole Mouthful, with no Diet share.
  - The private `swallow` is renamed `takeMouthful`.
  - **Removed:** `hasRoomForMouthful`; `isSated` and its sources; `eatKill`, `settleKill` and `KillEaters`; the ledger's `bite` column.
- **`death.ts`.** Every Death leaves its whole `worthAtDeathOf` as a Carcass. For a Death by wounds, `killedBy` comes from `tallyKillsOf` as today. Its killers eat it from the next Tick, since Carcasses are indexed at the start of each Tick.
- **Tallies.** `RunningTallies.killed` goes, and so do `Tallies.killMouthfuls`, `killTaken` and `killKept`. A Species' Mouthfuls of a Carcass its own Bites made still count in its Food Web `killKept`.
- **`world.ts`.** `sated: isSated(boids, i)`. `EATEN_SOURCES` goes. Reword the `sated` doc to the new rule.
- **The harness.**
  - "carnivore Energy from kills, % of meat kept" is read from the end Food Web's `killKept` and `carcassKept` sums.
  - "kill Mouthfuls" goes.
  - "Energy eaten lost to Diet" drops its kill terms.
- **In `tests/seamHelpers.ts`:**

```ts
/** Energy a Species kept from Boids it Bit, drank from or swallowed. This task: `killKept`. Task 7 adds `swallowKept`, Task 8 `drinkKept`. */
export function keptFromLiveBoids(meat: MeatTally): number;
/**
 * The kill test, for one Random Seed. The default World's carnivore Seed, alone among 40 Spawned
 * herbivores with no Food, starts at 0.99 × its Reproduction Energy. It is true at the first tick,
 * within 1,500, at which both hold: its Energy rose; and its Species' Food Web shows
 * `keptFromLiveBoids` > 0.
 */
export function carnivoreGainsFromAKill(randomSeed: number): boolean;
```

- [ ] **Step 1: Write and rewrite the tests.**
  - **In `kills.test.ts`, "Kill, then eat" becomes "A kill leaves a Carcass":**
    - **"a kill leaves a whole Carcass, worth all its Boid was, which its killer starts eating the next Tick".**
      - On the killing Tick, the Carcass holds the dead Boid's whole worth: its Mass × `CARCASS_ENERGY_PER_MASS` plus its Energy and Gut from the snapshot of the Tick before. No Food is in the World, so neither changes before Bites. Export `CARCASS_ENERGY_PER_MASS` from `index.ts`. The killer's Gut is unchanged.
      - After the next Tick, the killer is eating a Carcass, its Gut has risen, and its Species' Food Web `killKept` > 0.
    - **"a killer's Mouthful of its kill keeps the whole fixed part of Eating Time".** Its `eatingWhat` is a Carcass, held for `massLawsOf(killer).eatingTicks` ticks at most and more than the fixed part.
    - **"a killer and a scavenger touching a kill's Carcass share it by their Mouthfuls, the killer's Mouthfuls counting as its kill".** The scavenger is a third Species. Its Mouthfuls are tallied in `carcassKept`.
    - Keep, adapted: "a killer that doesn't chase Carcasses moves on"; "two Boids that kill each other each leave all they were worth".
    - Delete: "takes a Mouthful of its kill at once…"; "two killers share … in proportion to their Bites…"; "a killer whose Gut has no room for a whole Mouthful takes nothing, leaving its share…".
  - **In `digestion.test.ts`, the Sated tests become the one rule:**
    - "a generalist with room for what it keeps of a Mouthful, but not a whole one, is Sated and takes no Mouthful";
    - "a generalist is Sated by the same test whatever it eats: no room for a whole Mouthful".
  - **In `bites.test.ts`:** "a Boid killed by Bites is eaten by its killer…" becomes "a Boid killed by Bites leaves a whole Carcass, which its killer eats from the next Tick".
  - **In `tallies.test.ts`:** drop the kill-Mouthful counts, and delete "count a kill Mouthful only for each killer that took one…".
  - **In `foodWeb.test.ts`:** "the Food Web tallies add up to the World's Mouthful tallies" sums `killKept` + `carcassKept` against `carcassKept`.
  - **The kill test** in `defaultWorld.test.ts` calls `carnivoreGainsFromAKill`, keeping its bar of a third of forty seeds.
    - Its comment says: a kill is now eaten as a Carcass from the next Tick; a gain counts only Energy from Boids it Bit, drank from or swallowed; and its rate isn't like for like with stage 3's 49 of 100.
    - If it falls short, `it.skip` it with `// Task 10:`.
  - **Continuity.** Delete the stage 3 case, whose hunters eat their kill by the dropped rule, and name it in the report. The stage 4 case stays green.
- [ ] **Step 2: Run them.** `npx vitest run src/core/kills.test.ts src/core/digestion.test.ts src/core/bites.test.ts`. Expected: the rewritten tests fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.**
  - Typecheck, lint, format and `npm run test:fast` are all green, continuity included.
  - `grep -rn 'eatKill\|settleKill\|hasRoomForMouthful\|KillEaters\|killMouthfuls\|killTaken' src scripts tests` finds nothing.
  - `grep -n 'function swallow' src/core/eating.ts` finds nothing.
  - Scenario tests go to Task 10.
- [ ] **Step 5: Commit,** with "Trim feeding: one rule for what fits the Gut, and a kill leaves a whole Carcass".

---

### Task 7: Swallowing

**Files:**

- Create: `src/core/contacts.ts`, `src/core/swallowing.ts`, `src/core/swallowing.test.ts`
- Modify:
  - `src/core/bites.ts`, `tick.ts`, `world.ts` (the Tick's ledgers), `boids.ts`, `death.ts` (`DeathCause`), `tallies.ts`, `tunables.ts`, `index.ts`;
  - `tests/seamHelpers.ts`.

**Interfaces:**

- **In `tunables.ts`:**

```ts
/** The heaviest Boid a Boid can swallow, as a share of its own Mass. By Mass, so Toughness, which adds Mass, guards against Swallowing too. */
export const SWALLOW_MASS_RATIO = 0.2;
```

- **In `contacts.ts`:**

```ts
/** Pairs of Boids of different Species that touch this tick, each pair once, the lower index first. Reused across ticks. */
export interface ContactLedger {
  count: number;
  lower: Int32Array;
  higher: Int32Array;
}
export function createContactLedger(): ContactLedger;
/**
 * The one contact search a Tick makes, for Swallowing and Biting alike.
 * It searches from every Boid that may chase Boids (`mayChaseBoids`) or may swallow
 * (`CARCASS_EATING.mayChase`). Two searchers are one pair, found from the lower index. Rebuilds
 * `grid`, with cells of CONTACT_CELL_SIZE.
 */
export function findContacts(
  boids: BitingBoids,
  grid: NeighbourGrid,
  ledger: ContactLedger,
  bounds: WorldBounds,
): void;
```

- **`biteBoids(boids, contacts, ledger, tally)`** loses the grid and bounds. It:
  - clears what it clears today;
  - Bites over the contact pairs, by today's chase test;
  - skips any pair with a swallowed Boid.
- **Buffers.** `BoidBuffers` gains `swallowed: Uint8Array`: 1 for a Boid swallowed this tick. `swallowBoids` clears it. It is grown in `appendBoid` and copied in `keepBoids`.
- **In `swallowing.ts`:**

```ts
/** This tick's Swallow candidates, reused across ticks. */
export interface SwallowLedger {
  count: number;
  swallower: Int32Array;
  prey: Int32Array;
}
export function createSwallowLedger(): SwallowLedger;
/**
 * Settles this tick's Swallows from `contacts` (spec §2). Each one: flags the prey `swallowed`;
 * puts its whole worth, scaled by the carnivore end of the swallower's Diet, into the swallower's
 * Gut with no Eating Time; tallies it.
 */
export function swallowBoids(
  boids: BoidBuffers,
  contacts: ContactLedger,
  candidates: SwallowLedger,
  tallies: Pick<RunningTallies, "swallowing" | "foodWeb">,
): void;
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
): void;
```

- **The algorithm** (the tests don't pin all of it):
  - **Candidates.** For each contact pair, in either direction, the swallower and prey are a candidate when all of these hold:
    - the swallower may swallow and isn't held (`isHeld`);
    - the prey's Mass is at most `SWALLOW_MASS_RATIO` × the swallower's;
    - `hasRoomFor(swallower, worthAtDeathOf(prey))`.
  - **Order.** Sort them in place by swallower Mass (heaviest first), then swallower index, then prey Mass (heaviest first), then prey index.
  - **Walk.** Each swallower's candidates are contiguous. It takes the first whose prey isn't yet swallowed, unless it is itself swallowed. A heavier Boid that could swallow it has had its turn already.
- **The Tick.** The Phase `bitesAndKills` becomes `swallowsBitesAndKills`, in this order:
  - `findContacts`;
  - `swallowBoids`;
  - `biteBoids`;
  - `settleDeathsByWounds`;
  - `settleSwallows`.

  Its doc says why: Swallows come before Bites, so a swallowed Boid never Bites back, and are removed after Deaths by wounds, whose Bite ledger indexes the Boids as they stood. `TickWorld` gains `contacts: ContactLedger` and `swallowCandidates: SwallowLedger`.

- **Tallies:**
  - `DeathCause` gains `"swallowed"`;
  - `RunningTallies` gains `swallowing: { taken: number; kept: number }`;
  - `Tallies` gains `swallows` (Deaths by Swallowing), `swallowTaken` and `swallowKept`;
  - `FoodWebRow` gains `swallowKept: Float64Array`, and `MeatTally` gains `swallowKept: number`;
  - `tallySwallowKept(web, eater, eaten, kept)`;
  - a Swallow is also a lone kill: `tallyKill(web, swallowerSpecies, preySpecies, 1)`.
- **`index.ts`** exports `SWALLOW_MASS_RATIO`. `keptFromLiveBoids` adds `swallowKept`.

- [ ] **Step 1: Write the failing tests** in `swallowing.test.ts`.
  - **Fixtures:**
    - **The whale:** size 5, Toughness 0, Diet 1, `carcassAttitude: 1`, every Attitude towards Boids 0, Bite 0.
    - **The fly:** another Species, size 2, Toughness 0.
    - Prey sizes are worked out from `SWALLOW_MASS_RATIO` and `massLawsOf`, never typed in.
  - **"a Boid that eats meat swallows a Boid of another Species it touches, of at most SWALLOW_MASS_RATIO its Mass".** After tick 1:
    - the fly is gone, and `swallows` is 1;
    - there are no Carcasses and no Bites;
    - `swallowTaken` equals the fly's whole worth, its Mass × `CARCASS_ENERGY_PER_MASS` plus the Energy it was placed with (its Gut is empty);
    - `swallowKept` is `swallowTaken` × 1, for Diet 1;
    - the whale isn't eating;
    - its Food Web row shows `swallowKept` > 0 and one kill, with no pack kill.
  - **"never swallows a Boid heavier than SWALLOW_MASS_RATIO of its Mass".** Prey at 1.01 × the ratio is not swallowed; prey at 0.99 × is.
  - **Review Focus 1: "swallows nothing it has no Gut room for, and the two meet as before".**
    - The fly is placed with Energy above the whale's `gutCapacity`, so its worth can't fit.
    - With a whale that chases smaller Boids (`smallerAttitude: 1`, `biteRating: 10`): `swallows` is 0 and Bites > 0.
    - With the plain whale: neither.
  - **Review Focus 4: "settles Swallows heaviest swallower first, the same whatever the order Boids are placed in".**
    - Two whales of different size touch one fly: the heavier's Gut takes it.
    - A chain: a big whale touches a mid whale (another Species, a meat eater, at most the ratio of the big one), which touches a fly (at most the ratio of the mid one). The big whale swallows the mid whale, and the fly lives.
    - A whale touching two flies swallows one in tick 1, the heavier.
    - Each case is run with its placements in both orders, and gives the same snapshot.
  - **Review Focus 5: "alarms a flockmate that saw its Boid swallowed".** Mirror `alarm.test.ts`. A fly-Species watcher with the fly in Sight has `alarm` ≥ 0.99 after tick 2. One out of Sight has 0.
  - **"a Boid held by its Eating Time swallows nothing".** A whale with Diet 0.5 and Food Attitudes 1 is placed on Food, touching a fly. After tick 1 it is eating, and `swallows` is 0.
  - **"a swallowed Boid never Bites back".** The fly chases larger Boids, with Bite 10. After tick 1, Bites is 0.
- [ ] **Step 2: Run them.** `npx vitest run src/core/swallowing.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.**
  - Typecheck, lint, format and `npm run test:fast` are all green, continuity and `tickOrder.test.ts` included.
  - The existing Bite tests pass unchanged.
  - Scenario tests go to Task 10.
- [ ] **Step 5: Commit,** with "Swallowing: a meat eater swallows a much smaller Boid it touches, whole".

---

### Task 8: Drinking

**Files:**

- Create: `src/core/drinking.test.ts`
- Modify:
  - `src/core/genome.ts`, `mass.ts`, `bites.ts`, `death.ts`, `boids.ts`, `tallies.ts`, `tick.ts`, `tunables.ts`, `index.ts`;
  - `tests/seamHelpers.ts`;
  - tests whose wound expectation needs `feedingStyle: 1`.

**Interfaces:**

- **In `tunables.ts`:**

```ts
/**
 * How Feeding style's curve bends, as Diet's does: a Bite's kill part is style^this and its drink
 * part (1 − style)^this. So a mixed style is weaker at each job than a specialist, its parts add to
 * less than one Bite (0.71 at the middle), and neither part is flat anywhere, so selection has a
 * slope from kill towards drink. At the Plain Seeds' 0.95 a Bite keeps 93% of its wound.
 */
export const FEEDING_STYLE_CURVE_EXPONENT = 1.5;
/** What a drink-end Bite of Bite Rating 10 drinks per tick from a Boid of no Toughness, in a Mass-1 Boid's Digestion per tick: small, so drinking is a trickle. */
export const DRINK_PER_DIGESTION = 1;
```

- **In `genome.ts`,** beside `carcassShareOf`:

```ts
export function killShareOf(feedingStyle: number): number; // feedingStyle ** FEEDING_STYLE_CURVE_EXPONENT
export function drinkShareOf(feedingStyle: number): number; // (1 − feedingStyle) ** FEEDING_STYLE_CURVE_EXPONENT
```

- **In `mass.ts`:**

```ts
/**
 * The Energy a Bite asks to drink before its victim's Energy caps it:
 * drinkShareOf(style) × through × DRINK_PER_DIGESTION × a Mass-1 Boid's Digestion per tick.
 * `through` is what got past the victim's Toughness (`woundOf`): 1 for a plain Bite into no Toughness.
 */
export function drinkOf(through: number, feedingStyle: number): number;
```

- **Recording a Bite.** `recordBite(ledger, boids, biter, target)` still records when the Bite's strength is above 0.
  - `through = woundOf(bite, toughness)`;
  - `wound = through × killShareOf(style)`;
  - `drink = drinkOf(through, style)`.

  A Bite with no wound still flags its victim Bitten and ends its Eating Time. `BiteLedger` gains `drink: Float64Array`.

- **Settling drinks** with the Bites, in `settleBites`:
  1. **The biter's room.** Total each biter's drinks in `drinkAskedBy`. A biter without `hasRoomFor` that total drinks nothing this tick: its entries' drinks become 0.
  2. **The victim's Energy.** Total each victim's drinks in `drinkAskedOf`. Each is granted `min(1, energy / total)`, from the victim's Energy before any drink is taken.
  3. **Each drink.** It takes `drink × granted` from the victim's Energy, and `fillGut`s the biter with that × `carcassShareOf(diet)`. It tallies `drinks`, `drinkTaken` and `drinkKept`, and the Food Web's `drinkKept` against the victim's Species.
  4. **The record.** Per victim, `drunkBy` is the Species of the drinker that took the most, the lower Species id on a tie. `drunkByDrinkers` counts that Species' Boids that drank from it. Both are reset at the start of Biting: `NO_KILLERS` and 0.

  Zero the scratch over the ledger's entries only, as `settleMouthfuls` does.

- **Buffers:**
  - `drunkBy: Int32Array` and `drunkByDrinkers: Int32Array`, copied by `keepBoids`: Deaths by wounds and Swallows compact the Boids before starvation reads them;
  - `drinkAskedBy` and `drinkAskedOf: Float64Array`, scratch, grown and not copied.
- **`BitingBoids`** gains `energy`, `gut`, `mass` and the four buffers. **`biteBoids(boids, contacts, ledger, tally, web: FoodWebTally)`.**
- **Tallies:**
  - `BiteTally` gains `drinks`, `drinkTaken` and `drinkKept`;
  - `RunningTallies` gains `drunkDry`;
  - `Tallies` gains `drinks`, `drinkTaken`, `drinkKept` and `drunkDry`;
  - `FoodWebRow` gains `drinkKept: Float64Array`, and `MeatTally` gains `drinkKept: number`.
- **Drunk dry.** `settleStarvations(boids, bites, carcasses, tallies, species)` takes the Bite ledger. For each starving Boid with `drunkBy` ≠ `NO_KILLERS`, it:
  - calls `tallyKill(web, drunkBy, its Species, drunkByDrinkers)`;
  - adds 1 to `drunkDry`;
  - leaves its Carcass with `killedBy` = `drunkBy`;
  - calls `recordBittenToDeath`.

  It never reads the Bite ledger's indices, which compaction has made stale. A Boid dead of wounds this tick is gone before starvation is settled, so wounds come first.

- **`index.ts`** exports `killShareOf`, `drinkShareOf`, `DRINK_PER_DIGESTION` and `FEEDING_STYLE_CURVE_EXPONENT`. `keptFromLiveBoids` adds `drinkKept`.

- [ ] **Step 1: Write the failing tests** in `drinking.test.ts`.
  - **Fixtures:**
    - **The drinker:** Diet 1, `feedingStyle: 0`, `biteRating: 10`, chases smaller and similar Boids.
    - **The victim:** another Species, Toughness 0, Bite 0, so it doesn't Bite back.
  - **"Feeding style's curve: whole at each end, weak at both in the middle, with a slope throughout".**
    - `killShareOf(1)` is 1, and `drinkShareOf(1)` is 0.
    - `killShareOf(DEFAULT_SEED_STYLE)` ≥ 0.9, where `DEFAULT_SEED_STYLE` is `PLAIN_HERBIVORE_SEED.feedingStyle`.
    - Over styles 0.05 to 0.95, by 0.05:
      - the two shares add to less than 1;
      - the larger is at least 0.3;
      - `killShareOf` rises and `drinkShareOf` falls strictly.
  - **"at the drink end, a Bite of Bite Rating 10 into a Boid of no Toughness drinks DRINK_PER_DIGESTION times a Mass-1 Boid's Digestion, taking Energy, not Health".** Against a control World with no drinker:
    - the victim's Energy is lower by `DRINK_PER_DIGESTION × massLawsOf(mass-1 Genome).digestionEnergyPerTick`, to 9 places;
    - its Health is unchanged;
    - `drinkTaken` equals that drink, and `drinkKept` equals it × 1, for Diet 1;
    - the drinker isn't eating.
  - **"at the kill end a Bite drinks nothing".** With `feedingStyle: 1`, `drinks` is 0 and the victim's Energy matches the control.
  - **"drinkers share a victim's Energy by what they asked, whatever their order".**
    - Two drinkers with Bite Ratings giving drinks of d and 2d, on a victim placed with 1.5d of Energy.
    - They take 0.5d and d, to 9 places.
    - The same with the placements swapped.
  - **Review Focus 2: "a Boid drunk below a drink's worth gives what it has, starves that Tick, and its Carcass names the drinker that took the most".**
    - A victim is placed with Energy 0.01 × a drink and Gut 0. Two drinkers of different Species and Bite Ratings drink from it.
    - After tick 1:
      - `drinkTaken` is the victim's Energy, never more;
      - starvations is 1 and `drunkDry` is 1;
      - the Carcass's killer is the stronger drinker's Species, whose Food Web row shows one kill.
    - A variant that also wounds the victim to 0 Health (a third, kill-end biter) dies of wounds: kills 1, starvations 0.
  - **"a drinking Bite flags its victim Bitten and ends its Eating Time".** A victim eating on Food is drunk from at style 0. After the Tick, `mealsInterrupted` ≥ 1, and a flockmate that saw it has `alarm` ≥ 0.99 after the next Tick.
- [ ] **Step 2: Run them.** `npx vitest run src/core/drinking.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.**
  - Typecheck, lint, format and `npm run test:fast` are all green, continuity included.
  - Give `feedingStyle: 1` to tests whose wound a style of 0.95 changes, by the Global Constraint, and name each.
  - Scenario tests go to Task 10.
- [ ] **Step 5: Commit,** with "Drinking: Feeding style splits each Bite between drinking Energy and taking Health (ADR 0013)".

---

### Task 9: The harness: the gate, swallower and drinker labels, and the pre-retune baseline

**Files:**

- Modify: `scripts/niches.ts`, `scripts/balanceBar.ts`, `scripts/balance.mts`
- Test: `tests/balance-niches.test.ts`, `tests/balance-bar.test.ts`
- Modify: `docs/superpowers/baselines/2026-12-29-feeding-and-breeding.md` (section "Before the retune")

**Interfaces:**

- Consumes the Tallies `swallows`, `swallowTaken`, `swallowKept`, `drinks`, `drinkTaken`, `drinkKept`, `drunkDry` and `gestationWaits`, and the Food Web's `swallowKept` and `drinkKept`.
- **In `niches.ts`.** `NICHE_RULES` gains two shares, provisional until Step 5:

```ts
/** The share of what a Species kept that came from Swallowing, at or above which it is a swallower: a quarter at least (spec), raised in Step 5. */
swallowerShare: 0.25,
/** The same for Drinking: a drinker. */
drinkerShare: 0.25,
```

- **`RecentFoodWeb`** gains `swallowKept` and `drinkKept`, and `recentFoodWebOf` reads them.
- **Roles.** `roleOf` counts meat from live Boids as `killKept + swallowKept + drinkKept`. A Species is a scavenger when that is below `carcassKept`. Kept is food + live meat + Carcass.
- **`Niche`** gains `swallower: boolean` and `drinker: boolean`. The label is `[size] [herding] [ambusher|endurance] [swallower] [drinker] role`, e.g. "large swallower omnivore".
- **In `balanceBar.ts`, the gate becomes option C:**
  - `BALANCE_BAR` drops `speciesNeeded` and `seedsWithSpecies`. It gains `seedsWithCarnivores: 4`, `nichesNeeded: 3`, `seedsWithNiches: 4` and `mostSeedsSharingNiches: 3`, moved from `SUCCESS_CRITERIA`.
  - `BarJudgement` is `{ collapse, dial, crowding, carnivores, niches, differentEndings, overall }`. Collapse, carnivores, Niches and endings are judged at 1×; the dial and crowding across the rates.
  - `SuccessReport`:
    - `power` and `runaways` keep their findings with the verdict `"reported"`;
    - it gains `otherRates`: carnivores and Niches at 0.5× and 2×, `"reported"`;
    - it gains `feeding`: the swallower and drinker Species at 1×, named per seed as `judgeMovement` does, `"reported"`;
    - `carnivores`, `niches` and `differentEndings` leave it.
  - The headings say "Balance bar (the gate)" and "Success criteria (reported, not required)".
- **`balance.mts` prints:**
  - per run: Deaths by wounds, starvation (of which drunk dry) and Swallowing, and Swallows and drinks;
  - activity lines:
    - "Swallowing: Swallows per minute; Energy from Swallowing, % of meat kept";
    - "Drinking: drinks per minute; Energy from drinking, % of meat kept; drunk dry, % of Deaths";
  - each Niche in the seed endings with its swallowed and drunk shares, e.g. `Coral: grazer (1.6; swallowed 0%, drunk 2%)`.

- [ ] **Step 1: Write the failing tests.**
  - In `balance-niches.test.ts`:
    - With food 50, `swallowKept` 30 and Carcass 20, at Mass 3: the label is "large swallower omnivore". At `swallowKept` 20 and food 60 it has no "swallower".
    - With `drinkKept` 80 and `killKept` 20: "drinker hunter".
    - A Species that neither swallows nor drinks reads as before. Add the two fields at 0 to the `recent` fixture.
    - Read the shares from `NICHE_RULES` in the fixtures' arithmetic, not as literals.
  - In `balance-bar.test.ts`:
    - "fails the bar when carnivores live in only 3 of 5 seeds at 1×, though the rest passes";
    - "fails it when no 3 Species in different Niches live in 4 of 5";
    - "passes it with Power out of the band and a Runaway size Trait, both reported";
    - the `otherRates` finding names 0.5× and 2×.
- [ ] **Step 2: Run them.** `npx vitest run tests/`. Expected: FAIL.
- [ ] **Step 3: Implement,** then print everything in `balance.mts`.
- [ ] **Step 4: The pre-retune baseline.** Run all five Landscapes with `--seeds 1,2,3,4,5 --rates 0.5,1,2`. This is Task 10's "before".
- [ ] **Step 5: Fix the label floors** against that baseline.
  - List the highest swallowed and drunk shares any Species reached at any rate.
  - Set each share to the higher of 0.25 and that highest share rounded up to the next 0.05 above it, so no baseline Species carries the word.
  - Write the dated comments: "Fixed on 2026-12-29 against the stage 4 baseline before the retune; see docs/superpowers/baselines/2026-12-29-feeding-and-breeding.md".
- [ ] **Step 6: Write the section "Before the retune".** Cover:
  - per Landscape, the gate's lines;
  - the deepest fall's median and worst at each rate, against Task 2's stage 3 rows;
  - Swallows, drinks and Deaths by cause a run;
  - Digestion paused at capacity, and Boids waiting on Gestation;
  - the highest swallowed and drunk shares, and the floors they fixed;
  - Power and Runaway Traits;
  - the machine and the commit.
- [ ] **Step 7: Commit** the code and tests ("Make the success criteria the Balance Bar, and label swallowers and drinkers"), then the doc ("Feeding and breeding: baseline before the retune").

---

### Task 10: Retune, the baseline, ADR Consequences and restored tests

**Files:**

- Modify:
  - `src/core/tunables.ts`;
  - every test skipped with `// Task 10:`;
  - `src/core/defaultWorld.test.ts` (carnivore survival);
  - `docs/superpowers/baselines/2026-12-29-feeding-and-breeding.md` (section "After the retune");
  - `docs/adr/0013-*.md` (Consequences), and the amendment notes in 0003, 0005, 0006 and 0010 and the Glossary, where the retune changed what they say.

**Interfaces:**

- Consumes: everything above. Task 9's baseline is the "before", and Task 2's is stage 3.

- [ ] **Step 1: Retune** until the gate passes on every Landscape, then aim at the reported criteria.
  - **Reported aims:**
    - a median deepest fall at 1× below stage 3's;
    - at least one swallower and one drinker across the 25 seeds at 1×;
    - Digestion paused at capacity In Play.
  - **May move:**
    - `GESTATION_PER_CAPACITY_FILL`, `GESTATION_MASS_EXPONENT`, `ENERGY_CAPACITY_PER_REPRODUCTION_ENERGY`;
    - `SWALLOW_MASS_RATIO`, `DRINK_PER_DIGESTION`, `FEEDING_STYLE_CURVE_EXPONENT`, within the curve test's limits;
    - the Plain Seeds' `feedingStyle` and other Traits, and the Speciation threshold;
    - anything else needed.
  - **May strip the Gut's rules further** if the harness shows the Gut is the problem: for instance Sated's reading, or the whole-Mouthful check for Carcasses. Say what was stripped and why, and amend ADR 0005 and the Glossary to match.
  - **May not move:**
    - `NICHE_RULES`. The new swallower and drinker shares are the one exception: the last lever before reporting BLOCKED, never below 0.25, with the reason recorded (spec: "after the retune has moved the stage's own tunables, the plain Seeds' new Traits and the swallower and drinker label rules");
    - the Mass-1 anchors: `DIGESTION_PER_UPKEEP`, `INTAKE_PER_DIGESTION`, `GUT_CAPACITY_DIGESTION_TICKS`, `EATING_TIME_TICKS_PER_MASS`, `REPRODUCTION_ENERGY_PER_MASS`, `LIVING_ENERGY_PER_MASS`, `MOVEMENT_ENERGY_PER_MASS_SPEED_SQUARED`;
    - `EATING_TIME_FIXED_SHARE`.
  - **Rules of the run:**
    - Keep a log of each change, its reason and its effect.
    - Confirm every candidate on all five Landscapes before committing it.
    - If the gate can't pass, after the stage's own tunables, the Plain Seeds' new Traits and the label shares have all moved, report **BLOCKED** with the evidence. Don't ease the gate.
- [ ] **Step 2: Restore every `// Task 10:` skip.** Each is fixed by the retune, or its coarse expectation is changed where the model honestly changed what's reasonable, with the reason in the commit and the report.
- [ ] **Step 3: Carnivore survival returns.** In `defaultWorld.test.ts`, replace the comment that defers it to stage 4 with a test: "keeps carnivores alive in at least 4 of 5 Random Seeds".
  - Each seed runs the default World for 20,000 ticks in its own test, through `oncePerRandomSeed`.
  - A test across the seeds reads them.
  - Each World stays well under 120 s on CI.
- [ ] **Step 4: The kill rate.** Count `carnivoreGainsFromAKill` over Random Seeds 1 to 100 with a throwaway `tsx` script in the scratchpad. Report it beside stage 3's 49, noting the two aren't like for like.
- [ ] **Step 5: Write the section "After the retune".** Cover:
  - the retune log;
  - per Landscape, the gate's lines;
  - the deepest fall's median and worst at each rate;
  - Swallows, drinks and Deaths by cause a run;
  - swallowers and drinkers by seed;
  - Digestion paused and Boids waiting on Gestation;
  - Power, Runaway Traits, size endings, foundings, ambushers and endurance hunters;
  - a before-and-after table against stage 3 (Task 2) and Task 9, with headline lines: gate verdicts, the median deepest fall at 1×, carnivores alive, distinct Niche sets, swallowers and drinkers, Boids at 1× and 2×, and the kill rate;
  - the machine and the commit.

  Fill in ADR 0013's Consequences honestly, misses included.

- [ ] **Step 6: Verify.**
  - `npm test` (the full suite), typecheck, lint and format are all green.
  - `grep -rn 'it.skip' src tests` finds nothing.
  - Run `npm run dev` and check that the Species Card shows the Feeding style row with its tooltip. Report what you saw.
- [ ] **Step 7: Commit** the tunables and restored tests, then the docs, by path, with messages that say what moved and why.
