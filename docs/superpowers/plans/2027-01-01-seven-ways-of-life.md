# Seven Ways of Life Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make seven ways of life viable, mostly by taking rules and Traits away, and prove it in the balance harness.

**Architecture:** The harness learns to measure first, so every later task can be checked. Then Traits and rules come out of the core, one group a task, and four simple rules go in. `story` reads the new labels from outside the World, as now. One retune ends the work.

**Tech Stack:** TypeScript, React, PixiJS, Vitest, tsx. No new dependency.

**Spec:** `docs/superpowers/specs/2027-01-01-seven-ways-of-life-design.md`

## Global Constraints

- Read `docs/coding-standards.md`, `GLOSSARY.md` and the spec section your task names first.
- **Glossary first:** a task that adds, changes or removes a term edits `GLOSSARY.md` in the same commit. In code and docs, the spec's "plant eater" and "meat eater" are **herbivore** and **carnivore**.
- The core stays pure and deterministic, and is tested through its seam: create a World, submit actions, advance, read a snapshot. The hot path allocates nothing per tick.
- Every balance number lives in `src/core/tunables.ts`, with a comment saying why. Tests read tunables through `src/core/index.ts` and never copy a number the retune may move.
- Each mechanic has a test that fails when the mechanic is switched off.
- When you remove a Trait or rule, remove everything that served only it: tunables, buffers, Tallies, exports, harness measures, UI rows, Species name words, tests and comments. `grep` for the name must find it only in `docs/`.
- A test that fails because a rule changed is rewritten to the new rule, or deleted if the rule is gone. Never loosen an assertion to pass.
- **No tuning before Task 12.** Use the starting numbers given here.
- Every commit passes `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm run test:fast`. The slow tests (`npm test`) judge balance, so they may fail between Tasks 3 and 11: report which do. They must pass at the end of Task 12.
- Run long harness runs in the background, and never two at once.
- End commit messages with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. **A Seed or placed Boid with Traits its Diet can't use,** such as a herbivore drawn to Carcasses: they are held at 0, and it never eats or swallows meat (Task 4).
2. **A starving Boid that is also Bitten on the Tick its Health runs out** dies once, of one cause, and leaves one Carcass (Task 8).
3. **The heaviest Boid the bounds allow, starved from whole,** still leaves a Carcass worth more than 0 (Task 9).
4. **A pack hunting across a wrapping edge** makes a pack kill (Task 10).
5. **A grazer both fast and large, its two bars near level,** doesn't flip between darter and tank grazer at every reading (Task 11).

## Files

| File                                        | Responsibility                                                     |
| ------------------------------------------- | ------------------------------------------------------------------ |
| `scripts/childRuns.ts` (new)                | Runs harness jobs in child processes, across the cores             |
| `scripts/waysOfLife.ts` (new)               | The seven designed Species, a viability run, and its judgement     |
| `scripts/viability.mts` (new)               | `npm run viability`                                                |
| `scripts/longRun.ts`, `.mts` (new)          | The 30-minute run and its judgement; `npm run long-run`            |
| `src/core/genome.ts`                        | `Diet`, `Traits`, `Genome`, and the Attitudes each Diet holds at 0 |
| `src/core/bites.ts`, `health.ts`            | Who fights, how hard a Bite lands                                  |
| `src/core/drives.ts`                        | When a carnivore has had enough                                    |
| `src/core/energy.ts`, `death.ts`, `mass.ts` | Starving, and what a Carcass is worth                              |
| `src/story/niches.ts`                       | The label rules                                                    |
| `docs/adr/0015`–`0019` (new)                | The decisions this reopens                                         |

---

### Task 1: The viability test

Spec: Success 2 and 4. It reads today's labels until Task 11.

**Files:**

- Create: `scripts/childRuns.ts`, `scripts/waysOfLife.ts`, `scripts/viability.mts`, `docs/superpowers/baselines/2027-01-01-seven-ways-of-life.md`
- Modify: `scripts/balance.mts` (`runInChild`, `runAll` move out), `package.json`, `CLAUDE.md` (Commands), `GLOSSARY.md`
- Test: `tests/ways-of-life.test.ts`

**Interfaces — Produces:**

```ts
// childRuns.ts: one child process per entry, at most availableParallelism() - 1 at once, results in order.
export function runChildren<Result>(
  script: string,
  argLists: readonly (readonly string[])[],
): Promise<Result[]>;

// waysOfLife.ts
export const WAYS_OF_LIFE = [
  "darter",
  "herd grazer",
  "tank grazer",
  "scavenger",
  "swallower",
  "pack hunter",
  "solo hunter",
] as const;
export type WayOfLife = (typeof WAYS_OF_LIFE)[number];
export interface WayDesign {
  readonly seed: Genome;
  /** Whether a Niche is this way of life. */
  readonly fits: (niche: Niche) => boolean;
  /** Worlds needed of 25. */
  readonly needed: number;
}
export const WAY_DESIGNS: Readonly<Record<WayOfLife, WayDesign>>;
export function viabilityConditions(
  landscape: Landscape,
  randomSeed: number,
  way: WayOfLife,
): InitialConditions;
export interface ViabilityRun {
  readonly way: WayOfLife;
  readonly landscape: string;
  readonly seed: number;
  /** The designed Species or one descended from it is alive at the end, with that way's label. */
  readonly viable: boolean;
  readonly lineagePopulation: number;
  readonly lineageLabels: readonly string[];
  /** The fewest Boids at any reading. */
  readonly fewestBoids: number;
}
export function runViability(
  landscape: Landscape,
  randomSeed: number,
  way: WayOfLife,
  ticks: number,
): ViabilityRun;
/** One Condition per way that was run, in WAYS_OF_LIFE order. */
export function judgeViability(runs: readonly ViabilityRun[]): readonly Condition[];
```

**The designs.** Each spreads `PLAIN_HERBIVORE_SEED` (grazers) or `{ ...PLAIN_CARNIVORE_SEED, feedingStyle: 0.95 }` (the rest; Task 3 drops `feedingStyle`). Ratings are sprint, sight, Bite, Toughness. `needed` is 13, or 12 for herd grazer and pack hunter.

| Way         | Ratings       | Size  | Other Traits                                                  | `fits` until Task 11               |
| ----------- | ------------- | ----- | ------------------------------------------------------------- | ---------------------------------- |
| darter      | 13, 11, 6, 7  | 2.8   | similar −1.5, larger −2.5, alarm 1, herding 0.3               | role grazer                        |
| herd grazer | 9, 9, 13, 12  | 5     | herding 2, alarm 0.4, confidence 0.8                          | role grazer and `herding`          |
| tank grazer | 7, 9, 11, 14  | 8     | herding 0.5                                                   | role grazer and `size === "large"` |
| scavenger   | 9, 13, 6, 10  | 4     | carcass 3, smaller 0, similar 0, larger −1                    | role scavenger                     |
| swallower   | 9, 12, 5, 10  | 10    | smaller 1.5, similar 0, larger 0, carcass 0.5                 | role swallower                     |
| pack hunter | 11, 8, 14, 10 | 5     | herding 2.5, confidence 1, smaller 0.5, similar 1, larger 1.5 | role pack hunter                   |
| solo hunter | plain         | plain | none: the Plain Seed                                          | role hunter                        |

- [ ] **Step 1: Write the failing tests**

```ts
it("a designed Species takes the place of the starting Species of its kind, with its count", () => {
  const plain = landscapeConditions(classic, 1).species ?? [];
  const { species = [] } = viabilityConditions(classic, 1, "pack hunter");
  expect(species).toHaveLength(plain.length);
  expect(species.map((s) => s.boidCount)).toEqual(plain.map((s) => s.boidCount));
  expect(species[1]?.seed).toEqual(WAY_DESIGNS["pack hunter"].seed);
  expect(species[0]?.seed).toEqual(plain[0]?.seed);
});
it("tank grazers also get plain grazers beside them, at half their count", () => {
  const counts = viabilityConditions(classic, 1, "tank grazer").species?.map((s) => s.boidCount);
  expect(counts).toEqual([300, 40, 150]);
});
it("every design is at about a plain Boid's Power", () => {
  for (const way of WAYS_OF_LIFE) {
    const { power } = physiqueOf(WAY_DESIGNS[way].seed);
    expect(power).toBeGreaterThan(85);
    expect(power).toBeLessThan(115);
  }
});
// `run` builds a ViabilityRun of `way`; `times(n, run)` repeats it.
it("a way passes at its own line: 13 of 25, or 12 for herd grazers and pack hunters", () => {
  const verdict = (way: WayOfLife, viable: number) =>
    judgeViability([...times(viable, run(way, true)), ...times(25 - viable, run(way, false))])[0]
      ?.verdict;
  expect([verdict("darter", 13), verdict("darter", 12)]).toEqual(["pass", "fail"]);
  expect([verdict("herd grazer", 12), verdict("herd grazer", 11)]).toEqual(["pass", "fail"]);
  expect([verdict("pack hunter", 12), verdict("pack hunter", 11)]).toEqual(["pass", "fail"]);
});
it("a short run ends with the lineage counted and its labels read", () => {
  const result = runViability(classic, 1, "solo hunter", 600);
  expect(result.lineagePopulation).toBeGreaterThan(0);
  expect(result.fewestBoids).toBeGreaterThan(0);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/ways-of-life.test.ts`. Expected: FAIL, no module `waysOfLife`.
- [ ] **Step 3: Implement** `childRuns.ts` and `waysOfLife.ts`. A lineage is the designed Species and every Species whose `parentSpeciesId` chain reaches it. Read the tracker every `STORY_RULES.readingTicks`. With fewer than 25 runs, a way needs `Math.ceil(runs × needed / 25)`.
- [ ] **Step 4: Implement** `viability.mts`. `npm run viability` runs all seven ways on every Landscape and Random Seeds 1–5 for 36,000 ticks. Flags: `--ways`, `--landscape`, `--seeds`, `--ticks`. It prints, per way, the Condition, the count per Landscape, the labels lineages ended with, and the Worlds that emptied or fell below 20 Boids. It exits non-zero on a fail.
- [ ] **Step 5: Glossary.** Add **Way of life** (one of the seven the harness tests, by a designed Species) and **Viable** (the measure in Success 2).
- [ ] **Step 6: Run** the tests, then `npm run balance -- --seeds 1 --rates 1 --ticks 6000`, which must print what it did before the move to `childRuns.ts`.
- [ ] **Step 7: Run** `npm run viability` and write its counts in the baseline file under "Before". Ways are expected to fail.
- [ ] **Step 8: Commit** "Measure whether each way of life is viable".

---

### Task 2: The long run and the new reports

Spec: Success 3 and 4.

**Files:**

- Create: `scripts/longRun.ts`, `scripts/longRun.mts`
- Modify: `scripts/balanceBar.ts`, `scripts/balance.mts`, `package.json`, `CLAUDE.md`, the baseline
- Test: `tests/long-run.test.ts`, `tests/balance-bar.test.ts`

**Interfaces:**

- Consumes: `runChildren` (Task 1).
- Produces:

```ts
// longRun.ts
export const LONG_RUN = {
  ticks: 108_000,
  randomSeeds: [1, 2],
  labelTicks: [36_000, 108_000],
} as const;
export interface LongRun {
  readonly landscape: string;
  readonly seed: number;
  readonly fewestBoids: number;
  readonly labels: readonly { readonly tick: number; readonly labels: readonly string[] }[];
}
export function runLong(landscape: Landscape, randomSeed: number): LongRun;
export function judgeLongRuns(runs: readonly LongRun[]): Condition;
// balanceBar.ts: SpeciesEnding gains `foodShares: Readonly<Record<FoodSource, number>> | null`,
// BarRun gains `deaths: { wounds: number; starvation: number; swallowed: number }` and `kills: { all: number; pack: number }`,
// SuccessReport gains `specialism`, `starvation` and `packKills`, each a reported Condition.
```

- [ ] **Step 1: Write the failing tests**

```ts
it("a long run that touched 0 Boids fails, and is named", () => {
  const judged = judgeLongRuns([longRun("Oasis", 1, 40), longRun("Canyons", 2, 0)]);
  expect(judged.verdict).toBe("fail");
  expect(judged.finding).toContain("Canyons 2");
});
it("specialism is the mean largest food share of living carnivore Species", () => {
  // Two carnivores whose largest shares are 0.9 and 0.5, one grazer at 1, one Extinct carnivore.
  expect(judgeSuccessCriteria(runs, 1, []).specialism.finding).toContain("70%");
});
it("starvation and pack kills are shares of all Deaths and all kills", () => {
  // deaths 30 wounds, 60 starvation, 10 swallowed; kills 40, of them pack 10.
  const report = judgeSuccessCriteria(runs, 1, []);
  expect(report.starvation.finding).toContain("60%");
  expect(report.packKills.finding).toContain("25%");
});
```

- [ ] **Step 2: Run** both test files. Expected: FAIL.
- [ ] **Step 3: Implement.** Count Boids at every reading. `npm run long-run` runs every Landscape on `LONG_RUN.randomSeeds`, one process a run, and prints the Condition and how many Species had each label at both ticks.
- [ ] **Step 4: Run** the tests. Expected: PASS. Run `npm run long-run`, and add its result to "Before".
- [ ] **Step 5: Commit** "Add a 30-minute run and report how specialised carnivores are".

---

### Task 3: Drinking and Feeding style go

Spec: §2, third point.

**Files:**

- Delete: `src/core/drinking.test.ts`
- Modify: `src/core/{genome,bites,boids,death,gut,mass,tallies,tick,tunables,index,speciesNames}.ts`, `src/story/{niches,tracker}.ts`, `src/ui/{SpeciesDetails.tsx,SpeciesCard.tsx,styles.ts}`, `scripts/{balance.mts,balanceBar.ts,waysOfLife.ts}`, `GLOSSARY.md`, ADR 0013
- Create: `docs/adr/0015-a-bite-only-wounds.md`
- Test: `src/core/{bites,foodWeb,tallies,tickOrder}.test.ts`, `src/story/niches.test.ts`

**Interfaces — Produces:** `FoodSource = "food" | "kills" | "carcasses" | "swallows"`; `settleStarvations(boids, carcasses, tallies, species)`, with no `bites`. Gone: `feedingStyle`, `killShareOf`, `drinkShareOf`, `BiteLedger.drink`, `drunkBy`, `drunkByDrinkers`, `drinkKept`, `drunkDry`, the `drinker` role, `drunkShare`.

- [ ] **Step 1: Write the failing test** in `bites.test.ts`. It replaces the Feeding style cases.

```ts
it("a Bite takes Health and no Energy, and puts nothing in the biter's Gut", () => {
  // A plain carnivore touching HARMLESS prey, one tick.
  expect(prey.health).toBeCloseTo(wholeHealth - woundOfOneBite);
  expect(prey.energy).toBeCloseTo(energyOfAnUntouchedTwin);
  expect(biter.gut).toBe(0);
});
```

- [ ] **Step 2: Run it.** Expected: FAIL, since a plain carnivore's Feeding style of 0.6 drinks.
- [ ] **Step 3: Remove** Feeding style and drinking. A Bite's wound is `woundOf(bite, toughness)`.
- [ ] **Step 4: Glossary and ADR.** Remove **Feeding style** and **Drinking**; correct Bite, Swallowing, Diet, Food Web, Niche, Tallies and Death. ADR 0015 supersedes ADR 0013, and says why: drinkers lasted beside hunters in at most 2 of 25 Worlds and needed the most special rules. Mark 0013 "_Superseded by ADR 0015._"
- [ ] **Step 5: Run** `npm run test:fast`, typecheck and lint. Expected: PASS. `grep -rniE "feedingstyle|drink|drunk" src scripts tests` finds nothing.
- [ ] **Step 6: Commit** "Take out drinking and Feeding style".

---

### Task 4: A Boid's Diet is fixed for life

Spec: §1 and §4.

**Files:**

- Modify: `src/core/{genome,boids,attitudes,bites,contacts,eating,food,swallowing,energy,steering,speciation,speciesRegistry,traitStatistics,newcomers,landscapes,lineUps,tunables,world,index,speciesNames}.ts`, `src/story/tracker.ts`, `src/renderer/index.ts`, `src/ui/{SpeciesDetails,EnvironmentPanel}.tsx`, `scripts/{balance.mts,balanceBar.ts,waysOfLife.ts}`, `tests/seamHelpers.ts`, `GLOSSARY.md`, ADRs 0001 and 0003
- Create: `docs/adr/0016-a-boids-diet-is-fixed-for-life.md`, `src/core/diet.test.ts`

**Interfaces — Produces:**

```ts
export type Diet = "herbivore" | "carnivore";
export type Traits = { readonly [Name in TraitName]: number }; // no diet
export type Genome = Traits & { readonly diet: Diet };
export const ATTITUDES_HELD_AT_ZERO: Readonly<Record<Diet, readonly TraitName[]>>;
// herbivore: ["carcassAttitude"]; carnivore: ["smallFoodAttitude", "richFoodAttitude"]
```

- A Species' Diet is its Seed's: `SpeciesSnapshot.seed.diet`. A founded Species and every Child take their parent's. `BoidSnapshot.genome.diet` is its Species'.
- `averageTraits`, `traitSpread` and `SpeciesStory.traits` become `Traits`; `SpeciesStory` gains `diet: Diet`. `EndingAverages.diet` becomes `Diet`. `NewcomerKind` becomes an alias of `Diet`.
- The hot path reads a per-Boid buffer, `carnivore: Uint8Array`, kept with the others in `BoidBuffers`.
- Gone: `diet` from `TRAIT_NAMES`, `DIET_CURVE_EXPONENT`, `foodShareOf`, `carcassShareOf`, `TargetSource.shareOf`, `CARNIVORE_DIET_THRESHOLD`, the harness's generalists.

Rules the tests don't settle alone:

- `attitudeTowardsBoid` adds the whole Diet Attitude when the other is a carnivore, and a herbivore's total is `Math.min(0, total)`.
- `constrainTraits` and Mutation hold `ATTITUDES_HELD_AT_ZERO` at 0, so no Seed, jitter or Child can carry one. They then add no Divergence. The Divergence's scale still counts all Traits, so that one Speciation threshold serves both Diets.
- A placed Boid whose `genome.diet` differs from its Species' throws: "A placed Boid's Diet is its Species'". Many tests place a chasing herbivore: give its Species the carnivore Seed instead.

- [ ] **Step 1: Write the failing tests** in `diet.test.ts`

```ts
it("a herbivore never chases a Boid, whatever its Attitudes", () => {
  // smallerAttitude 5, similarAttitude 5, largerAttitude 5; prey dead ahead to one side; 60 ticks.
  expect(headingWithPreyInSight).toBe(headingAlone);
});
it("a herbivore's pull towards one Cue still weakens its fear of another", () => {
  // dietAttitude -3, with similarAttitude 2 against 0: it turns away from a carnivore less.
  expect(turnAway(2)).toBeGreaterThan(0);
  expect(turnAway(2)).toBeLessThan(turnAway(0));
});
it("a herbivore touching a much smaller Boid doesn't swallow it, and never starts a fight", () => {
  expect(after.tallies.swallows).toBe(0);
  expect(after.tallies.bites).toBe(0);
});
it("a Seed's Attitudes its Diet can't use are held at 0, and stay there through Mutation", () => {
  // Herbivore Seed with carcassAttitude 5, carnivore Seed with both Food Attitudes 5, mutationRate 0.5.
  for (const { genome } of after20Reproductions.boids) {
    if (genome.diet === "herbivore") expect(genome.carcassAttitude).toBe(0);
    else expect([genome.smallFoodAttitude, genome.richFoodAttitude]).toEqual([0, 0]);
  }
});
it("a herbivore given a Carcass Attitude leaves a Carcass it stands on", () => {
  expect(after.tallies.carcassMouthfuls).toBe(0);
});
it("each Diet keeps all the Energy of what it eats", () => {
  expect(grazer.tallies.foodKept).toBe(grazer.tallies.foodTaken);
  expect(scavenger.tallies.carcassKept).toBe(scavenger.tallies.carcassTaken);
});
it("a Child and a founded Species have their parent's Diet", () => {
  for (const { seed, parentSpeciesId } of founded) expect(seed.diet).toBe(dietOf(parentSpeciesId));
});
it("a placed Boid can't have another Diet than its Species'", () => {
  expect(() => createWorld(carnivorePlacedInAHerbivoreSpecies)).toThrow("Diet is its Species'");
});
```

- [ ] **Step 2: Run** `npx vitest run src/core/diet.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the core,** letting the compiler list the readers of `diet`. Seeds say `diet: "herbivore"` and `diet: "carnivore"`.
- [ ] **Step 4: Implement the readers.** The renderer draws a carnivore as Diet 1 and a herbivore as Diet 0 today. The Species Card's Advanced part shows one line, "Diet: herbivore" or "Diet: carnivore", above its Traits, and only the Attitude rows that Diet can use. The Speciation hint in `EnvironmentPanel.tsx` no longer names Diet.
- [ ] **Step 5: Glossary and ADRs.** Diet is a kind, not a Trait; correct Herbivore / Carnivore, Swallowing, Genome, Cue, Divergence and Scavenger. ADR 0016 reopens 0001 (fixed roles) and 0003 (the Diet curve), with the spec's reasons: no Species of 132 crossed over in 10 minutes, and one fixed kind replaces several exceptions. Whom a carnivore hunts still evolves. Add an "_Amended in ADR 0016_" line to 0001 and 0003.
- [ ] **Step 6: Run** `npm run test:fast`, typecheck and lint. Expected: PASS.
- [ ] **Step 7: Commit** "Fix a Boid's Diet for life".

---

### Task 5: Four more Traits go

Spec: §7.

**Files:**

- Modify: `src/core/{genome,ratings,tunables,boids,mass,movement,steering,sight,speciesNames,traitStatistics,index,world}.ts`, `src/story/{bars,niches,tracker}.ts`, `src/renderer/index.ts`, `src/ui/{SpeciesDetails,PhysiqueBars,EnvironmentPanel}.tsx`, `scripts/{balance.mts,balanceBar.ts}`, `tests/seamHelpers.ts`, `GLOSSARY.md`, ADR 0010
- Create: `docs/adr/0017-sixteen-traits-four-of-them-ratings.md`
- Test: `src/core/{genome,ratings,power,player,movement,turningCircle,thicketSight}.test.ts`, `src/story/{bars,niches}.test.ts`

**Interfaces — Produces** in `tunables.ts`, exported from `index.ts`:

```ts
export const SIGHT_CONE_RADIANS = (4 / 3) * Math.PI; // 240 degrees
export const CRUISE_SPEED: Readonly<Record<Diet, number>> = { herbivore: 0.9, carnivore: 0.6 };
export const STAMINA_TICKS = 90;
export const STAMINA_POWER = PLAIN_POWER / 5;
export const PLAYER_ATTITUDE = -2;
```

`RATING_NAMES` is sprint, sight, Bite and Toughness. `BAR_NAMES` loses `"stamina"`. `massLawsOf` takes `Pick<Genome, "size" | "diet" | RatingName>`. The `sightOf(range)` test helper returns only a Sight Rating. Gone: `sightShape`, `cruiseSpeed`, `staminaRating`, `playerAttitude`, the per-Boid cone width and Stamina pool size, and the "ambush" and "endurance" label words with `NicheMovement`.

- [ ] **Step 1: Write the failing tests**

```ts
it("a Genome has sixteen Traits, less Hunger threshold, which Task 7 removes", () => {
  expect(TRAIT_NAMES).toHaveLength(17);
});
it("a plain Boid's Power is 100, a fifth of it charged to every Boid alike", () => {
  expect(physiqueOf(PLAIN_HERBIVORE_SEED).power).toBeCloseTo(100);
  const none = { sprintRating: 0, sightRating: 0, biteRating: 0, toughnessRating: 0 };
  expect(physiqueOf({ ...PLAIN_HERBIVORE_SEED, ...none }).power).toBeCloseTo(STAMINA_POWER);
});
it("a Newcomer's Power is 100 whatever its shape", () => {
  for (const { power } of newcomersOfTwentyRandomSeeds) expect(power).toBeCloseTo(100, 5);
});
it("a carnivore cruises at 0.6 of its Sprint speed and a herbivore at 0.9", () => {
  expect(cruisedPerTick(herbivore) / sprintSpeed).toBeCloseTo(CRUISE_SPEED.herbivore);
  expect(cruisedPerTick(carnivore) / sprintSpeed).toBeCloseTo(CRUISE_SPEED.carnivore);
});
it("a Boid of either Diet flees the Player it sees", () => {
  /* today's default Seed test, once per Diet */
});
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** In `pullTowardsPower` the fixed share can't be scaled, so the exact factor is `((target − STAMINA_POWER) / (power − STAMINA_POWER)) ** (1 / POWER_PRICE_EXPONENT)`, and Ratings all at 0 are left as they are. `priceOf` still charges a Rating of 10 a fifth of `PLAIN_POWER`. Sprinting still drains Stamina and cruising refills it.
- [ ] **Step 4: Fix the tests** that used a cone width: move what they watch inside 240°. `hardestTurn` used a Player Attitude of −5: have it flee a carnivore of another Species beside it, with a Diet Attitude of −5.
- [ ] **Step 5: Glossary and ADR.** Remove **Sight shape**, and the Stamina Rating and Cruise speed as Traits. Correct Cruise speed, Stamina, Rating, Power, Player, Sight, Standout (five bars), Balance Bar and Niche. ADR 0017 amends 0010, and records the trial: three of these cuts took Worlds with carnivores alive from 50 to 45 of 50, for the retune to win back.
- [ ] **Step 6: Run** `npm run test:fast`, typecheck and lint. Expected: PASS. Open the app with `npm run dev -- --port 5199`, check that a Species Card shows five bars, then stop that server only. The user's own server is on port 5173.
- [ ] **Step 7: Commit** "Take out four Traits that did little".

---

### Task 6: A weaker Bite back, and less hold on the small

Spec: §2, first two points.

**Files:**

- Modify: `src/core/{bites,health,tunables,index}.ts`, `GLOSSARY.md`, ADR 0006
- Create: `docs/adr/0018-fights-favour-the-hunter-and-starving-takes-health.md`
- Test: `src/core/bites.test.ts`

**Interfaces — Produces:**

```ts
export const BITE_BACK_SHARE = 0.75;
/** A Bite lands in full up to `fullTo` times its target's Mass, and not at all from `noneFrom`. */
export const BITE_SIZE_FADE = { fullTo: 3, noneFrom: 5 } as const;
// health.ts
export function biteSizeShareOf(biterMass: number, targetMass: number): number;
// 1 - smoothstep(ln fullTo, ln noneFrom, ln(biterMass / targetMass))
```

A Boid hunts the one it touches when it is a carnivore and its Attitude towards that Boid is above 0. A hunting Boid Bites in full, and one that isn't Bites back at `BITE_BACK_SHARE`. Both are then scaled by `biteSizeShareOf`. A Bite scaled to 0 isn't made: no flag, no Alarm, no Eating Time ended.

- [ ] **Step 1: Write the failing tests.** `woundsIn(pair)` is `tallies.wounds` after one tick of two Boids touching. HARMLESS (Bite Rating 0) silences one side. Toughness Rating 0 on both, so Mass goes as size squared. Carcass Attitude 0, so nothing is swallowed.

```ts
it("a Bite back lands at BITE_BACK_SHARE of a hunting Bite", () => {
  expect(woundsIn(preyBitesBack) / woundsIn(hunterBites)).toBeCloseTo(BITE_BACK_SHARE);
});
it("two carnivores hunting each other both Bite in full", () => {
  expect(woundsIn(bothHunting)).toBeCloseTo(2 * woundsIn(oneHuntingHarmless));
});
it("a Bite fades on a Boid far smaller than the biter, hunting or Biting back", () => {
  const { fullTo, noneFrom } = BITE_SIZE_FADE;
  const share = (ratio: number) => woundsIn(biterHeavierBy(ratio)) / woundsIn(biterHeavierBy(1));
  expect(share(fullTo)).toBeCloseTo(1);
  expect(share(Math.sqrt(fullTo * noneFrom))).toBeCloseTo(0.5);
  expect(share(noneFrom)).toBeCloseTo(0);
  // The same three, for a heavy herbivore Biting back at a light hunter.
});
it("a Boid far heavier than its biter is still Bitten in full", () => {
  expect(woundsIn(targetHeavierBy(4))).toBeCloseTo(woundsIn(targetHeavierBy(1)));
});
```

- [ ] **Step 2: Run** `npx vitest run src/core/bites.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Keep the pairs' order from changing who wins.
- [ ] **Step 4: Glossary and ADR.** Correct **Bite**. ADR 0018 amends 0006. Its first part is the Bite back: at full strength neither packs nor lone hunters lived on tough herds; at 0.75 packs lived in 14 of 25 Worlds and lone hunters in 4. Tasks 8 and 9 add its other parts.
- [ ] **Step 5: Run** `npm run test:fast`, typecheck and lint. Expected: PASS. **Commit** "Weaken Bites back, and Bites on far smaller Boids".

---

### Task 7: Enough is enough

Spec: §3.

**Files:**

- Modify: `src/core/{drives,steering,bites,genome,tunables,speciesNames,index}.ts`, `src/ui/SpeciesDetails.tsx`, `scripts/balance.mts`, `GLOSSARY.md`
- Test: `src/core/{hunger,genome}.test.ts`

**Interfaces — Produces:** `hasHadEnough(boids: HungerBoids, i: number): boolean` in `drives.ts`, core-internal: Sated, or Hunger 0. Hunger 0 means its Energy **and Gut together** hold what Reproduction needs, as in the trials (the spec says only "the Energy to reproduce"). `HungerBoids` is the buffers it reads. Gone: `hungerThreshold`, `HUNGER_FADE_WIDTH`, `chaseShareOf`.

- [ ] **Step 1: Write the failing tests** in `hunger.test.ts`, replacing the Hunger threshold cases. Run each of the first three for a Sated carnivore, and for one with the Energy to reproduce still in Gestation.

```ts
it("a carnivore that has had enough heads for neither Prey nor a Carcass", () => {
  expect(headingWithPreyInSight).toBe(headingAlone);
  expect(headingWithCarcassInSight).toBe(headingAlone);
});
it("its touch starts no fight", () => expect(after.tallies.bites).toBe(0));
it("it still Bites back at a carnivore hunting it", () => {
  expect(hunter.health).toBeLessThan(hunterWholeHealth);
});
it("with room in its Gut, it still eats a Carcass and swallows a small Boid it touches", () => {
  expect(onCarcass.tallies.carcassMouthfuls).toBeGreaterThan(0);
  expect(onSmallBoid.tallies.swallows).toBe(1);
});
it("a hungry carnivore hunts, and a fed grazer still heads for Food", () => {
  expect(hungryTurnTowardsPrey).toBeGreaterThan(0);
  expect(fedGrazerTurnTowardsFood).toBeGreaterThan(0);
});
it("a Genome has sixteen Traits", () => expect(TRAIT_NAMES).toHaveLength(16)); // genome.test.ts
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** In steering, a carnivore that has had enough feels none of its chase pulls. In Biting, it isn't hunting, so Task 6's rule makes it Bite back. Food and Swallowing don't ask. The harness's "fed past threshold" measure becomes the share of carnivores that have had enough.
- [ ] **Step 4: Glossary.** Remove **Hunger threshold**. Correct **Hunger** and **Drive**: Hunger no longer fades a chase, but at 0 a carnivore stops hunting.
- [ ] **Step 5: Run** `npm run test:fast`, typecheck and lint. Expected: PASS. **Commit** "Stop carnivores hunting once they have had enough".

---

### Task 8: A starving Boid weakens before it dies

Spec: §5.

**Files:**

- Modify: `src/core/{energy,health,death,mass,boids,movement,swallowing,tick,tunables,index,world}.ts`, `GLOSSARY.md`, ADR 0018
- Test: `src/core/{energy,tickOrder,swallowing}.test.ts`

**Interfaces — Produces:**

```ts
export const STARVING_ENERGY_PER_HEALTH = 0.5;
// BoidBuffers gains `burnt: Float64Array`: the Energy each got by burning Health and hasn't healed back. 0 at birth.
export function worthAtDeathOf(
  mass: number,
  energyLeft: number,
  gut: number,
  burnt: number,
): number;
// mass * CARCASS_ENERGY_PER_MASS - burnt + gut + energyLeft, its meat never below 0
```

When Upkeep takes more than a Boid has, its Energy is 0 and the rest is paid by burning Health, never more than it has left. Healing `h` Health lowers `burnt` by `h × STARVING_ENERGY_PER_HEALTH`, to 0 at least. A Boid dies of starvation when this brings its Health to 0. Wounds are settled earlier in the Tick, so they come first.

- [ ] **Step 1: Write the failing tests**

```ts
it("a Boid with no Energy pays its Upkeep from its Health", () => {
  // Two cruising twins for one tick, one placed with Energy 0.
  expect(starving.energy).toBe(0);
  expect(wholeHealth - starving.health).toBeCloseTo(
    energyItsTwinSpent / STARVING_ENERGY_PER_HEALTH,
  );
});
it("it neither sprints nor heals until it has Energy again", () => {
  expect(starvingAndChased.sprinting).toBe(false);
  expect(healthByTick).toEqual([...healthByTick].sort((a, b) => b - a));
});
it("it dies of starvation at Health 0, its Carcass short by what it burnt", () => {
  expect(after.tallies.starvations).toBe(1);
  const { mass, maxHealth } = massLawsOf(genome);
  expect(after.carcasses[0]?.energyAtDeath).toBeCloseTo(
    mass * CARCASS_ENERGY_PER_MASS - maxHealth * STARVING_ENERGY_PER_HEALTH,
  );
});
it("a Boid that starved, ate and healed whole leaves a whole Carcass", () => {
  expect(carcassOfTheRecovered).toBeCloseTo(carcassOfOneThatNeverStarved);
});
it("a starving Boid swallowed is worth what its Carcass would have been", () => {
  // swallowing.test.ts: placed with Energy 0 and an empty Gut, and swallowed after it has burnt some Health
  const burnt = healthBurnt * STARVING_ENERGY_PER_HEALTH;
  expect(after.tallies.swallowTaken).toBeCloseTo(mass * CARCASS_ENERGY_PER_MASS - burnt);
});
it("Bitten and starving on the Tick its Health runs out, it dies once and leaves one Carcass", () => {
  expect(after.tallies.kills + after.tallies.starvations).toBe(1);
  expect(after.carcasses).toHaveLength(1);
});
```

- [ ] **Step 2: Run them.** Expected: FAIL: today it dies at once.
- [ ] **Step 3: Implement.** Rewrite the tests that say a Boid dies when its Energy runs out, and the comments on `BoidPlacement.energy`, `DeathCause` and `Tallies.starvations`.
- [ ] **Step 4: Glossary and ADR.** Correct **Health**, **Death**, **Carcass**, **Energy** and **Upkeep**. Add the second part to ADR 0018: Energy and Health were kept apart so that a hungry Boid wasn't easy to kill; now a starving one is, on purpose.
- [ ] **Step 5: Run** `npm run test:fast`, typecheck and lint. Expected: PASS. **Commit** "Let a starving Boid burn its Health before it dies".

---

### Task 9: Hunting pays

Spec: §6.

**Files:**

- Modify: `src/core/{tunables,mass,index}.ts`, `GLOSSARY.md`, ADR 0018
- Test: `src/core/{mass,bites,carcasses}.test.ts`

**Interfaces — Produces:** `HEALTH_PER_MASS = 15`, `HEALTH_MASS_EXPONENT = 1.6` (new), `CARCASS_ENERGY_PER_MASS = 55`, `DEFAULT_ENVIRONMENT.carcassFadeTicks = 2700`. `maxHealthOf(mass)` is `HEALTH_PER_MASS * mass ** HEALTH_MASS_EXPONENT`.

- [ ] **Step 1: Write the failing tests**

```ts
it("a heavier Boid has more Health for its Mass", () => {
  const [light, heavy] = [massLawsOf(small), massLawsOf(big)];
  expect(heavy.maxHealth / light.maxHealth).toBeCloseTo(
    (heavy.mass / light.mass) ** HEALTH_MASS_EXPONENT,
  );
});
it("the heaviest Boid the bounds allow, starved from whole, still leaves a Carcass", () => {
  // size and Toughness Rating at their upper TRAIT_BOUNDS, Energy 0, until it starves
  expect(after.carcasses[0]?.energyAtDeath).toBeGreaterThan(0);
});
it("Carcasses fade within 30 to 60 seconds by default", () => {
  expect(carcassFadeTicks).toBeGreaterThanOrEqual(1800);
  expect(carcassFadeTicks).toBeLessThanOrEqual(3600);
});
```

- [ ] **Step 2: Run them.** Expected: the first and third FAIL. The second passes, and guards the retune.
- [ ] **Step 3: Implement.** Maximum Health is now a power of Mass read every tick, so cache it per Boid with the other laws (`MassLawCache`). Healing still costs `HEALING_ENERGY_PER_HEALTH`.
- [ ] **Step 4: Glossary and ADR.** Correct **Health**, **Mass** and **Carcass**. Add the third part to ADR 0018: Health outgrows Mass, so size protects.
- [ ] **Step 5: Run** `npm run test:fast`, typecheck and lint. Expected: PASS.
- [ ] **Step 6: Commit** "Make hunting pay".

---

### Task 10: A kill is a pack kill when the pack is there

Spec: §8, pack kill.

**Files:**

- Modify: `src/core/{death,swallowing,tallies,tick,tunables,index}.ts`, `GLOSSARY.md`
- Test: `src/core/foodWeb.test.ts`

**Interfaces — Produces:**

```ts
export const PACK_KILL_RANGE = 25; // World units
/** Boids of Species `speciesId` within PACK_KILL_RANGE of (x, y). */
function packAt(
  grid: NeighbourGrid,
  boids: BoidBuffers,
  bounds: WorldBounds,
  x: number,
  y: number,
  speciesId: number,
): number;
```

`tallyKill`'s last parameter becomes `packSize`, and a kill is a pack kill at 2 or more. Both kills by Bites and Swallows count by it. `findContacts` has already filed this Tick's positions in the contact grid, and the dead are removed only after they are tallied, so read that grid. Which Species made a kill is decided as now.

- [ ] **Step 1: Write the failing tests**

```ts
it("a kill with one of the killer's Species near the prey is a pack kill, though only the killer Bit", () => {
  expect(meatWithFlockmateAt(PACK_KILL_RANGE - 1).packKills).toBe(1);
});
it("with that flockmate further off it is a lone kill", () => {
  expect(meatWithFlockmateAt(PACK_KILL_RANGE + 1)).toMatchObject({ kills: 1, packKills: 0 });
});
it("a Boid of a third Species near the prey makes no pack", () => expect(meat.packKills).toBe(0));
it("a Swallow counts by the same rule", () => {
  expect([swallowWithFlockmate.packKills, swallowAlone.packKills]).toEqual([1, 0]);
});
it("the pack counts across a wrapping edge", () => {
  // prey at x = 2, flockmate at x = width - 10, wraparound on
  expect(meat.packKills).toBe(1);
});
```

- [ ] **Step 2: Run** `npx vitest run src/core/foodWeb.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Correct the comments on `packKills`.
- [ ] **Step 4: Glossary.** Add **Pack kill**; correct **Tallies**.
- [ ] **Step 5: Run** `npm run test:fast`, typecheck and lint. Expected: PASS. **Commit** "Count a kill as the pack's when the pack is there".

---

### Task 11: Seven labels, and the Balance Bar

Spec: §8 and Success 1.

**Files:**

- Modify: `src/story/{niches,tracker,bars,index}.ts`, `scripts/{balanceBar.ts,balance.mts,waysOfLife.ts}`, `src/ui/SpeciesCard.tsx` if it reads a role, `GLOSSARY.md`, ADR 0014
- Create: `docs/adr/0019-labels-tell-the-grazers-apart.md`
- Test: `src/story/{niches,tracker,bars}.test.ts`, `tests/{balance-bar,ways-of-life}.test.ts`

**Interfaces — Produces:**

```ts
export const NICHE_ROLES = [
  "herd grazer",
  "darter",
  "tank grazer",
  "grazer",
  "solo hunter",
  "pack hunter",
  "scavenger",
  "swallower",
] as const;
export interface NicheAverages {
  readonly mass: number;
  readonly closeness: number;
  readonly bars: Bars;
}
// NICHE_RULES.packShare becomes 0.45. STANDOUT_RULES is exported from bars.ts for its `strength`, 12.5.
```

The label is `[size] [herding] role`. A grazer role never carries "herding", and a tank grazer never carries a size word. So "small darter" and "large herding scavenger" exist, and "large tank grazer" doesn't.

Holding, as today (`NICHE_RULES`): each cut-off is judged through `heldCutOff` by whether the held Niche is that role. When a Species is both darter and tank, a held one of the two stays until the other's bar is more than `1 + holdShare` times its own. At a first reading the higher bar wins, and darter wins a tie. A tank's bar is the higher of size and Toughness.

- [ ] **Step 1: Write the failing tests.** `grazing(bars, closeness = 0, held = null)` is the role of a Species that kept only Food; bars it isn't given are 10.

```ts
it("names a grazer by the first that fits: herd, darter, tank, grazer", () => {
  expect(grazing({ speed: 13, toughness: 13 }, NICHE_RULES.herdingCloseness)).toBe("herd grazer");
  expect(grazing({ speed: 12.5 })).toBe("darter");
  expect(grazing({ size: 12.5 })).toBe("tank grazer");
  expect(grazing({ toughness: 12.5 })).toBe("tank grazer");
  expect(grazing({ speed: 12.4, size: 12.4 })).toBe("grazer");
});
it("both darter and tank: the higher bar, and darter on a tie", () => {
  expect(grazing({ speed: 13, size: 15 })).toBe("tank grazer");
  expect(grazing({ speed: 15, size: 13 })).toBe("darter");
  expect(grazing({ speed: 14, toughness: 14 })).toBe("darter");
});
it("one with both bars near level keeps the label it has", () => {
  const tank = nicheGrazing({ speed: 14, size: 14.2 });
  expect(grazing({ speed: 14.4, size: 14.2 }, 0, tank)).toBe("tank grazer");
  expect(grazing({ speed: 16, size: 14.2 }, 0, tank)).toBe("darter");
});
it("45% of its kills with its pack make a pack hunter, and fewer a solo hunter", () => {
  expect(hunting({ kills: 20, packKills: 9 })).toBe("pack hunter");
  expect(hunting({ kills: 20, packKills: 8 })).toBe("solo hunter");
});
it("drops the word its role already says", () => {
  expect(labelOf(heavyTank)).toBe("tank grazer");
  expect(labelOf(heavyHerd)).toBe("large herd grazer");
  expect(labelOf(heavyHerdingScavenger)).toBe("large herding scavenger");
});
// balance-bar.test.ts
it("three Species in different Niches must include a carnivore", () => {
  expect(nichesVerdict(["darter", "herd grazer", "tank grazer"])).toBe("fail");
  expect(nichesVerdict(["darter", "herd grazer", "scavenger"])).toBe("pass");
});
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** In `waysOfLife.ts`, drop `fits`: a run is viable when a living Species of the lineage has `niche.role === way`.
- [ ] **Step 4: Glossary and ADR.** Add **Herd grazer**, **Darter**, **Tank grazer** and **Solo hunter**; correct **Niche** and **Balance Bar**. ADR 0019 amends 0014: bars and labels share one line, herding comes first because evolution works against it, and the 45% comes from 23 of 25 pack Species passing it against 2 of 25 plain hunters.
- [ ] **Step 5: Run** `npm run test:fast`, typecheck and lint. Expected: PASS. **Commit** "Tell the grazers apart, and solo hunters from packs".
- [ ] **Step 6: Run** `npm run viability` in the background and add the counts to the baseline as "All the rules, before the retune", beside the spec's trial counts. A count far below its trial count may mean a bug in Tasks 3–11: look for one before going on. Commit the baseline.

---

### Task 12: The retune

Spec: Success, and "What the retune may move". This is judgement and long runs, not new rules.

**Files:**

- Modify: `src/core/tunables.ts`, the baseline, ADRs 0015–0019 where a number moved, `src/core/defaultWorld.test.ts` and `*.scenario.test.ts` only where a rule they describe is gone

**What may move,** each with its reason in its comment:

| Lever                                                                                              | Range       |
| -------------------------------------------------------------------------------------------------- | ----------- |
| `STARVING_ENERGY_PER_HEALTH`, `HEALTH_PER_MASS`, `HEALTH_MASS_EXPONENT`, `CARCASS_ENERGY_PER_MASS` | free        |
| `BITE_BACK_SHARE`                                                                                  | 0.5 to 1    |
| `BITE_SIZE_FADE`, `CRUISE_SPEED`, Food amounts, `speciationThreshold`                              | free        |
| `carcassFadeTicks`                                                                                 | 1,800–3,600 |

**What may not move:** the Diets, the list of Traits, the label rules, the pack kill rule, `SWALLOW_MASS_RATIO`, the viability targets, and the designed Species.

- [ ] **Step 1: Measure.** Run `npm run viability`, `npm run long-run`, and `npm run balance -- --landscape <name>` for each of the five. Record every result in the baseline.
- [ ] **Step 2: Tune on Random Seeds 1–5.** Take the first targets in order: herd grazers, packs in Archipelago, carnivores' survival. Change one lever at a time, and try it first on the ways and Landscapes that fail. Write each trial in the baseline: the lever, its value, what it did, kept or not. A change of 4 or less in a count of 25 is within chance, so don't keep a lever for it alone.
- [ ] **Step 3: Pass the three gates together,** with one set of numbers:
  - the Balance Bar says PASS overall on all 5 Landscapes;
  - `npm run viability` passes all seven ways;
  - `npm run long-run` passes.
- [ ] **Step 4: If a gate can't be met** once each lever that could bear on it has been tried, stop. Report the counts, what was tried and the choices, for the user to decide. Don't touch what may not move.
- [ ] **Step 5: Confirm once.** Run `npm run viability -- --seeds 6,7,8,9,10`. Report it beside Random Seeds 1–5, whatever it says, and don't tune to it.
- [ ] **Step 6: Check the speed.** Time 600 ticks of a World of 2,000 Boids on `main` and on this branch, three times each. Report both; more than 10% slower needs a fix.
- [ ] **Step 7: Write the baseline's summary:** the gates, the Random Seeds 6–10 counts, Worlds under 20 Boids or emptied, labels evolved unaided at 10 and 30 minutes, and, against today, the largest food source (54%), starvation (72% of Deaths) and pack kills.
- [ ] **Step 8: Run** `npm test`, typecheck, lint and `npm run format:check`. Expected: all PASS.
- [ ] **Step 9: Commit** "Retune for seven ways of life".

The branch then goes up as one PR, which the user merges.
