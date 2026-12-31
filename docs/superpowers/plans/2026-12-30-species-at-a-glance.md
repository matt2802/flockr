# Species at a Glance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show a Species' Niche, strengths, food and hunters at a glance, from label rules the UI and the balance harness share, and give Species distinctive names.

**Architecture:** A new pure module, `src/story`, reads World snapshots from outside the sim. Its tracker takes a reading every 300 ticks over a 7,200-tick window and answers for each Species. The harness and the UI each feed one tracker per World. The core changes only in how it names Species.

**Tech Stack:** TypeScript, React, PixiJS, Vitest. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-30-species-at-a-glance-design.md`

## Global Constraints

- Read `docs/coding-standards.md` and `GLOSSARY.md` first. Never use a word a Glossary term lists under _Avoid_ ("stat" for a Rating is one).
- The core never imports `story`, and stays pure and deterministic (ADR 0002).
- The same Random Seed gives the same run as before this work: only names change, and choosing one draws nothing from the World's random generator.
- `story` is pure and counts time in ticks. It imports only from `../core`.
- No change to how Boids behave, or to a balance tunable.
- No new runtime or dev dependency.
- Every commit passes `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm run test:fast`.
- End commit messages with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. **A Species the user has created but not Spawned** has no Boids, averages or reading: its card shows its Seed's bars and "Nothing yet", and doesn't crash (Task 7).
2. **A Species founded between two readings** is labelled at the next snapshot, not up to five seconds later (Task 3).
3. **A hunter that has gone Extinct** within the window isn't listed under "Hunted by" for a living Species (Task 3).
4. **An Extinct Species that is Spawned again** goes back to live readings (Task 3).
5. **Groups that differ only in Traits with no word** still get a unique name (Task 1).

## Files

| File                                             | Responsibility                                         |
| ------------------------------------------------ | ------------------------------------------------------ |
| `src/core/speciesNames.ts` (new)                 | The Trait words, and choosing a founded Species' name  |
| `src/story/index.ts` (new)                       | The module's one public entry point                    |
| `src/story/niches.ts` (from `scripts/niches.ts`) | The label rules and the recent Food Web                |
| `src/story/closeness.ts` (new)                   | How closely each Species' Boids keep together          |
| `src/story/bars.ts` (new)                        | The six bars and their standouts                       |
| `src/story/tracker.ts` (new)                     | Readings over the window, and each Species' story      |
| `src/ui/SpeciesCard.tsx`                         | The at-a-glance card                                   |
| `src/ui/PhysiqueBars.tsx` (new)                  | The words and six bars, which the Boid card will reuse |
| `src/ui/SpeciesDetails.tsx` (new)                | Today's Trait table and rows, shown under Advanced     |

---

### Task 1: Distinctive names

**Files:**

- Create: `src/core/speciesNames.ts`
- Modify: `src/core/speciation.ts`, `src/core/speciesRegistry.ts`, `src/core/tunables.ts` (`CORAL`, `BLUE`, `SPECIES_PALETTE`), `GLOSSARY.md`, `docs/adr/0009-worlds-and-newcomers-start-from-plain-seeds.md`
- Test: `src/core/speciation.test.ts`, and any test that asserts a palette name

**Interfaces:**

- Produces: `foundingName(rootName: string, difference: ArrayLike<number>, isTaken: (name: string) => boolean): string` in `speciesNames.ts`, core-internal. `difference` is indexed by `TRAIT_INDEX`: the founded group's average less the staying group's, in the split check's weighted coordinates.
- Produces: `SplitCheck.difference: Float64Array`, filled by `findSplit`.

- [ ] **Step 1: Write the failing tests** in `speciation.test.ts`, through the seam. In the existing "splits a Species with two peaks" test, expect `name: "Great Coral"` in place of `"Coral II"`. Add, using the file's `worldOf` and `speciesOf` helpers:

```ts
const namesAfterACheck = (boids: BoidPlacement[]) => {
  const world = worldOf(boids, 0.01);
  world.advance(SPECIATION_CHECK_TICKS);
  return world.snapshot().species.map(({ name }) => name);
};

it("names a founded Species for what set it apart, and which way", () => {
  // 60 Boids stay; the 40 that differ are founded.
  expect(foundedName({ size: 4 }, { size: 2 })).toBe("Little Coral");
  expect(foundedName({ sprintRating: 6 }, { sprintRating: 16 })).toBe("Swift Coral");
  expect(foundedName({ sprintRating: 16 }, { sprintRating: 6 })).toBe("Plodding Coral");
});

it("passes over a taken name for the Trait that differs next most", () => {
  // A second Species, with no Boids, is already called "Swift Coral".
  // The groups differ most in sprint, then in Bite.
  expect(foundedNameBeside("Swift Coral")).toBe("Fierce Coral");
});

it("numbers a founded Species when no worded Trait sets it apart", () => {
  expect(foundedName({ playerAttitude: -4 }, { playerAttitude: 4 })).toBe("Coral II");
});

it("numbers the first choice when every word is taken", () => {
  // Differs only in sprint, with "Swift Coral" taken.
  expect(foundedNameBeside("Swift Coral", { sprintOnly: true })).toBe("Swift Coral II");
});
```

Write `foundedName` and `foundedNameBeside` as local helpers over `namesAfterACheck`. Where Divergence is too small to split at a threshold of 0.01, widen the difference, not the threshold.

- [ ] **Step 2: Run** `npx vitest run src/core/speciation.test.ts`. Expected: the new tests FAIL with names such as "Coral II".

- [ ] **Step 3: Implement.** Move `foundingName` and its numerals out of `speciation.ts`. Rank Traits by the size of `difference`, ties to the lower `TRAIT_INDEX`, skipping Traits with no word or no difference. Take the first untaken `${word} ${rootName}`. If all are taken, number the first choice from II; with no worded Trait, number `rootName`. The words, as `[higher, lower]`:

```ts
const TRAIT_WORDS: Partial<Record<TraitName, readonly [higher: string, lower: string]>> = {
  sprintRating: ["Swift", "Plodding"],
  size: ["Great", "Little"],
  sightRating: ["Keen-eyed", "Dim-eyed"],
  sightShape: ["Wide-eyed", "Far-eyed"],
  biteRating: ["Fierce", "Gentle"],
  toughnessRating: ["Stout", "Slight"],
  staminaRating: ["Tireless", "Weary"],
  cruiseSpeed: ["Restless", "Lurking"],
  hungerThreshold: ["Patient", "Greedy"],
  alarmResponse: ["Skittish", "Calm"],
  confidenceResponse: ["Bold", "Timid"],
  herding: ["Flocking", "Lone"],
  diet: ["Ravening", "Meadow"],
  feedingStyle: ["Savage", "Sipping"],
  thicketAttitude: ["Hedge", "Plains"],
};
```

- [ ] **Step 4: Rename the palette in place, keeping its order and colours:** Coral → Skimmer, Blue → Quill, Amber → Pipit, Teal → Marrow, Violet → Thrum, Lime → Tansy, Rose → Dapple, Sand → Wick. Rename the `CORAL` and `BLUE` constants to match. Update tests that read palette names from a Landscape; leave tests that define their own "Coral" and "Blue".

- [ ] **Step 5: Update the documents.** Glossary: Speciation, Species Family, and any example using a palette colour as a name. ADR 0009: Classic's names stay fixed, as Skimmer and Quill.

- [ ] **Step 6: Run** `npm run test:fast`. Expected: PASS.

- [ ] **Step 7: Prove runs are unchanged.** Run `npm run balance -- --seeds 1 --rates 1 --ticks 12000` here and in a `main` worktree under the scratchpad. Expected: every Boid count, population and Trait figure is identical; only names differ. Remove the worktree.

- [ ] **Step 8: Commit:** `Name Species for what set them apart, and families for creatures`

---

### Task 2: The `story` module and the new label rules

**Files:**

- Create: `src/story/index.ts`, `src/story/closeness.ts`, `docs/adr/0014-niches-are-read-outside-the-world-by-one-module.md`
- Move: `scripts/niches.ts` → `src/story/niches.ts`; `tests/balance-niches.test.ts` → `src/story/niches.test.ts`, with its closeness tests going to `src/story/closeness.test.ts`
- Modify: `eslint.config.js`, `tests/lint-boundaries.test.ts`, `docs/coding-standards.md`, `GLOSSARY.md` (Niche), `scripts/balance.mts`, `scripts/balanceBar.ts`, `tests/balance-bar.test.ts`

**Interfaces:**

- Produces, from `src/story`:

```ts
type FoodSource = "food" | "kills" | "carcasses" | "swallows" | "drinks";
const FOOD_SOURCES: readonly FoodSource[]; // in that order
type NicheRole = "grazer" | "hunter" | "pack hunter" | "scavenger" | "swallower" | "drinker";
type NicheMovement = "ambush" | "endurance";
interface Niche {
  readonly role: NicheRole;
  readonly size: "small" | "large" | null;
  readonly herding: boolean;
  readonly closeness: number;
  readonly movement: NicheMovement | null;
  readonly swallowedShare: number;
  readonly drunkShare: number;
  readonly label: string; // "[small|large] [herding] [ambush|endurance] role"
}
function nicheOf(recent: RecentFoodWeb, averages: NicheAverages): Niche | null;
function foodSharesOf(recent: RecentFoodWeb): Record<FoodSource, number> | null; // null when nothing was kept
```

`RecentFoodWeb`, `NicheAverages`, `recentFoodWebOf`, `closenessOf` and `NICHE_RULES` keep their signatures. `Niche` loses `swallower` and `drinker`.

- [ ] **Step 1: Move the files and set the boundaries.** ESLint: add `story` to `DEEP_MODULE_IMPORT`; forbid core and renderer from importing `story`; give `src/story/**` the core's rules on globals and `Math.random`, and forbid it from importing `renderer`, `ui`, PixiJS or React. Add a case for each to `tests/lint-boundaries.test.ts`. `docs/coding-standards.md` now says there are four modules, and what `story` may import. The story module's own tests may import its files directly.

- [ ] **Step 2: Rewrite the label tests** in `niches.test.ts`, dropping those for omnivores and share cut-offs:

```ts
it("the food source a Species gained the most from decides its role", () => {
  const role = (given: Partial<RecentFoodWeb>) => nicheOf(recent(given), average)?.role;
  expect(role({ foodKept: 40, killKept: 30, carcassKept: 30 })).toBe("grazer");
  expect(role({ foodKept: 30, killKept: 40, carcassKept: 30, kills: 5 })).toBe("hunter");
  expect(role({ killKept: 40, foodKept: 30, kills: 4, packKills: 2 })).toBe("pack hunter");
  expect(role({ foodKept: 30, carcassKept: 40, killKept: 30 })).toBe("scavenger");
  expect(role({ foodKept: 30, swallowKept: 40, killKept: 30 })).toBe("swallower");
  expect(role({ foodKept: 30, drinkKept: 40, killKept: 30 })).toBe("drinker");
});

it("a tie goes to the earlier of Food, kills, Carcasses, Swallowing and Drinking", () => {
  const role = (given: Partial<RecentFoodWeb>) => nicheOf(recent(given), average)?.role;
  expect(role({ foodKept: 50, killKept: 50 })).toBe("grazer");
  expect(role({ killKept: 50, carcassKept: 50 })).toBe("hunter");
  expect(role({ swallowKept: 50, drinkKept: 50 })).toBe("swallower");
});

it("movement words go to Species that live on live Boids, and to no others", () => {
  const slow = { ...average, cruiseSpeed: 0.4, staminaRating: 8 };
  expect(nicheOf(recent({ killKept: 1 }), slow)?.label).toBe("ambush hunter");
  expect(nicheOf(recent({ drinkKept: 1 }), slow)?.label).toBe("ambush drinker");
  expect(nicheOf(recent({ swallowKept: 1 }), { ...slow, mass: 3 })?.label).toBe(
    "large ambush swallower",
  );
  expect(nicheOf(recent({ foodKept: 1 }), slow)?.label).toBe("grazer");
  expect(nicheOf(recent({ carcassKept: 1 }), slow)?.label).toBe("scavenger");
});
```

- [ ] **Step 3: Write the closeness test:** over 400 seeded-random Boids of 3 Species, `closenessOf` equals a compare-every-pair reference written in the test, with and without wraparound, in a 1000 × 700 World and in a 60 × 40 one (smaller than three cells of range 25 across, where a wrapping lookup could count a Boid twice).

- [ ] **Step 4: Run** `npx vitest run src/story`. Expected: the label tests FAIL; closeness passes against the old method.

- [ ] **Step 5: Implement.** Remove `specialistShare`, `swallowerShare` and `drinkerShare` from `NICHE_RULES`. Rewrite `closenessOf` over a uniform grid with cells at least `range` wide. Don't export the core's `NeighbourGrid` for it: the core's interface stays small. Time it once on 2,000 Boids; aim for under 4 ms, and put the figure in the commit message.

- [ ] **Step 6: Bring the harness along.** Import from `../src/story`. `judgeFeeding` counts Species by `niche.role`; `judgeMovement` counts `"ambush"`. Update `balance-bar.test.ts`'s fixtures and expected labels, and the comment on `printFeedingShares`, which no longer sets any share.

- [ ] **Step 7: Write ADR 0014** in the shape of the existing ones, from the spec's Approaches and section 1. Update the Glossary's Niche entry: the role by largest source, no omnivore, read by `story` for the UI and the harness, never stored in the World.

- [ ] **Step 8: Run** `npm run typecheck && npm run lint && npm run test:fast`. Expected: PASS.

- [ ] **Step 9: Commit:** `Read Niches in a story module, by a Species' largest food source`

---

### Task 3: The tracker

**Files:**

- Create: `src/story/tracker.ts`, `src/story/tracker.test.ts`
- Modify: `src/story/index.ts`, `GLOSSARY.md` (Food Web: when a Species hunts another)

**Interfaces:**

- Consumes: Task 2's `nicheOf`, `foodSharesOf`, `recentFoodWebOf`, `closenessOf`.
- Produces:

```ts
interface SpeciesStory {
  readonly speciesId: number;
  /** Null until the Species has eaten. */
  readonly niche: Niche | null;
  /** The Niche's label, or a guess from Diet: "likely grazer" or "likely meat eater". */
  readonly label: string;
  readonly foodShares: Readonly<Record<FoodSource, number>> | null;
  /** Species ids, the most Energy first. */
  readonly hunts: readonly number[];
  readonly huntedBy: readonly number[];
  readonly trend: "growing" | "shrinking" | "steady";
  /** Its average Traits at the latest reading it had Boids. */
  readonly traits: Genome;
}
interface StoryTracker {
  update(snapshot: WorldSnapshot): void;
  /** The same Map until the next reading. Species that have never had Boids are absent. */
  stories(): ReadonlyMap<number, SpeciesStory>;
}
function createStoryTracker(): StoryTracker;
const STORY_RULES = {
  readingTicks: 300,
  huntShare: 0.05,
  trendTicks: 1_800,
  trendShare: 0.1,
} as const;
```

- [ ] **Step 1: Write the failing tests.** Build snapshots with a local helper that fills only what the tracker reads (tick, World size, `boids`, `species`, `tallies.foodWeb`) and casts. One test each:
  - `"reads at most every 300 ticks"`: `stories()` is the same Map after an update 299 ticks on, and a new one after 300.
  - `"reads at once when a Species with Boids has no story yet"`: a Species founded 60 ticks after a reading has a story after that update.
  - `"judges only the last 7,200 ticks"`: all Food until tick 7,200, all kills after it; at 14,400 the role is hunter and `foodShares.food` is 0.
  - `"reaches back to the start in a young World"`: at tick 600 the label comes from everything eaten since tick 0.
  - `"guesses from Diet before a first meal"`: Diet 0.5 gives "likely grazer", 0.51 "likely meat eater", each with `niche` null.
  - `"keeps the last Niche when a Species stops eating"`: nothing eaten for over 7,200 ticks, and the label holds.
  - `"hunts what gave it at least 5% of its Energy, from live Boids"`: kills, Swallows and drinks of one Species adding to exactly 5% count; 4.9% doesn't; 50% from its Carcasses doesn't.
  - `"lists prey and hunters by Energy, the most first"`.
  - `"leaves Extinct Species out of a living Species' hunters and prey"`.
  - `"an Extinct Species keeps its last story"`, its `hunts` and `huntedBy` included.
  - `"a Species Spawned again is read afresh"`: its trend and `traits` follow the new Boids.
  - `"calls a trend at a tenth in thirty seconds"`: 100 → 110 growing, 100 → 90 shrinking, 100 → 109 steady; a Species younger than 1,800 ticks is compared with its first reading.
  - `"reads herding over the window"`: closeness is the mean over the window's readings, not the latest alone.

  And one on a real World: Classic (`landscapeNamed("classic")`, Random Seed 1) advanced 1,200 ticks in steps of 300 gives every living Species a non-empty label.

- [ ] **Step 2: Run** `npx vitest run src/story/tracker.test.ts`. Expected: FAIL, `createStoryTracker` is not defined.

- [ ] **Step 3: Implement.** Keep a list of readings (tick, Tallies, closeness and population by Species), dropping those older than the latest one at or before `tick − NICHE_RULES.windowTicks`. That one is the window's start; until there is one, the first reading is. An update at a tick already read does nothing.

- [ ] **Step 4: Run** the same command. Expected: PASS. Then `npm run test:fast`.

- [ ] **Step 5: Commit:** `Track each Species' story over the last two minutes`

---

### Task 4: Bars and standouts

**Files:**

- Create: `src/story/bars.ts`, `src/story/bars.test.ts`
- Modify: `src/story/index.ts`, `GLOSSARY.md` (new entry **Standout**)

**Interfaces:**

- Produces:

```ts
const BAR_NAMES = ["speed", "bite", "sight", "stamina", "toughness", "size"] as const;
type BarName = (typeof BAR_NAMES)[number];
type Bars = Readonly<Record<BarName, number>>; // each 0–20
function barsOf(traits: Genome): Bars;
type StandoutKind = "strength" | "weakness";
function standoutKindOf(value: number): StandoutKind | null;
interface Standout {
  readonly bar: BarName;
  readonly kind: StandoutKind;
  readonly word: string;
}
function standoutsOf(bars: Bars): readonly Standout[]; // at most three
```

- [ ] **Step 1: Write the failing tests:**

```ts
const PLAIN: Bars = { speed: 10, bite: 10, sight: 10, stamina: 10, toughness: 10, size: 10 };
const words = (given: Partial<Bars>) => standoutsOf({ ...PLAIN, ...given }).map(({ word }) => word);

it("puts size on the 0–20 scale, each doubling the same step", () => {
  const size = (value: number) => barsOf({ ...PLAIN_HERBIVORE_SEED, size: value }).size;
  expect(size(TRAIT_BOUNDS.size.min)).toBeCloseTo(0);
  expect(size(PLAIN_HERBIVORE_SEED.size)).toBeCloseTo(10);
  expect(size(TRAIT_BOUNDS.size.max)).toBeCloseTo(20);
  expect(size(2) - size(1)).toBeCloseTo(size(4) - size(2));
});

it("a bar stands out from 12.5 up and from 7.5 down", () => {
  expect(standoutKindOf(12.5)).toBe("strength");
  expect(standoutKindOf(12.4)).toBeNull();
  expect(standoutKindOf(7.6)).toBeNull();
  expect(standoutKindOf(7.5)).toBe("weakness");
});

it("words the three standouts furthest from plain, strengths first", () => {
  expect(words({ speed: 16, bite: 15, toughness: 5, size: 7 })).toEqual([
    "Very fast",
    "Strong bite",
    "Fragile",
  ]);
  expect(words({ speed: 6, toughness: 16, size: 17 })).toEqual(["Huge", "Very tough", "Slow"]);
  expect(words({})).toEqual([]);
});

it("uses the stronger word from 16 up and from 4 down", () => {
  expect(words({ sight: 15.9 })).toEqual(["Keen-eyed"]);
  expect(words({ sight: 16 })).toEqual(["Eagle-eyed"]);
  expect(words({ sight: 4.1 })).toEqual(["Short-sighted"]);
  expect(words({ sight: 4 })).toEqual(["Nearly blind"]);
});
```

- [ ] **Step 2: Run** `npx vitest run src/story/bars.test.ts`. Expected: FAIL, not defined.
- [ ] **Step 3: Implement,** with all 24 words exactly as in the spec's table (section 3, "Words"). Ties in distance keep `BAR_NAMES` order. Size's scale reads `TRAIT_BOUNDS.size` and the plain Seed's size, not literals. The cut-offs live in one named constant.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit:** `Read a Species' standouts from six bars around a plain Boid`

---

### Task 5: The harness on the tracker

**Files:**

- Modify: `scripts/balance.mts`, `scripts/balanceBar.ts`, `tests/balance-bar.test.ts`

**Interfaces:**

- Consumes: `createStoryTracker`, `STORY_RULES`, `barsOf`, `BAR_NAMES`, `Niche`, `Bars`.
- Produces: `SpeciesEnding` with `niche: Niche | null` and `bars: Bars | null` in place of `recentFoodWeb` and `averages.closeness`; `nichesAtEnd(species)` returns the living Species whose `niche` isn't null; two reported conditions, `roles` and `sharedLabels`.

- [ ] **Step 1: Write the failing tests** in `balance-bar.test.ts`, first moving its fixtures to `niche` and `bars`:
  - `"counts the living Species in each role"`: two grazers, a pack hunter and an Extinct drinker give the finding `2 grazer, 0 hunter, 1 pack hunter, 0 scavenger, 0 swallower, 0 drinker`.
  - `"counts pairs that share a label though a bar is 5 points apart"`: three grazers with speeds 5, 10 and 10.1 give 2 pairs: exactly 5 apart counts. Two such Species in different runs, or with different labels, don't.
- [ ] **Step 2: Run** `npx vitest run tests/balance-bar.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** `runOnce` updates one tracker at tick 0, at every multiple of `STORY_RULES.readingTicks`, and at the end, stepping the World so that it lands on them. Its own window and closeness sums go. A guess is no Niche: `niche` comes from the story's `niche`, never its `label`. Print both reports with the other reported conditions, and update the header comment.
- [ ] **Step 4: Run** `npm run test:fast`, then `npm run balance -- --seeds 1,2 --rates 1 --ticks 12000`. Expected: PASS, and both reports print.
- [ ] **Step 5: Commit:** `Judge the Balance Bar on the labels the UI shows`

---

### Task 6: The baseline

**Files:**

- Create: `docs/superpowers/baselines/2026-12-30-species-at-a-glance.md`

- [ ] **Step 1: Run the harness before and after,** on the same machine: `npm run balance -- --landscape <name> --seeds 1,2,3,4,5 --rates 0.5,1,2` for classic, archipelago, canyons, oasis and riverlands, on `main` (in a worktree under the scratchpad) and on this branch. Keep the outputs in the scratchpad. Remove the worktree afterwards.
- [ ] **Step 2: Check the runs match:** every Boid count and population is identical between the two. If one isn't, stop: Task 1 changed the sim.
- [ ] **Step 3: Write the baseline:** the commits and architecture; the gate before and after, per Landscape; Species in each role at each rate; whether the aim of at least one swallower and one drinker at 1× is met; the shared-label pairs, with the most different pair named. Report misses plainly.
- [ ] **Step 4: If any Landscape fails the gate, STOP and bring it to the user.** Change neither the sim nor the label rules to pass.
- [ ] **Step 5: Commit:** `Baseline the new Niche labels`

---

### Task 7: The Species Card

**Files:**

- Create: `src/ui/PhysiqueBars.tsx`, `src/ui/SpeciesDetails.tsx`, `src/ui/SpeciesCard.test.ts`
- Modify: `src/ui/SpeciesCard.tsx`, `src/ui/SpeciesPanel.tsx`, `src/ui/App.tsx`, `GLOSSARY.md` (Species Card)

**Interfaces:**

- Consumes: `createStoryTracker`, `SpeciesStory`, `barsOf`, `standoutsOf`, `standoutKindOf`, `FOOD_SOURCES`.
- Produces: `PhysiqueBars({ traits }: { traits: Genome })`, the words and the six bars; `SpeciesDetails({ species, parentSpecies })`; and

```ts
interface SpeciesCardProps {
  readonly species: SpeciesSnapshot;
  /** Every Species, to name and colour what it hunts and what hunts it. */
  readonly allSpecies: readonly SpeciesSnapshot[];
  readonly story: SpeciesStory | undefined;
  readonly advancedShown: boolean;
  readonly onAdvancedToggle: () => void;
  readonly onSelectSpecies: (speciesId: number) => void;
  readonly onClose: () => void;
}
```

- [ ] **Step 1: Write the failing tests,** rendering with `renderToStaticMarkup(createElement(SpeciesCard, props))` from `react-dom/server`, so the file stays `.test.ts`. Take a real `SpeciesSnapshot` from a small World and override fields:
  - `"leads with name, Niche, words, food and hunters"`: a "pack hunter" story with kills 0.61, Carcasses 0.27 and drinks 0.12 shows, in this order, the name, "Pack hunter", "Very fast", "Kills 61%", "Hunts" and "Hunted by".
  - `"says Nothing for no prey and no hunters, and Nothing yet before a first meal"`.
  - `"lists three hunters and counts the rest"`: five give three names and "+2 more".
  - `"calls a plain Species Unspecialised"`.
  - `"hides the Trait table until Advanced is open"`: "Hunger threshold" and "Split from" are absent when `advancedShown` is false and present when true; the button carries `aria-expanded`.
  - `"shows a created Species that has never had a Boid"`: `story` undefined and `averageTraits` null render the Seed's bars and "Nothing yet".
  - `"an Extinct Species says Extinct in place of population and trend"`, with its bars from `story.traits`.
- [ ] **Step 2: Run** `npx vitest run src/ui/SpeciesCard.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the card** to the spec's section 3 and its sketch:
  - Move today's Trait table, rows and "Split from" line into `SpeciesDetails` unchanged.
  - Bars read `species.averageTraits ?? story?.traits ?? species.seed`, and show whole numbers.
  - Colours, from the approved mockup: strength `#6ee7a0`, weakness `#f0a35e`, ordinary `#5b6b80` for bars and `#8fa0b5` for text; Food `#8fce6b`, kills `#e8697d`, Carcasses `#c49a6c`, Swallows `#5fb3e6`, drinks `#a78bfa`. The food colours go in one exported constant, since Records will use them.
  - Sources that gave nothing are left out of the food bar and its key.
  - Labels start with a capital. Trends read "▲ growing", "▼ shrinking" and "steady".
  - Names under Hunts and Hunted by are buttons that call `onSelectSpecies`.
  - Each bar has a tooltip with the physical quantity `SpeciesDetails` gives for that Trait.
- [ ] **Step 4: Wire it up.** `SpeciesPanelInput` gains `advancedShown: boolean`, false at first, so it survives changing Species and moving the Panel. `App` keeps one tracker per World: `openWorld` makes a new one and hands it the first snapshot; the 10 Hz refresh calls `update` with the latest snapshot, then keeps `stories()` in state and passes it to the Species Panel.
- [ ] **Step 5: Run** `npm run typecheck && npm run lint && npm run test:fast`. Expected: PASS.
- [ ] **Step 6: Check it in the app.** Run `npm run dev` and take screenshots with a headless browser at 1280 × 800 after about 30 seconds and after two minutes. Look for:
  - long names ("Keen-eyed Skimmer", nested four deep) fitting the Species list and the card;
  - a newly founded Species labelled at once;
  - labels that flicker, and hitches every five seconds;
  - an empty card after New World.

  Fix what you find; fix flicker in the tracker, not the card. Stop the dev server you started.

- [ ] **Step 7: Update the Glossary's Species Card entry,** and commit: `Show a Species' Niche, strengths, food and hunters at a glance`

---

### Task 8: The hover overlay, and the whole suite

**Files:**

- Modify: `src/renderer/index.ts`

- [ ] **Step 1: Trim `drawHoverOverlay` to the Sight cone.** Remove the Health bar, the Turning Circle, their constants, and any import nothing else uses. Rename it `drawSightCone`. The cone stays on hover until the Boid card's spec moves it to a click; say so in one comment.
- [ ] **Step 2: Check in the app** that hovering over a Boid shows only the cone.
- [ ] **Step 3: Run** `npm run typecheck && npm run lint && npm run format:check && npm test`. Expected: PASS.
- [ ] **Step 4: Commit:** `Show only the Sight cone on hover`

The PR body says that the Balance Bar's Niche count changed because the labels did, links the baseline, and refers to #111 without closing it: the Boid card and Records are still to come.
