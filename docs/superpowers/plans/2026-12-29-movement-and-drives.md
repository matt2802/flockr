# Movement and Drives — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Boids two speeds and a Stamina pool. Build the Drives Hunger, Alarm and Confidence. Replace birth-time Speciation with a periodic check that splits a Species along its two most distinct groups, measured by weighted Divergence. Then report the new behaviour in the harness and retune once.

**Architecture:**

- **Genome.** The speed Rating becomes `sprintRating`, and `staminaRating` is a fifth Rating priced through Power. Four free behavioural Traits are added: `cruiseSpeed`, `hungerThreshold`, `alarmResponse` and `confidenceResponse`.
- **Steering** picks sprint or cruise for each Boid each tick, and Upkeep, the Turning Circle and Stamina follow that choice. Steering splits the pull of other Boids into a chase part and a flee part. The Drives scale those parts after the neighbour loop: Hunger the chase, Alarm the flee, and Confidence both, by how far each other Boid falls in the similar and larger bands. So each Boid still takes one pass over its neighbours.
- **Speciation** moves out of Reproduction. Every `SPECIATION_CHECK_TICKS`, the Species registry groups each eligible Species by deterministic two-means. The smaller group becomes a new Species when it passes three tests: the Divergence threshold, the gap test and the founding minimum.

**Tech Stack:** TypeScript, Vitest, React (Species Card and Environment Panel only), Node child processes (the harness).

**Spec:** `docs/superpowers/specs/2026-12-29-movement-and-drives-design.md` (binding; its "(Claude's call)" items are decided). It builds on `docs/superpowers/specs/2026-12-27-behaviour-model-design.md` and stage 2b's `docs/superpowers/specs/2026-12-28-size-balance-design.md`. Read the spec first. Then read:

- `docs/coding-standards.md`;
- `GLOSSARY.md`;
- ADRs 0001, 0003, 0004, 0010 and 0011;
- `docs/superpowers/baselines/2026-12-28-size-balance.md`.

**New modules:**

- `src/core/movement.ts`: the speed a Boid moves at, its turn limit, and Stamina.
- `src/core/drives.ts`: the scalar Drive laws.

Everything else changes in place.

## Global Constraints

- **A pure, deterministic core** (ADR 0002): no `Math.random`, `Date` or frame time in `src/core`. The split check draws nothing from the World's random generator. A split draws only the founding colour, as founding does today.
- **The hot path allocates nothing,** and uses indexed `for` loops. The split check follows the same rule: its buffers are kept between checks and grown only when Boids outgrow them.
- **Order independence.** Steering reads other Boids' Alarm, fleeing and Bitten flags as they stood at the start of the tick. New values go to scratch buffers and are committed after the steering loop, so the order Boids are visited in never changes the outcome.
- **Glossary first.** A term is in `GLOSSARY.md` before it names anything in code. `tests/glossary-avoid-words.test.ts` fails on any _Avoid_ word in `src`, `scripts` or `tests`, case-insensitively. The Avoid words most likely to slip in here are:
  - state, mood, emotion (use Drive or value);
  - panic, fear (use Alarm, flee);
  - courage, morale (use Confidence);
  - agility, turn rate, turning radius (use Turning Circle);
  - variance, diversity (use Spread, or "spread within the groups");
  - drift, genetic distance (use Divergence);
  - fork, branching, subspecies (use Speciation, split);
  - clade, tree (use Species Family);
  - generation (use Lineage Depth);
  - cooldown (use the Speciation pause);
  - and the words Task 1 adds.
- **Every balance number lives in `src/core/tunables.ts`** (core), or in `NICHE_RULES`, `BALANCE_BAR` or `SUCCESS_CRITERIA` (harness). Each is a design ratio, with a comment saying what it is relative to.
- **Mass-1 anchors don't move.** `MASS_1_UPKEEP` stays worked out at the plain sprint speed (`PLAIN_PHYSIQUE.sprintSpeed`), so Digestion, Mouthfuls, the Gut and Food Richness are unchanged, even though a plain Boid now cruises a little slower.
- **Drives change steering and sprinting only.** Bites and eating still read the raw Attitudes (`attitudeTowardsBoid`, `foodBandAttitudeOf`), so a fed grazer on Food eats and a fed hunter that touches Prey Bites it.
- **Neutral values are today's Boid** (spec Constraints):
  - `cruiseSpeed` 1 moves exactly as today;
  - `hungerThreshold` 0 never fades a chase;
  - `alarmResponse` 0 and `confidenceResponse` 0 ignore their Drive.

  The continuity test (Task 3) pins this. Tasks 3–7 keep it green.

- **Test through the seam** (`src/core/index.ts`); lint stops tests importing core internals. Test names use Glossary terms. Slow seeded tests stay coarse and live in `*.scenario.test.ts` or `defaultWorld.test.ts`.
- **Tests that pin an older mechanic.** A non-scenario test that pins a mechanic this stage changes beside its own (full-speed movement, a chase by a well-fed Boid) gets the neutral value in its Boids' Genomes (`cruiseSpeed: 1`, `hungerThreshold: 0`, `alarmResponse: 0`, `confidenceResponse: 0`). Don't change its expectation. Name each such test in the task's report.
- **Scenario tests broken by a model change go to the retune** (Task 9), not to the task that broke them. Mark each `it.skip` with a `// Task 9:` comment saying why, and list it in the task's report.
- **Commits.** Commit by path. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Checks.** The TDD loop is `npm run test:fast`. At the end of every task, `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm run test:fast` must all be green. Before the PR, run `npm test`.
- **The gate.** On every Landscape at the default Environment:
  - no seed falls to 0 Boids;
  - more Boids at Food regrowth 0.5× < 1× < 2×;
  - at least 2 Species alive in 4 of 5 seeds;
  - mean Boids at the end under 2,000 at every rate of the dial.

  The founding, size-split, new-label, carnivore and existing success criteria are reported, not required.

- **Names in code,** fixed here so tasks agree:
  - Traits: `sprintRating` (replacing `speedRating`), `staminaRating`, `cruiseSpeed`, `hungerThreshold`, `alarmResponse`, `confidenceResponse`;
  - per-Boid buffers: `sprintSpeed` (replacing `speed`), `cruisingSpeed`, `staminaTicks`, `stamina`, `tired`, `sprinting`, `alarm`, `fleeing`, `bitten`.

## Review Focus

1. **A single wide Species never splits.** A Species spread evenly across size's whole range, with one peak, is never split, however low the Speciation threshold. A Species with two tight peaks is split. Test in Task 7.
2. **A Boid whose cruise speed is 0.** It stands still yet still turns, eats the Food it stands on, and sprints after a Boid it chases, with no NaN anywhere in its snapshot. Test in Task 3.
3. **A smaller group at exactly the founding minimum** founds a Species, and one Boid fewer doesn't. Check both terms of the minimum: 10 Boids, and 5% of the Species. Test in Task 7.
4. **The Species cap during a split.** Living Species never exceed `MAX_LIVING_SPECIES`, even when two Species could split in one check. The lower id splits first. Test in Task 7.
5. **Alarm never sustains itself.** A herd with the strongest Alarm response, alarmed once by a single Bite, falls quiet within a few half-lives: none sprinting from Alarm, every Alarm near 0. Test in Task 5.

---

### Task 1: Glossary, ADR 0012 and the ADR amendments

**Files:**

- Modify:
  - `GLOSSARY.md`;
  - `docs/adr/0001-*.md`, `0003-*.md`, `0004-*.md`, `0010-*.md`, `0011-*.md`;
  - `docs/superpowers/specs/2026-12-27-behaviour-model-design.md`;
  - `src/core/tunables.ts`: one comment only, see Step 1.
- Create: `docs/adr/0012-species-split-along-their-two-most-distinct-groups.md`

**Interfaces:**

- Produces the Glossary terms later tasks name in code:
  - **Sprint speed**, **Cruise speed**, **Stamina**;
  - **Hunger threshold**, **Alarm response**, **Confidence response**;
  - **Founding minimum**, **Speciation pause**.

- [ ] **Step 1: Glossary.**
  - **Add** these entries:
    - **Sprint speed**: what the sprint Rating buys.
    - **Cruise speed**: a share of sprint speed, behavioural and free.
    - **Stamina**: a Rating and a per-Boid pool. Sprinting drains it and cruising refills it. A tired Boid cruises until the pool is back to a share of full.
    - **Hunger threshold**, **Alarm response** and **Confidence response**: each a behavioural Trait saying how a Drive acts on the Boid.
    - **Founding minimum**: 10 Boids or 5% of the Species, whichever is more.
    - **Speciation pause**: neither Species is checked again for a while after a split.
  - **Avoid words for the new entries.** Grep `src`, `scripts` and `tests` for each candidate before adding it:
    - Sprint speed: "top speed", "max speed";
    - Cruise speed: "walking speed";
    - Stamina: "fatigue";
    - Hunger threshold: "appetite".

    "Top speed" appears in `MOVEMENT_ENERGY_PER_MASS_SPEED_SQUARED`'s comment: reword it to "sprint speed" in this commit. Do not avoid "endurance": the harness names an "endurance hunter".

  - **Rewrite:**
    - **Drive**: the three are built, and each changes steering and sprinting only.
    - **Hunger**: rises as Energy plus the Energy in the Gut falls below what Reproduction needs: 0 at it, 1 at none. Chase Attitudes fade in around the Hunger threshold, and flee Attitudes never do.
    - **Alarm**: 0 to 1 and fades by a half-life. It rises to full on seeing an own-Species Boid Bitten, and to a share of a fleeing flockmate's Alarm.
    - **Confidence**: rises with own-Species Boids in Sight. It no longer falls with the group the Boid faces.
    - **Rating** and **Trait**: the five Ratings and the new behavioural Traits.
    - **Power**: five Ratings.
    - **Turning Circle**: follows the speed actually moved.
    - **Mass**: mentions speed.
    - **Species**: a Boid's Species changes only at a split.
    - **Child**: always its parent's Species.
    - **Lineage Depth**: Boids keep their count across a split.
    - **Divergence**: the distance between a Species' two groups' average Traits, weighted towards size, Diet, sprint speed and cruise speed, from 0 to 1.
    - **Speciation**: the new rule, with the gap test, the founding minimum, the Seed from the Boid nearest its group's average, and the cap.
    - **Niche**: add how a Species moves (ambusher, endurance hunter).
    - **Balance Bar**: say sprint speed for speed.
- [ ] **Step 2: ADR 0012,** in the shape of ADRs 0010 and 0011.
  - **Title:** the decision.
  - **Context:** the user's "continual stream of singleton Species", and stage 2b's finding that equal weights make size count for little.
  - **Decision:** spec section 5, every bullet. It includes why ADR 0004's objections no longer hold.
  - **Considered Options:** the spec's three approaches; reassigning at any time (still rejected); equal weights.
  - **Consequences:** write "to be filled in by the retune (Task 9)".
  - **Head of the ADR:** "_Supersedes ADR 0004._"
- [ ] **Step 3: Amendment notes,** in italics, in the style of those already in ADRs 0003 and 0010:
  - 0001: the Drives are built, and responding to Cues, never Species, is unchanged.
  - 0003: cruise and sprint are taken up, cruise as a free share and sprint as the Rating, with a pointer to the spec.
  - 0004: "_Superseded by ADR 0012_" at its head.
  - 0010: the Ratings are sprint speed, Stamina, Sight, Bite and Toughness, each a fifth of a plain Boid's Power.
  - 0011: its last Consequence (equal-weight Divergence) is answered by ADR 0012.
- [ ] **Step 4: The sprint design doc.** In its Stages list, extend item 3 with "and Species that split along what you can see", and the spec's path.
- [ ] **Step 5: Check and commit.**

Run: `npx vitest run tests/glossary-avoid-words.test.ts && npm run format:check`. Expected: PASS.

```bash
git add GLOSSARY.md docs/adr docs/superpowers/specs/2026-12-27-behaviour-model-design.md src/core/tunables.ts
git commit -m "Glossary and ADR 0012 for Movement and Drives" -- GLOSSARY.md docs/adr docs/superpowers/specs/2026-12-27-behaviour-model-design.md src/core/tunables.ts
```

---

### Task 2: Genome reshape

**Files:**

- Modify:
  - `src/core/genome.ts`, `ratings.ts`, `tunables.ts`, `boids.ts`, `mass.ts`, `steering.ts`, `energy.ts`, all for the `speed` → `sprintSpeed` rename;
  - `src/ui/SpeciesCard.tsx`;
  - `scripts/balance.mts`, `scripts/balanceBar.ts`;
  - every test naming `speedRating` (`grep -rln speedRating src scripts tests`: about 30 files).
- Test: `src/core/genome.test.ts`, `src/core/ratings.test.ts`

**Interfaces:**

- **`TRAIT_NAMES`** in this order. Contiguous sections keep the Species Card's section headings right.

```ts
"sprintRating", "size", "sightRating", "sightShape", "biteRating", "toughnessRating", "staminaRating",
"cruiseSpeed", "hungerThreshold", "alarmResponse", "confidenceResponse",
"herding",
"diet", "smallerAttitude", "similarAttitude", "largerAttitude", "dietAttitude",
"smallFoodAttitude", "richFoodAttitude", "carcassAttitude", "playerAttitude", "thicketAttitude",
```

- **`RATING_NAMES`** = `["sprintRating", "sightRating", "biteRating", "toughnessRating", "staminaRating"]`. `priceOf` already divides `PLAIN_POWER` by the Rating count, so each Rating is a fifth of it and a plain Boid stays at Power 100.
- **In `tunables.ts`:**
  - `PLAIN_PHYSIQUE.speed` → `sprintSpeed`.
  - Add `PLAIN_PHYSIQUE.staminaTicks: 180`: "ticks of sprinting a plain Boid's full Stamina pool lasts, three seconds at normal speed".
  - `RATING_SCALES.speedRating` → `sprintRating`.
  - Add `RATING_SCALES.staminaRating`: `{ atZero: 0.25 × PLAIN, atTen: PLAIN, atTwenty: 3 × PLAIN }` of `staminaTicks`, with a comment relative to the plain pool.
  - `TRAIT_BOUNDS`:
    - `sprintRating` and `staminaRating`: `RATING_BOUNDS`;
    - `cruiseSpeed` and `hungerThreshold`: `{ min: 0, max: 1 }`;
    - `alarmResponse`: `ALARM_RESPONSE_BOUNDS = { min: 0, max: 2 }`;
    - `confidenceResponse`: `CONFIDENCE_RESPONSE_BOUNDS = { min: 0, max: 1 }`. Capped at 1 so Confidence can scale an Attitude to nothing but never flip its sign (Task 6).
  - `DEFAULT_SEED` adds:
    - `sprintRating: 10`, `staminaRating: 10`;
    - `cruiseSpeed: 0.9`, `hungerThreshold: 0.1`, `alarmResponse: 0.2`, `confidenceResponse: 0.1`.

    Comment: near the neutral values, not on them (spec Constraints), so every mechanism is In Play and evolution can move them. `PLAIN_CARNIVORE_SEED` inherits them.
- **`Physique`**: `speed` → `sprintSpeed`, and add `staminaTicks: number`.
- **Buffers:** `PhysiqueCache` and `BoidBuffers` rename `speed` → `sprintSpeed`.
- **Harness:**
  - `EndingAverages.speedRating` → `sprintRating`.
  - The runaway criterion checks `"sprintRating"`, and its label reads "no Runaway size or sprint speed Trait".
  - The default `--traits` list swaps `speedRating` for `sprintRating`, and adds `cruiseSpeed` and `staminaRating`.
  - Comments saying "speed Rating" say "sprint Rating".
- **Species Card:** `TRAIT_DISPLAY` adds a section `"Movement and Drives"`.
  - **Sprint** (renamed from Speed): tooltip "Sprint Rating: N u/s when it sprints".
  - **Stamina** (Physical; rating format): tooltip with the full pool in seconds of sprinting.
  - **Cruise speed**: % of sprint speed; tooltip with its u/s.
  - **Hunger threshold** (%): how hungry before it goes looking for Food, Carcasses or prey.
  - **Alarm response** (2 places): how much Alarm strengthens its flight from Boids and makes it sprint.
  - **Confidence response** (2 places): how much its own Species around it emboldens it towards Boids its size or larger.

  0 ignores in every case.

- [ ] **Step 1: Write the failing tests.**
  - In `ratings.test.ts`:
    - "prices five Ratings, each a fifth of a plain Boid's Power of 100": `physiqueOf(PLAIN_HERBIVORE_SEED).power` is 100 to 9 places. A Seed with only `staminaRating: 0` has Power 80 to 9 places.
    - "gives a deeper Stamina pool for a higher Stamina Rating, a plain Boid's at 10": `physiqueOf` `staminaTicks` at Ratings 0, 10 and 20 rises strictly. Use `ratingOf("staminaRating", q)` to invert.
  - In `genome.test.ts`: "starts a Plain Seed near the neutral value of each new Trait, never on it". For both Plain Seeds:
    - `cruiseSpeed` is in (0.75, 1);
    - `hungerThreshold` is in (0, 0.25);
    - `alarmResponse` is in (0, 0.5);
    - `confidenceResponse` is in (0, 0.25).
- [ ] **Step 2: Run them.** `npx vitest run src/core/ratings.test.ts src/core/genome.test.ts`. Expected: FAIL, since the names don't exist.
- [ ] **Step 3: Implement.**
  - Do the rename by meaning.
  - Tests that set four Ratings to reach a Power (e.g. Power 0) also set `staminaRating`.
  - Tests that read `physiqueOf(...).speed` read `sprintSpeed`.
  - No behaviour reads the new Traits yet.
- [ ] **Step 4: Verify.**
  - `npm run test:fast`, typecheck, lint and format are all green.
  - `grep -rn 'speedRating\|PLAIN_PHYSIQUE.speed\b' src scripts tests` finds nothing.
  - Scenario tests broken by the new jitter draws go to Task 9.
- [ ] **Step 5: Commit**, with the message "Reshape the Genome: sprint and Stamina Ratings, cruise speed and the Drive responses". Add and commit by path, every file touched.

---

### Task 3: Cruise, sprint and Stamina

**Files:**

- Create: `src/core/movement.ts`, `src/core/movement.test.ts`, `src/core/continuity.test.ts`
- Modify:
  - `src/core/boids.ts`, `mass.ts`, `steering.ts`, `energy.ts`, `tick.ts`, `world.ts` (BoidSnapshot), `tunables.ts`;
  - `src/core/turningCircle.test.ts`, `src/core/energy.test.ts`, `src/core/thicket.test.ts`, as the full-speed rule requires.

**Interfaces:**

- Consumes: `cruiseSpeed`, `staminaRating`, `Physique.staminaTicks` and `sprintSpeed` (Task 2).
- **In `tunables.ts`:**

```ts
/** How many times longer a Stamina pool takes to refill, cruising, than it lasts sprinting: so a deeper pool is slower to fill but never worse. */
export const STAMINA_REFILL_MULTIPLE = 3;
/** The share of a full pool a Boid whose Stamina ran dry must refill before it sprints again, so it doesn't flicker between the two, and a tired hunter gives up the chase. */
export const STAMINA_RECOVERED_SHARE = 0.5;
/** The pull from other Boids' Attitudes, chase or flee, that makes a Boid sprint: a third of the plain carnivore's chase, so its chase does and a faint mutated Attitude doesn't. */
export const SPRINT_PULL_LEVEL = 0.1;
```

- **Buffers.** `BoidBuffers` gains:
  - `cruisingSpeed: Float64Array`: World units per tick, `cruiseSpeed × sprintSpeed`, derived;
  - `staminaTicks: Float64Array`: in `PhysiqueCache`, the full pool;
  - `stamina: Float64Array`: ticks of sprinting left, full at birth;
  - `tired: Uint8Array`;
  - `sprinting: Uint8Array`: set by steering each tick.

  Each is grown in `appendBoid` and copied in `keepBoids`.

- **`MassLawCache`:** `maxTurnRadiansPerTick` is replaced by `sprintMaxTurnRadiansPerTick` and `cruiseMaxTurnRadiansPerTick`.
  - `cacheMassLaws(cache, i, size, toughness, sprintSpeed, cruisingSpeed, power)`.
- **`MassLaws`** gains `cruiseMaxTurnRadiansPerTick`.
  - `massLawsOf`'s parameter type adds `"cruiseSpeed"`.
  - `maxTurnRadiansPerTick` and `turningCircleRadius` stay at sprint speed, the widest; say so in their docs. The renderer's circle is unchanged.
- **In `movement.ts`:**

```ts
export interface MovingBoids extends EatingTimes {
  sprintSpeed;
  cruisingSpeed;
  staminaTicks;
  stamina;
  tired;
  sprinting;
  sprintMaxTurnRadiansPerTick;
  cruiseMaxTurnRadiansPerTick;
  count;
}
/** The speed Boid i moves at this tick before Thicket slows it: 0 if its Eating Time held it, else its sprint or cruise speed. Upkeep charges this. */
export function speedMovedOf(boids: MovingBoids, i: number): number;
/** The most Boid i can turn this tick, at the speed it chose. */
export function maxTurnOf(boids: MovingBoids, i: number): number;
/** Whether Boid i has Stamina to sprint: some left, and not tired. */
export function maySprint(boids: MovingBoids, i: number): boolean;
/** Drains a sprinting Boid's pool by one tick, refills any other's by 1 / STAMINA_REFILL_MULTIPLE up to full, marks it tired at empty and rested at STAMINA_RECOVERED_SHARE. */
export function spendStamina(boids: MovingBoids): void;
```

- **When a Boid sprints.** Steering splits the other-Species pull into a chase vector (positive Attitudes) and a flee vector (negative Attitudes). The Boid sprints this tick when all of these hold:
  - it may sprint;
  - it isn't held;
  - either vector's length is at least `SPRINT_PULL_LEVEL`.

  Food, Carcasses, Thicket and the Player never make it sprint.

- **Where speed is read:**
  - `moveBoids` moves `speedMovedOf` × Thicket's fraction.
  - `spendEnergy` charges Upkeep at `speedMovedOf`, before Thicket, as today's rule keeps Upkeep at the speed chosen.
  - `spendStamina` runs in the spending Phase, after `spendEnergy`.
  - The turn clamp uses `maxTurnOf`.
- **`BoidSnapshot`** gains:
  - `sprinting: boolean`;
  - `stamina: number`: the share of a full pool, from 0 to 1.

- [ ] **Step 1: Record the continuity expectation, before changing any code.** Create `continuity.test.ts`: "a Boid with cruise speed 1, Hunger threshold 0 and both Drive responses 0 moves exactly as before this stage".
  - Use a roomy World with a Food Patch.
  - Place 10 herbivores and 3 carnivores of two Species with explicit Genomes: Plain Seeds with the four neutral values.
  - Set Mutation to 0.
  - Advance 300 ticks.
  - Record every Boid's x, y and Energy from the code at the start of this task, and say so in the test's comment.
  - Compare to 6 decimal places. If reordering the Attitude sums into chase and flee alone moves the last bits past that, compare to 4 places and say so in the report.
  - It passes now. Tasks 3–7 must keep it green.
- [ ] **Step 2: Write the failing tests** in `movement.test.ts`, through the seam:
  - **"cruises at its cruise speed when no Boid's Attitude pulls on it".** A lone Boid with `cruiseSpeed: 0.5` and no Food in Sight moves `0.5 × sprintSpeed` per tick, within 1e-9, and `sprinting` is false.
  - **"sprints while chasing another Boid, until its Stamina runs dry, then cruises until it has refilled a share of its pool".**
    - A chaser, with `smallerAttitude: 2` and `biteRating: 0`, keeps a smaller Boid of another Species in Sight. The smaller Boid ignores everything.
    - `sprinting` is true on tick 1.
    - It turns false within `staminaTicks + 1` ticks, read from `physiqueOf`.
    - It stays false while `stamina` < 0.5.
    - `stamina` rises meanwhile.
  - **"never sprints towards Food or Carcasses".** A Boid heading for Food in Sight has `sprinting` false for 30 ticks.
  - **"pays for moving at the speed it moved, so cruising costs less than sprinting".**
    - Two lone Boids differ only in `cruiseSpeed` (0.5 and 1).
    - Run each for 10 ticks at the default movement cost, and again at movement cost 0. The second run gives its living cost.
    - The cruise-1 Boid's moving cost is 4 times the cruise-0.5 Boid's, within 1e-9, as moving costs speed².
  - **"turns tighter while cruising than while sprinting".** Use the `hardestTurn` helper in `turningCircle.test.ts`: fleeing the Player, which never makes it sprint. Its 1-tick turn equals `massLawsOf(genome).cruiseMaxTurnRadiansPerTick`, and is larger at `cruiseSpeed: 0.5` than at 1.
  - **Review Focus 2: "a Boid whose cruise speed is 0 stands still, yet turns, eats the Food it stands on, and sprints after a Boid it chases".**
    - Placed on Food, its Gut fill rises within 20 ticks and its x and y don't change.
    - With a Player ahead that it flees, its heading changes.
    - With a smaller Boid of another Species in Sight that it chases, it moves.
    - Every number in its snapshot is finite.
  - Update `turningCircle.test.ts`'s "is the one the core's exported Mass and Turning Circle say" to compare against `cruiseMaxTurnRadiansPerTick`. Its chase tests give both Boids `cruiseSpeed: 1`.
- [ ] **Step 3: Run them.** `npx vitest run src/core/movement.test.ts src/core/turningCircle.test.ts`. Expected: the new tests fail; continuity passes.
- [ ] **Step 4: Implement** `movement.ts`, the buffers, the cache change, the sprint choice in `steerBoids`, and the readers above. Keep the chase and flee vectors as named locals: Tasks 4–6 scale them.
- [ ] **Step 5: Verify.**
  - `npm run test:fast`, typecheck, lint and format are all green, the continuity test included.
  - Fix full-speed tests by the Global Constraint, and name them.
  - Scenario tests go to Task 9.
- [ ] **Step 6: Commit**, with the message "Give Boids a cruise and a sprint speed, and a Stamina pool". Add and commit by path.

---

### Task 4: Hunger

**Files:**

- Create: `src/core/drives.ts`, `src/core/hunger.test.ts`
- Modify: `src/core/steering.ts`, `src/core/world.ts` (BoidSnapshot), `src/core/tunables.ts`

**Interfaces:**

- Consumes: Task 3's chase vector.
- **In `tunables.ts`:**

```ts
/** How far below its Hunger threshold a Boid's chase Attitudes start to fade in (smoothstep from threshold − this to threshold), so their pull never jumps, and a threshold of 0 never fades a chase. */
export const HUNGER_FADE_WIDTH = 0.2;
```

- **In `drives.ts`:**

```ts
/** Hunger: 1 − (energy + gut) / reproductionEnergyOf(mass), clamped to 0–1. The Gut counts, so a Boid that has just filled it is fed. */
export function hungerOf(energy: number, gut: number, mass: number): number;
/** The share of its chase Attitudes' pull a Boid of this Hunger feels: smoothstep(threshold − HUNGER_FADE_WIDTH, threshold, hunger). */
export function chaseShareOf(hunger: number, hungerThreshold: number): number;
```

- **Steering** multiplies these by `chaseShareOf` before they're summed and before the sprint test:
  - the chase vector;
  - a positive blended Food Attitude's pull;
  - a positive Carcass Attitude's pull.

  Flee pulls, Thicket and the Player are not scaled.

- **`BoidSnapshot`** gains `hunger: number`, from `hungerOf`.

- [ ] **Step 1: Write the failing tests** in `hunger.test.ts`:
  - **"Hunger counts the Energy in the Gut: 0 at the Energy Reproduction needs, 1 with both empty".**
    - After a Boid placed on Food takes a Mouthful, its snapshot `hunger` equals `1 − (energy + gut) / massLawsOf(genome).reproductionEnergy` to 9 places.
    - It is lower than the tick before by about the Mouthful's Energy over the reproduction Energy.
  - **"a fed hunter doesn't go looking for Prey, and a hungry one does".**
    - Two carnivores, each with `hungerThreshold: 0.5` and a smaller Boid ahead in Sight.
    - One has Energy 0.99 × its reproduction Energy, the other 0.2 ×.
    - After 30 ticks the hungry one is nearer its Prey, and the fed one hasn't sprinted.
  - **"a Hunger threshold of 0 never fades a chase".** With `hungerThreshold: 0`, the fed and hungry carnivores end at the same positions, to 9 places.
  - **"a fed grazer standing on Food keeps eating".** With `hungerThreshold: 0.9` and Energy at 0.95 × reproduction, placed on Food, its Gut fill rises.
  - **"a fed hunter that touches Prey still Bites it".** The fed carnivore placed touching its Prey: Bites in the Tallies > 0 after 1 tick.
  - **"Hunger never weakens a flight".** Two herbivores with `dietAttitude: -2` flee a carnivore, one fed and one hungry, with `hungerThreshold: 0.9`. They end at the same positions.
- [ ] **Step 2: Run them.** `npx vitest run src/core/hunger.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Steering reads `reproductionEnergyOf` once per Boid, only for a Boid that has some chase pull this tick.
- [ ] **Step 4: Verify.**
  - `npm run test:fast`, typecheck, lint and format are all green, continuity included.
  - Fix tests of a well-fed chase by the Global Constraint.
  - Scenario tests go to Task 9.
- [ ] **Step 5: Commit**, with the message "Hunger: chases fade in around the Hunger threshold, counting the Gut". Add and commit by path.

---

### Task 5: Alarm

**Files:**

- Create: `src/core/alarm.test.ts`
- Modify:
  - `src/core/drives.ts`, `steering.ts`, `bites.ts` (Bitten flags), `boids.ts`, `world.ts` (BoidSnapshot), `tunables.ts`.

**Interfaces:**

- Consumes: Task 3's flee vector, sprint choice and `maySprint`.
- **In `tunables.ts`:**

```ts
/** Ticks for a Boid's Alarm to halve with nothing to renew it: two seconds at normal speed. */
export const ALARM_HALF_LIFE_TICKS = 120;
/** The share of a fleeing flockmate's Alarm a Boid that sees it takes on. Below 1, so each step through the flock passes on less, and a stampede spreads and then dies out. */
export const ALARM_PASSED_ON_SHARE = 0.6;
/** Alarm × Alarm response at or above which a Boid sprints, if it may. */
export const ALARM_SPRINT_LEVEL = 0.5;
```

- **Buffers.** `BoidBuffers` gains:
  - `alarm: Float64Array`, from 0 to 1, starting at 0;
  - `fleeing: Uint8Array`;
  - `bitten: Uint8Array`.

  Each is grown in `appendBoid` and copied in `keepBoids`. Add scratch buffers for the committed values; they are not copied by `keepBoids`, and say so.

- **`biteBoids`** clears every Boid's `bitten` flag first, even when there are no chasers, and sets it on each Bite's target.
- **In `drives.ts`:**

```ts
/** Alarm after one tick's fade, by ALARM_HALF_LIFE_TICKS. */
export function fadedAlarmOf(alarm: number): number;
```

- **Each tick in steering, for Boid i:**
  - It takes in the most of these, over the own-Species Boids j in its Sight:
    - 1 if `bitten[j]`;
    - `ALARM_PASSED_ON_SHARE × alarm[j]` if `fleeing[j]`.

    All are read at the start of the tick.

  - Its Alarm becomes `max(fadedAlarmOf(alarm[i]), taken in)`.
  - The flee vector is multiplied by `1 + alarmResponse × alarm`.
  - It also sprints when it may and `alarmResponse × alarm ≥ ALARM_SPRINT_LEVEL`.
  - It is **fleeing** when it sprints and either:
    - the scaled flee vector is at least `SPRINT_PULL_LEVEL`; or
    - Alarm made it sprint.
  - The new `alarm` and `fleeing` are committed after the loop.
- **`BoidSnapshot`** gains `alarm: number`.

- [ ] **Step 1: Write the failing tests** in `alarm.test.ts`. A carnivore of another Species, placed touching a herbivore, Bites it on tick 1.
  - **"rises to full in a Boid that sees one of its own Species Bitten".** A watcher with the victim in Sight has `alarm` ≥ 0.99 after tick 2. A watcher out of Sight has 0.
  - **"spreads to a Boid that sees a fleeing flockmate, passing on less at each step".**
    - A, B and C are in a line. B sees A, and C sees only B.
    - All have `alarmResponse: 2`.
    - A sees the Bite.
    - Within 10 ticks, B's peak Alarm < A's, C's peak < B's, and C's peak > 0.
  - **"strengthens flight from other Boids by the Alarm response".**
    - Two alarmed herbivores flee a carnivore with `dietAttitude: -1`: one with `alarmResponse: 2`, one with 0.
    - After 20 ticks the first is farther from it.
    - The response-0 one never sprints from Alarm alone. Show this with a variant with no flee Attitude: `sprinting` stays false.
  - **Review Focus 5: "never sustains itself: a herd alarmed once falls quiet".**
    - 30 herbivores with `alarmResponse: 2` and herding 1, in a roomy World.
    - One is Bitten on tick 1, then the carnivore is removed with `removeBoids` on tick 2.
    - After 20 × `ALARM_HALF_LIFE_TICKS` (read it as 2,400 ticks, and say so in a comment), every `alarm` < 0.01 and none is sprinting.
- [ ] **Step 2: Run them.** `npx vitest run src/core/alarm.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.**
  - `npm run test:fast`, typecheck, lint and format are all green, continuity included.
  - `tickOrder.test.ts` still passes.
  - Scenario tests go to Task 9.
- [ ] **Step 5: Commit**, with the message "Alarm: a Bitten flockmate alarms the Boids that see it, and Alarm spreads through fleeing". Add and commit by path.

---

### Task 6: Confidence

**Files:**

- Create: `src/core/confidence.test.ts`
- Modify: `src/core/drives.ts`, `src/core/attitudes.ts`, `src/core/steering.ts`, `src/core/tunables.ts`

**Interfaces:**

- Consumes: Task 3's chase and flee vectors, scaled by Hunger (Task 4) and Alarm (Task 5).
- **In `tunables.ts`:**

```ts
/** The own-Species Boids in Sight at which Confidence is a half: it is 0 alone and nears 1 in a crowd. At a half, Confidence leaves Attitudes as they are. */
export const CONFIDENCE_HALF_COUNT = 4;
```

- **In `drives.ts`:**

```ts
/** Confidence: flockmatesInSight / (flockmatesInSight + CONFIDENCE_HALF_COUNT). */
export function confidenceOf(flockmatesInSight: number): number;
```

- **In `attitudes.ts`:**

```ts
/** How far Boid `other` falls in `observer`'s similar and larger Size bands, 0 to 1: the blend weights attitudeTowardsBoid gives those two bands. */
export function similarOrLargerShareOf(
  traits: Float64Array,
  observer: number,
  other: number,
): number;
```

- **Steering keeps the pass single.** In the neighbour loop it adds, for each other-Species Boid j with Attitude a and share w, plus the vectors kept so far:
  - `a·w·û` to a chase-by-size vector when a > 0;
  - `a·w·û` to a flee-by-size vector when a < 0.

  After the loop, with `s = confidenceResponse × (2·confidenceOf(seen) − 1)`, the effective vectors are:
  - **chase:** `chaseShare × (chase + s × chaseBySize)`;
  - **flee:** `(1 + alarmResponse × alarm) × (flee − s × fleeBySize)`.

  They feed both the desire and the sprint test. The bound on `confidenceResponse` (at most 1) keeps each factor between 0 and 2, so the sums stay exact. Size bands and Diet Attitude are scaled together.

- [ ] **Step 1: Write the failing tests** in `confidence.test.ts`. Every Boid has herding 0. Flockmates sit behind the chaser in its Sight, beyond `SEPARATION_RANGE`.
  - **"a lone Boid with a high Confidence response chases a Boid its size less than one in a crowd does".** A chaser with `similarAttitude: 1` and `confidenceResponse: 1` closes less distance on a similar-size Prey in 30 ticks alone than with 10 flockmates.
  - **"leaves its chase of a smaller Boid alone, whatever its Confidence".**
    - A lone chaser of a much smaller Prey, with `smallerAttitude: 1` and `confidenceResponse: 1`.
    - It ends at the same position, to 9 places, as one with `confidenceResponse: 0`.
  - **"lets a herd stand its ground: a herbivore that flees carnivores flees a larger one less in a crowd than alone".** `dietAttitude: -2`, `confidenceResponse: 1`, against a larger carnivore.
  - **"ignores Confidence at a response of 0".** A chaser with `confidenceResponse: 0` closes the same distance on its Prey, to 9 places, alone as with 10 flockmates placed as above.
- [ ] **Step 2: Run them.** `npx vitest run src/core/confidence.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.** `npm run test:fast`, typecheck, lint and format are all green, continuity included. Scenario tests go to Task 9.
- [ ] **Step 5: Commit**, with the message "Confidence: own Species in Sight embolden a Boid towards Boids its size or larger". Add and commit by path.

---

### Task 7: Species split along what you can see

**Files:**

- Modify:
  - `src/core/speciation.ts`: the averages and `divergenceOf` go; the split check comes in;
  - `src/core/speciesRegistry.ts`, `tick.ts`, `energy.ts`, `boids.ts` (`foundedSpeciesId` goes), `world.ts`, `environment.ts` (doc), `tunables.ts`, `index.ts`;
  - `src/ui/EnvironmentPanel.tsx` (tooltip).
- Test: `src/core/speciation.test.ts` (rewritten); `src/core/tickOrder.test.ts` (its Divergence test goes)

**Interfaces:**

- **In `tunables.ts`:**

```ts
/** Ticks between split checks: five seconds at normal speed. The check runs in the last Tick of every this many. */
export const SPECIATION_CHECK_TICKS = 300;
/** Passes of two-means grouping per check. Grouping stops early when no Boid changes group. */
export const SPECIATION_GROUPING_PASSES = 8;
/** How many times the spread within the groups, along the line joining their averages, the gap between them must be. Above the ratio a flat single-peaked spread gives when cut in two (√12 ≈ 3.5), so no single-peaked Species of any width passes. */
export const SPECIATION_GAP_MULTIPLE = 4;
/** The fewest Boids a split founds a Species with: this many, or this share of the Species, whichever is more. */
export const FOUNDING_MINIMUM = { boids: 10, share: 0.05 } as const;
/** Ticks after a split before the new Species or its parent is checked again (the Speciation pause): a minute at normal speed. */
export const SPECIATION_PAUSE_TICKS = 3600;
/** Each Trait's weight in Divergence; others weigh 1. The Traits that set a way of life weigh most. */
export const DIVERGENCE_WEIGHTS: Partial<Record<TraitName, number>> = {
  size: 4,
  diet: 4,
  sprintRating: 4,
  cruiseSpeed: 4,
};
```

- **The default Speciation threshold.** `DEFAULT_ENVIRONMENT.speciationThreshold` becomes 0.08. Comment: about the Divergence of two groups a quarter of size's range apart and alike in every other Trait; the retune sets it.
- **`environment.ts`.** Reword the `speciationThreshold` doc as how far apart a Species' two groups must be.
- **`index.ts`** exports `DIVERGENCE_WEIGHTS` and `FOUNDING_MINIMUM`.
- **The split check**, in `speciation.ts`:

```ts
export interface SplitCheck {
  /* buffers kept between checks: a group per Boid index, two group averages, the weighted Trait scales */
  /** Results of the last findSplit, read by the registry. */
  divergence: number;
  distinct: boolean;
  smallerCount: number;
  seedBoid: number;
  /** 1 for a Boid of the checked Species in the smaller group, by Boid index. */
  inSmaller: Uint8Array;
}
export function createSplitCheck(): SplitCheck;
/** Groups Species `speciesId`'s Boids into its two most distinct groups and fills in the results. False when it has fewer than two Boids or a group ends empty. */
export function findSplit(check: SplitCheck, boids: BoidBuffers, speciesId: number): boolean;
```

**The algorithm** (the tests don't pin the details):

- **Coordinates.** Each Trait t of a Boid is scaled to `z_t = sqrt(w_t / W) × (value − min_t) / (max_t − min_t)`, with `W = Σ w_t`. The distance between two points is then the weighted root mean square, from 0 to 1, and equal weights give today's Divergence.
- **Starting points.**
  - A starts at the Boid furthest from the Species' average.
  - B starts at the Boid furthest from A's start.
  - Ties go to the lowest Boid index.
- **Each pass.**
  - Each Boid joins the nearer group's average; ties go to A.
  - The averages are then recomputed.
  - Stop after `SPECIATION_GROUPING_PASSES`, or sooner when no Boid moves.
- **Divergence** is the distance between the two averages.
- **The gap test.**
  - Project every Boid onto the unit line from A's average to B's.
  - The spread within the groups is `sqrt(Σ (projection − own group's projected average)² / N)`.
  - The groups are distinct when Divergence ≥ `SPECIATION_GAP_MULTIPLE` × spread. A spread of 0 with a Divergence above 0 counts as distinct.
- **The smaller group** has fewer Boids; a tie goes to B.
- **`seedBoid`** is its Boid nearest its average, with ties to the lowest index.
- **The registry and the Tick:**

```ts
// TickSpecies becomes:
export interface TickSpecies {
  /** Told of every Child once it is complete, to count it into its parent's Species. */
  readonly born: (child: number) => void;
  readonly died: (speciesId: number) => void;
  /** Runs the split check if one falls due this Tick (ADR 0012). Called last in the Reproduction Phase, after Reproduction. */
  readonly checkForSplits: () => void;
}
// reproduceBoids takes `born: (child: number) => void` in place of `speciate`.
// SpeciesRecord and SpeciesSnapshot gain:
/** How many Boids it was founded with by a split; null for a created Species. */
readonly foundingPopulation: number | null;
```

- **`checkForSplits`.** Due when `(tick + 1) % SPECIATION_CHECK_TICKS === 0`, so `world.advance(300)` from tick 0 runs one check. It visits Species in id order. A Species is skipped when any of these holds:
  - its population is under `2 × FOUNDING_MINIMUM.boids`;
  - it is within `SPECIATION_PAUSE_TICKS` of its last split;
  - the World has `MAX_LIVING_SPECIES` living Species, checked before each split.
- **A split founds a Species** when all of these hold:
  - `findSplit` is true;
  - Divergence > the threshold;
  - the groups are distinct;
  - `smallerCount ≥ max(FOUNDING_MINIMUM.boids, ceil(FOUNDING_MINIMUM.share × population))`.
- **The new Species:**
  - Its Seed is `genomeOf(boids, seedBoid)`.
  - It gets a name and colour as today (`foundingName`, `foundingColour`).
  - It records the parent, `foundedTick` and `foundingPopulation`.
  - Every Boid in the smaller group takes its id.
  - Both Species' populations are recounted, and the living count is updated.
  - Both Species' last split is set to now.
- **Removed:**
  - `averageTraits`;
  - the two-step birth test;
  - `foundedSpeciesId` (buffer, grow, copy);
  - `SpeciesAverages` in `speciation.ts`, with `averageSpeciesTraits` and `divergenceOf`.
- **The Environment Panel's** Speciation threshold hint reads: "How far apart a Species' two most distinct groups must be, as a share of each Trait's range, with size, Diet, sprint and cruise speed counting most, before the smaller becomes a new Species. Lower splits Species more often; 100% never does."

- [ ] **Step 1: Glossary check.** Founding minimum, Speciation pause and the new Divergence and Speciation are in `GLOSSARY.md` (Task 1).
- [ ] **Step 2: Rewrite `speciation.test.ts`.**
  - Its helper places a Species from a list of `{ count, genome }` peaks, every Boid of exact Genome.
  - The World has Mutation 0 and Energy under Reproduction's, so nothing changes for 300 ticks.
  - It gives the Boids a Food Patch where a test runs longer.
  - Size runs from 1 to 15.

  Tests:
  - **Review Focus 1: "never splits a single wide Species, however low the threshold".**
    - 100 Boids with sizes evenly from 1 to 15, at threshold 0.02.
    - After 300 ticks: one Species.
  - **"splits a Species with two peaks along the gap between them, and the smaller group becomes the new Species".**
    - 60 Boids at size 3 and 40 at size 11, at threshold 0.05.
    - After 300 ticks there are two Species.
    - The new one has 40 Boids, all size 11.
    - Its `foundingPopulation` is 40, and `parentSpeciesId` is 0.
    - The parent keeps its name, colour, Seed and 60 Boids.
    - The new Seed is a size-11 Genome.
  - **"weighs the Traits that set a way of life more than the rest".**
    - Two worlds: one split by size peaks 3 and 11, one by `playerAttitude` peaks −4 and 4, 50 and 50 each.
    - Compute each split's weighted Divergence from `DIVERGENCE_WEIGHTS` and `TRAIT_BOUNDS` in a test helper.
    - At a threshold midway between the two, the size split happens and the Player split doesn't. With equal weights the order would reverse; say so in a comment.
  - **Review Focus 3: "founds a Species from a group at exactly the founding minimum, and not one Boid smaller".**
    - 90 + 10 splits, and 91 + 9 doesn't: the `boids` term.
    - 285 + 15 splits, and 286 + 14 doesn't: the `share` term, with 5% of 300 being 15.
    - Compute the counts from `FOUNDING_MINIMUM`.
  - **"pauses Speciation in both Species after a split, then resumes".**
    - Peaks of 40 Boids each at sizes 2, 4 and 13, at threshold 0.03, on a rich Food Patch.
    - After 300 ticks, 2 Species.
    - Through tick 3,600 still 2. Read `SPECIATION_PAUSE_TICKS` as 3,600 in a comment.
    - By tick 4,200 there are 3: the size-2 and size-4 groups split.
  - **Review Focus 4: "never founds a Species past the most living Species, even when two could split at once".**
    - A World with `MAX_LIVING_SPECIES − 1` living Species, two of them two-peaked.
    - After 300 ticks exactly `MAX_LIVING_SPECIES` are living, and the lower-id two-peaked Species is the one that split.
    - A World already at the most has no split.
  - **"replays a split exactly from the same Random Seed".** Two Worlds from the same conditions, with Mutation 0.05 and a Food Patch, after 1,200 ticks have equal `species` lists (name, colour, population) and equal per-Boid `speciesId`.
  - **Keep, adapting their setup to a two-peaked split:**
    - colour related but different;
    - population history starts at the first sample after founding;
    - Lineage Depth carries on;
    - the threshold follows its stamped tick;
    - the threshold stays inside its bounds;
    - "a new Species and its parent Species do not flock together / can Bite one another".
  - **Delete:**
    - the two-step tests;
    - "puts a divergent parent's later Children…";
    - "never splits a Species whose Boids all change together", which test 1 supersedes;
    - `tickOrder.test.ts`'s "Divergence is measured against the living", whose rule is gone.

    Name each in the report.

- [ ] **Step 3: Run them.** `npx vitest run src/core/speciation.test.ts`. Expected: the new tests fail.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Verify.**
  - `npm run test:fast`, typecheck, lint and format are all green, continuity included.
  - `grep -rn 'foundedSpeciesId\|divergenceOf\|averageTraits()' src` finds nothing.
  - Scenario tests go to Task 9.
- [ ] **Step 6: Commit**, with the message "Split Species along their two most distinct groups (ADR 0012)". Add and commit by path.

---

### Task 8: The harness: foundings, new labels, and the pre-retune baseline

**Files:**

- Modify: `scripts/balanceBar.ts`, `scripts/niches.ts`, `scripts/balance.mts`
- Test: `tests/balance-bar.test.ts`, `tests/balance-niches.test.ts`
- Create: `docs/superpowers/baselines/2026-12-29-movement-and-drives.md` (its first section)

**Interfaces:**

- Consumes: `SpeciesSnapshot.foundingPopulation`, `foundedTick`, `populationHistory` and `populationSampleIntervalTicks`, and the BoidSnapshot fields `sprinting`, `alarm` and `hunger`.
- **In `niches.ts`.** `NICHE_RULES` gains the labels below, which the stage-1 rules allow for what didn't exist. Each value is provisional until Step 5.

```ts
/** A hunter or pack hunter averaging a cruise speed below this, and a Stamina Rating below a plain Boid's, is an ambusher. */
ambusherCruiseSpeed: 0.5,
ambusherStaminaRating: 10,
/** A hunter or pack hunter averaging a Stamina Rating above this is an endurance hunter. */
enduranceStaminaRating: 13,
```

- **`Niche`** gains `movement: "ambusher" | "endurance" | null`. `nicheOf`'s averages add `cruiseSpeed` and `staminaRating`. The label is `[size] [herding] [ambusher|endurance] role`, e.g. "large ambusher hunter".
- **In `balanceBar.ts`:**

```ts
// EndingAverages gains: readonly cruiseSpeed: number; readonly staminaRating: number;
export interface FoundingRecord {
  readonly foundedTick: number;
  readonly foundingPopulation: number;
  /** Its population SUCCESS_CRITERIA.foundings.laterTicks after founding; null when the run ended first. */
  readonly populationLater: number | null;
}
// BarRun gains: readonly foundings: readonly FoundingRecord[];
// SUCCESS_CRITERIA gains: foundings: { laterTicks: 7_200, aliveShare: 0.5 },
// SuccessReport gains: readonly foundings: Condition; // verdict "reported"
/** A Species' population at the first sample at or after `foundedTick + laterTicks`, read from its population history, whose last sample is at ⌊endTick / intervalTicks⌋ × intervalTicks; null if there is none. */
export function populationAfter(
  history: readonly number[],
  foundedTick: number,
  intervalTicks: number,
  endTick: number,
  laterTicks: number,
): number | null;
```

- **The `foundings` finding** reads like "4.2 Speciations a run; founding groups median 23, smallest 10; 9 of 14 alive 2 minutes later (64%)". Only judged foundings count. The finding names the Landscape's runs at the default rate.
- **`balance.mts`:**
  - Each founding line prints its founding population and population 2 minutes later.
  - The seed-ending line adds cruise speed and Stamina per Species.
  - Activity measures add:
    - the share of Boid-samples sprinting;
    - the mean Alarm;
    - the share of Boids with a chase Attitude whose Hunger is under their threshold.

- [ ] **Step 1: Write the failing tests.**
  - In `balance-niches.test.ts`:
    - A hunter with average cruise 0.3 and Stamina 8 is labelled "… ambusher hunter".
    - With Stamina 11 it is not.
    - A pack hunter with Stamina 15 is "… endurance pack hunter".
    - A grazer with Stamina 15 has no movement word.
    - Update fixtures with plain `cruiseSpeed: 0.9` and `staminaRating: 10`.
  - In `balance-bar.test.ts`:
    - `populationAfter` reads the right sample: history `[5, 6, 7, 8]`, interval 60, end tick 200 (last sample at 180). Founded at 0 with laterTicks 120 gives 7. Founded at 100 gives null.
    - `foundings` is `"reported"`, and its finding gives the share alive, counting only non-null.
- [ ] **Step 2: Run them.** `npx vitest run tests/`. Expected: FAIL.
- [ ] **Step 3: Implement,** then print everything in `balance.mts`.
- [ ] **Step 4: The pre-retune baseline.**
  - Run in the background, two at a time, saving the outputs under the scratchpad path the controller gives: `npm run balance -- --landscape <name> --seeds 1,2,3,4,5 --rates 0.5,1,2`, for all five Landscapes.
  - This is Task 9's "before".
- [ ] **Step 5: Fix the label cut-offs** against that baseline, as the herding rule was.
  - List every hunter and pack hunter Species at 1×, with its cruise speed and Stamina.
  - Set `ambusherCruiseSpeed` to the lower of 0.5 and the baseline's lowest hunter cruise speed less 0.1, rounded down to 0.05, so no baseline hunter is an ambusher.
  - Set `enduranceStaminaRating` to the higher of 13 and the baseline's highest hunter Stamina plus 1, rounded up to 0.5.
  - Keep `ambusherStaminaRating` at 10, as the spec fixes it.
  - Write the dated comments: "Fixed on 2026-12-29 against the stage 3 baseline; see docs/superpowers/baselines/2026-12-29-movement-and-drives.md".
- [ ] **Step 6: Write the baseline's first section,** "Before the retune". Cover:
  - per Landscape, the gate lines, mean Boids at 0.5×, 1× and 2×, Speciations a run, the foundings line, size endings, carnivores alive, Niche sets and the activity lines;
  - the hunters table and the cut-offs it fixed;
  - the machine (`uname -m`) and the commit.
- [ ] **Step 7: Commit** the code and tests ("Report foundings, and label ambushers and endurance hunters"), then the doc ("Movement and Drives: baseline before the retune"). Add and commit by path.

---

### Task 9: Retune, the baseline, ADR Consequences, and restored tests

**Files:**

- Modify:
  - `src/core/tunables.ts`;
  - every test skipped with `// Task 9:`;
  - `docs/superpowers/baselines/2026-12-29-movement-and-drives.md` (its second section);
  - `docs/adr/0012-*.md` (Consequences), and the amendment notes in 0001, 0003 and 0010 where the retune changed what they say.

**Interfaces:**

- Consumes: everything above. Task 8's baseline is the "before".

- [ ] **Step 1: Retune** until the gate passes on every Landscape: the four stage-gate lines plus crowding. Then aim at the reported criteria:
  - at least half of founded Species alive 2 minutes later;
  - at least 3 of 25 seeds split by size, on at least 2 Landscapes;
  - at least one ambusher or endurance hunter in the 25 seeds;
  - carnivores alive in at least 24 of 25 seeds;
  - Speciations a run no higher than stage 2b's (the churn anti-goal).

  Rules:
  - **May move:**
    - the Plain Seeds' new Traits;
    - `PLAIN_PHYSIQUE.staminaTicks` and `RATING_SCALES.staminaRating`;
    - `STAMINA_REFILL_MULTIPLE`, `STAMINA_RECOVERED_SHARE`, `SPRINT_PULL_LEVEL`;
    - `HUNGER_FADE_WIDTH`, the Alarm tunables, `CONFIDENCE_HALF_COUNT`, the response bounds;
    - `FOUNDING_MINIMUM`, `SPECIATION_GAP_MULTIPLE`, `SPECIATION_PAUSE_TICKS`, `DIVERGENCE_WEIGHTS`, the Speciation threshold;
    - anything else needed.
  - **May not move:**
    - `NICHE_RULES`, the new cut-offs included;
    - the Mass-1 anchors;
    - `SPECIATION_GAP_MULTIPLE` below the flat-spread ratio its comment names. Review Focus 1 must stay true.
  - Keep a log of each change, its reason and its effect.
  - Confirm every candidate on all five Landscapes before committing it.
  - If, after a serious effort, the gate can't pass on some Landscape, report BLOCKED with the evidence. Don't weaken the gate.

- [ ] **Step 2: Restore every `// Task 9:` skip.** Each one is fixed by the retune, or its coarse expectation is changed where the model honestly changed what's reasonable, with the reason in the commit and the report.
- [ ] **Step 3: Write the baseline's second section.**
  - The retune log.
  - Per Landscape: the gate lines, the foundings line, size endings per seed, mean Boids at 0.5×, 1× and 2×, carnivores alive, Runaway size and sprint speed, Power criterion, Niche sets and the new labels.
  - A before-and-after table against stage 2b's baseline and Task 8's, with headline lines:
    - Speciations a run;
    - founding group median;
    - share alive 2 minutes later;
    - seeds that split by size, and on how many Landscapes;
    - ambushers and endurance hunters;
    - carnivores alive;
    - distinct Niche sets;
    - Boids at 1× and 2×.
  - The machine and the commit.
  - Fill in ADR 0012's Consequences honestly, misses included.
- [ ] **Step 4: Verify.**
  - `npm test` (the full suite), typecheck, lint and format are all green.
  - `grep -rn 'it.skip' src tests` finds nothing.
  - Run `npm run dev` and check that:
    - the Species Card shows the new rows and tooltips;
    - a split recolours a group and adds the new Species with its Boids.

    Report what you saw.
- [ ] **Step 5: Commit** the tunables and restored tests, then the docs, by path, with messages that say what moved and why.
