# Feeding and breeding baseline

## Stage 3, measured by stage 4's harness

The build is stage 3's core, untouched. Only the harness differs from the stage 3 baseline: it now reports the deepest fall in a World's Boid count. This is the "before" that later tasks compare against: Task 4 against the Classic and Archipelago rows, Tasks 9 and 10 against all of them.

Every run is `npm run balance -- --landscape <name> --seeds 1,2,3,4,5 --rates 0.5,1,2`: 5 Random Seeds, 36,000 ticks, Food regrowth 0.5×, 1× and 2×. The runs were on a096955, on arm64 (`uname -m`). The core's determinism differs between arm64 and x64 (issue #105). Outputs are kept outside the repo, in the scratchpad.

These numbers are a fresh measurement of the stage 3 core. They are not copied from `2026-12-29-movement-and-drives.md`, whose "before the retune" table was a different build (the Boid counts, for one, differ).

### The deepest fall

The deepest fall is the largest (earlier − later) / earlier over every pair of checkpoints, checkpoints every 3,000 ticks, the earlier first. A checkpoint with 0 Boids is never the earlier one.

**The opening 6,000 ticks are left out** (`SUCCESS_CRITERIA.deepestFall.fromTick`). Every World starts from a set line-up and settles from it. That first fall is a property of the start, not of the model, and it is the same for every stage. Reading from tick 6,000 compares stages by what happens once the World has settled.

Median and worst over the 5 seeds at each rate:

| Landscape   | 0.5×                  | 1×                    | 2×                    |
| ----------- | --------------------- | --------------------- | --------------------- |
| Classic     | median 26%, worst 31% | median 47%, worst 60% | median 52%, worst 59% |
| Archipelago | median 12%, worst 22% | median 20%, worst 29% | median 16%, worst 39% |
| Canyons     | median 34%, worst 49% | median 34%, worst 65% | median 31%, worst 48% |
| Oasis       | median 34%, worst 63% | median 28%, worst 59% | median 40%, worst 59% |
| Riverlands  | median 28%, worst 45% | median 32%, worst 57% | median 35%, worst 64% |

Each seed's fall at 1×, as each seed's summary line prints it:

| Landscape   | Seed 1 | Seed 2 | Seed 3 | Seed 4 | Seed 5 |
| ----------- | ------ | ------ | ------ | ------ | ------ |
| Classic     | 47%    | 60%    | 52%    | 24%    | 44%    |
| Archipelago | 29%    | 25%    | 18%    | 17%    | 20%    |
| Canyons     | 65%    | 42%    | 29%    | 34%    | 25%    |
| Oasis       | 15%    | 18%    | 28%    | 59%    | 49%    |
| Riverlands  | 20%    | 18%    | 39%    | 32%    | 57%    |

Archipelago's falls are the shallowest at every rate. Classic's are the deepest at 1× and 2×. The worst fall over all 75 runs is Canyons' 65% at 1×.

### The gate

The gate passed on all five Landscapes.

| Landscape   | Gate | 2 Species alive, 1× | No collapse, 1× | Food regrowth dial: mean Boids at the end, 0.5× / 1× / 2× | Crowding: under 2,000 at every rate |
| ----------- | ---- | ------------------- | --------------- | --------------------------------------------------------- | ----------------------------------- |
| Classic     | PASS | 5 of 5 seeds        | PASS            | 179 / 273 / 605                                           | PASS                                |
| Archipelago | PASS | 5 of 5              | PASS            | 286 / 475 / 1,061                                         | PASS                                |
| Canyons     | PASS | 5 of 5              | PASS            | 172 / 316 / 705                                           | PASS                                |
| Oasis       | PASS | 5 of 5              | PASS            | 151 / 293 / 589                                           | PASS                                |
| Riverlands  | PASS | 5 of 5              | PASS            | 173 / 315 / 681                                           | PASS                                |

### Carnivores, Niches and the other criteria

Carnivores alive at the end, of 5 seeds, by the harness's per-checkpoint carnivore count (every Boid with Diet above 0.5, scavengers included):

| Landscape   | 0.5× | 1×  | 2×  |
| ----------- | ---- | --- | --- |
| Classic     | 4    | 5   | 4   |
| Archipelago | 5    | 5   | 3   |
| Canyons     | 5    | 5   | 4   |
| Oasis       | 5    | 5   | 5   |
| Riverlands  | 5    | 5   | 5   |

At 1× the success criteria read:

| Landscape   | Carnivores alive (own Diet) | Seeds with 3 Niches | Distinct sets of Niches (of 5) | Power criterion | Runaway size or sprint speed Traits |
| ----------- | --------------------------- | ------------------- | ------------------------------ | --------------- | ----------------------------------- |
| Classic     | 5 of 5                      | 5                   | 5                              | PASS            | 8 (FAIL)                            |
| Archipelago | 5 of 5                      | 3                   | 4                              | FAIL            | 6 (FAIL)                            |
| Canyons     | 5 of 5                      | 3                   | 4                              | FAIL            | 3 (FAIL)                            |
| Oasis       | 5 of 5                      | 5                   | 5                              | FAIL            | 4 (FAIL)                            |
| Riverlands  | 5 of 5                      | 5                   | 5                              | PASS            | 7 (FAIL)                            |

The Runaway column counts flagged size or sprint speed Traits at 1×. All five Landscapes fail that criterion. Archipelago and Canyons fail the Niches criterion (3 Niches in 4 of 5 seeds), with 3 of 5. No set of Niches ends more than 2 seeds on any Landscape.

The Niche sets per seed at 1×:

- **Classic:**
  - grazer + large grazer + large scavenger + scavenger + small grazer;
  - grazer + large grazer + large herding hunter;
  - grazer + hunter + large grazer + scavenger + small grazer;
  - grazer + herding grazer + large scavenger + scavenger;
  - grazer + large grazer + large scavenger.
- **Archipelago:**
  - hunter + small grazer + small herding grazer (seeds 1 and 2);
  - hunter + small herding grazer;
  - large hunter + small herding grazer;
  - ambusher hunter + hunter + large hunter + small herding grazer (seed 5).
- **Canyons:**
  - grazer + large hunter;
  - grazer + hunter + large scavenger (seeds 2 and 4);
  - grazer + scavenger;
  - grazer + hunter + scavenger.
- **Oasis:**
  - grazer + scavenger + small grazer;
  - herding grazer + large scavenger + scavenger + small herding grazer;
  - grazer + large scavenger + small grazer + small herding grazer;
  - grazer + large grazer + large hunter + large scavenger + small grazer;
  - grazer + herding grazer + large scavenger + scavenger.
- **Riverlands:**
  - large grazer + large scavenger + scavenger;
  - grazer + large scavenger + scavenger;
  - grazer + large hunter + scavenger + small grazer + small herding grazer;
  - grazer + hunter + large grazer + scavenger + small grazer;
  - grazer + large grazer + large scavenger + small herding grazer.

One ambusher hunter appeared (Archipelago seed 5, Coral II). No endurance hunter did.

### Digestion paused at capacity, and kills

**Digestion paused at capacity** is 0.00% of Boid-ticks on every Landscape at every rate, and is flagged as not in play, as at stage 3. Archipelago and Canyons also flag rich Food and Thicket, which they have none of; those flags predate this stage.

Kills per minute, the mean over 5 seeds with the range of runs beside it:

| Landscape   | 0.5×          | 1×            | 2×            |
| ----------- | ------------- | ------------- | ------------- |
| Classic     | 64.4 (48–86)  | 168 (138–208) | 264 (153–371) |
| Archipelago | 126 (70–176)  | 350 (300–385) | 448 (5.5–746) |
| Canyons     | 103 (93–109)  | 214 (177–240) | 284 (94–500)  |
| Oasis       | 62.1 (37–82)  | 133 (83–185)  | 247 (179–306) |
| Riverlands  | 78.5 (55–112) | 163 (91–225)  | 328 (231–439) |

## Gestation mechanism check

The build is stage 3's core plus Gestation alone (a6490fc), with the spec's starting values: `GESTATION_PER_CAPACITY_FILL` 1 and `GESTATION_MASS_EXPONENT` 0.25. The runs are `npm run balance -- --landscape <name> --seeds 1,2,3,4,5 --rates 1`: 5 Random Seeds, 36,000 ticks, Food regrowth 1×. The stage 3 rows are the first section above, on a096955. Both were run on arm64 (`uname -m`). Outputs are kept outside the repo, in the scratchpad.

**The stop rule** trips only if the median deepest fall at 1× is deeper than stage 3's by more than 10 percentage points on both Landscapes.

### Classic, 1×

| Run                 | Deepest fall, median / worst | Each seed's fall (1 to 5) | Mean Boids at the end | Carnivores alive (of 5) | Digestion paused at capacity | Boids waiting on Gestation |
| ------------------- | ---------------------------- | ------------------------- | --------------------- | ----------------------- | ---------------------------- | -------------------------- |
| Stage 3             | 47% / 60%                    | 47, 60, 52, 24, 44        | 273                   | 5                       | 0.00%                        | not reported               |
| Stage 3 + Gestation | 35% / 52%                    | 28, 52, 37, 33, 35        | 338                   | 5                       | 0.00%                        | 8.83% of Boid-ticks        |

### Archipelago, 1×

| Run                 | Deepest fall, median / worst | Each seed's fall (1 to 5) | Mean Boids at the end | Carnivores alive (of 5) | Digestion paused at capacity | Boids waiting on Gestation |
| ------------------- | ---------------------------- | ------------------------- | --------------------- | ----------------------- | ---------------------------- | -------------------------- |
| Stage 3             | 20% / 29%                    | 29, 25, 18, 17, 20        | 475                   | 5                       | 0.00%                        | not reported               |
| Stage 3 + Gestation | 17% / 47%                    | 4, 12, 47, 19, 17         | 555                   | 4                       | 0.00%                        | 0.83% of Boid-ticks        |

"Carnivores alive" is the harness's per-checkpoint count at the last checkpoint (every Boid with Diet above 0.5). "Boids waiting on Gestation" is the harness's "Boids waiting with Energy enough to reproduce" line, which Gestation added, so stage 3 has no figure.

### Verdict

**The rule did not trip.** The median fall was 12 points shallower on Classic (47% to 35%) and 3 points shallower on Archipelago (20% to 17%), against a limit of 10 points deeper on both. Gestation alone does not make populations crash: mean Boids at the end rose on both Landscapes (273 to 338, 475 to 555).

Two things to note, neither of which trips the rule. Archipelago's worst fall deepened from 29% to 47% (seed 3, a Violet collapse after tick 27,000). One Archipelago seed ended with no carnivore (4 of 5, against 5 of 5). Both are one seed in five.

No probe was needed, and no tunable changed. The spec's starting values stay.

## Before the retune

The build is every stage 4 rule change with none of the retune: Gestation, the trim, Swallowing and Drinking, at the plan's starting values. The harness is Task 9's, with the gate as option C and the swallower and drinker labels. This is the retune's "before".

Every run is `npm run balance -- --landscape <name> --seeds 1,2,3,4,5 --rates 0.5,1,2`: 5 Random Seeds, 36,000 ticks, Food regrowth 0.5×, 1× and 2×. The runs were on 3f19346, on arm64 (`uname -m`). The core's determinism differs between arm64 and x64 (issue #105). Outputs are kept outside the repo, in the scratchpad.

The baseline was run twice. The first run was on 34a9bec, with the label shares at their provisional 0.25. The second was on 3f19346, with the shares fixed below. The core is the same in both, and every number but the labels came out identical. The tables here are from the second run.

The stage 3 rows are the first section of this doc, on a096955.

### The gate

The gate passes on Archipelago, Canyons and Oasis. It fails on Classic and Riverlands, both on the Niche condition.

| Landscape   | Gate | No collapse, 1× | Food regrowth dial: mean Boids at the end, 0.5× / 1× / 2× | Crowding | Carnivores alive, 1× | 3 Species in different Niches, 1× | Commonest set of Niches, 1× |
| ----------- | ---- | --------------- | --------------------------------------------------------- | -------- | -------------------- | --------------------------------- | --------------------------- |
| Classic     | FAIL | PASS            | 148 / 248 / 548                                           | PASS     | 5 of 5 seeds         | **2 of 5 (FAIL)**                 | 1 of 5 seeds                |
| Archipelago | PASS | PASS            | 287 / 442 / 903                                           | PASS     | 5 of 5               | 4 of 5                            | 1 of 5                      |
| Canyons     | PASS | PASS            | 207 / 286 / 548                                           | PASS     | 5 of 5               | 4 of 5                            | 1 of 5                      |
| Oasis       | PASS | PASS            | 170 / 278 / 503                                           | PASS     | 5 of 5               | 5 of 5                            | 2 of 5                      |
| Riverlands  | FAIL | PASS            | 157 / 332 / 443                                           | PASS     | 5 of 5               | **3 of 5 (FAIL)**                 | 1 of 5                      |

Stage 3 under this gate would have failed on Archipelago and Canyons, with 3 Niches in 3 of 5 seeds each. Here those two pass and Classic and Riverlands fail. Classic falls from 5 of 5 to 2 of 5: seeds 1 to 3 each end with only two Niches, a grazer and one meat eater.

The gate's verdicts are the same under the provisional shares of 0.25. On Archipelago, Canyons and Riverlands, the Niche count is the same with or without the swallower word.

The carnivore and Niche conditions at the other rates are reported, not gated:

| Landscape   | Carnivores alive, 0.5× | 3 Niches, 0.5× | Carnivores alive, 2× | 3 Niches, 2× |
| ----------- | ---------------------- | -------------- | -------------------- | ------------ |
| Classic     | 4 of 5                 | 3 of 5         | 4 of 5               | 4 of 5       |
| Archipelago | 5 of 5                 | 1 of 5         | 3 of 5               | 2 of 5       |
| Canyons     | 5 of 5                 | 3 of 5         | 4 of 5               | 4 of 5       |
| Oasis       | 4 of 5                 | 2 of 5         | 5 of 5               | 5 of 5       |
| Riverlands  | 5 of 5                 | 5 of 5         | 5 of 5               | 5 of 5       |

The Niche sets per seed at 1×, seeds 1 to 5:

- **Classic:** grazer + large scavenger; grazer + large hunter; grazer + hunter; grazer + large grazer + large scavenger; grazer + large scavenger + scavenger.
- **Archipelago:** hunter + large hunter + small herding grazer; grazer + large hunter + large scavenger + small grazer; large hunter + small grazer; large hunter + small grazer + small herding grazer; grazer + large hunter + small herding grazer.
- **Canyons:** grazer + large hunter; grazer + large grazer + large hunter + small grazer; grazer + large hunter + scavenger + small grazer; grazer + herding grazer + hunter + scavenger; grazer + large scavenger + scavenger.
- **Oasis:** grazer + large ambusher hunter + scavenger + small grazer; herding grazer + large scavenger + scavenger + small herding grazer; grazer + large scavenger + scavenger (seeds 3 and 4); large grazer + large hunter + large scavenger.
- **Riverlands:** grazer + herding grazer + large scavenger + scavenger + small scavenger; grazer + scavenger + small grazer; grazer + large grazer + large hunter + scavenger + small herding grazer; grazer + large hunter; grazer + scavenger.

### The deepest fall

The median and worst over the 5 seeds at each rate, with stage 3's in brackets:

| Landscape   | 0.5×                          | 1×                            | 2×                            |
| ----------- | ----------------------------- | ----------------------------- | ----------------------------- |
| Classic     | 32% / 40% (stage 3 26% / 31%) | 41% / 56% (stage 3 47% / 60%) | 46% / 64% (stage 3 52% / 59%) |
| Archipelago | 17% / 28% (12% / 22%)         | 24% / 52% (20% / 29%)         | 65% / 77% (16% / 39%)         |
| Canyons     | 19% / 29% (34% / 49%)         | 33% / 53% (34% / 65%)         | 63% / 66% (31% / 48%)         |
| Oasis       | 32% / 42% (34% / 63%)         | 44% / 75% (28% / 59%)         | 35% / 76% (40% / 59%)         |
| Riverlands  | 38% / 41% (28% / 45%)         | 39% / 42% (32% / 57%)         | 48% / 68% (35% / 64%)         |

Each seed's fall at 1×:

| Landscape   | Seed 1 | Seed 2 | Seed 3 | Seed 4 | Seed 5 |
| ----------- | ------ | ------ | ------ | ------ | ------ |
| Classic     | 50%    | 41%    | 56%    | 36%    | 31%    |
| Archipelago | 20%    | 22%    | 24%    | 27%    | 52%    |
| Canyons     | 32%    | 53%    | 18%    | 36%    | 33%    |
| Oasis       | 60%    | 16%    | 39%    | 44%    | 75%    |
| Riverlands  | 39%    | 20%    | 42%    | 39%    | 29%    |

**Over the 25 seeds at 1×, the median deepest fall is 36%, against stage 3's 29%, and the worst is 75% (Oasis seed 5), against 65%.** The aim, a lower median at 1× than stage 3's, is not met before the retune. Classic and Canyons are a little shallower at 1×. Archipelago, Oasis and Riverlands are deeper. At 2×, Archipelago's and Canyons' medians rise steeply (16% to 65%, 31% to 63%).

### Swallows, drinks and Deaths by cause

The mean per run over the 5 seeds:

| Landscape   | Rate | Deaths by wounds | Starvation (of which drunk dry) | Swallowing (= Swallows) | Drinks  |
| ----------- | ---- | ---------------- | ------------------------------- | ----------------------- | ------- |
| Classic     | 0.5× | 633              | 2,102 (45)                      | 81                      | 69,526  |
|             | 1×   | 1,230            | 3,375 (103)                     | 94                      | 181,620 |
|             | 2×   | 1,716            | 6,946 (191)                     | 527                     | 340,054 |
| Archipelago | 0.5× | 532              | 1,905 (21)                      | 1,192                   | 35,687  |
|             | 1×   | 1,047            | 2,216 (37)                      | 3,280                   | 99,072  |
|             | 2×   | 1,271            | 5,099 (54)                      | 2,580                   | 175,115 |
| Canyons     | 0.5× | 703              | 2,793 (48)                      | 82                      | 66,625  |
|             | 1×   | 1,335            | 3,939 (91)                      | 525                     | 153,162 |
|             | 2×   | 2,027            | 7,057 (131)                     | 1,013                   | 277,763 |
| Oasis       | 0.5× | 507              | 2,364 (41)                      | 44                      | 65,782  |
|             | 1×   | 1,066            | 3,892 (99)                      | 110                     | 173,168 |
|             | 2×   | 2,216            | 6,782 (176)                     | 401                     | 362,633 |
| Riverlands  | 0.5× | 598              | 2,285 (55)                      | 115                     | 76,506  |
|             | 1×   | 1,263            | 4,074 (107)                     | 386                     | 170,170 |
|             | 2×   | 2,119            | 7,070 (198)                     | 763                     | 364,649 |

The activity lines at 1×, mean over 5 seeds with the range of runs:

| Landscape   | Swallows per minute | Energy from Swallowing, % of meat kept | Drinks per minute      | Energy from drinking, % of meat kept | Drunk dry, % of Deaths |
| ----------- | ------------------- | -------------------------------------- | ---------------------- | ------------------------------------ | ---------------------- |
| Classic     | 9.44 (7.10–16.1)    | 1.87 (1.08–3.97)                       | 18,162 (13,092–25,261) | 0.21 (0.06–0.63)                     | 2.19 (1.63–3.16)       |
| Archipelago | 328 (235–489)       | 51.7 (44.6–59.5)                       | 9,907 (7,645–12,552)   | 0.17 (0.05–0.34)                     | 0.58 (0.44–0.88)       |
| Canyons     | 52.5 (11.8–144)     | 13.0 (1.86–36.7)                       | 15,316 (13,302–17,177) | 0.13 (0.06–0.24)                     | 1.58 (1.38–1.73)       |
| Oasis       | 11.0 (1.20–27.9)    | 1.73 (0.20–4.54)                       | 17,317 (12,990–21,607) | 0.17 (0.10–0.27)                     | 1.97 (1.36–2.42)       |
| Riverlands  | 38.6 (2.60–112)     | 5.81 (0.48–18.4)                       | 17,017 (12,527–21,082) | 0.10 (0.06–0.14)                     | 1.89 (1.15–2.65)       |

**Swallowing already feeds many hunters before the retune.** On Archipelago half the meat kept at 1× comes from Swallowing, and Swallows outnumber Deaths by wounds three to one. On Canyons it is 13%, on Riverlands 6%, and on Classic and Oasis about 2%.

**Drinking is not in play.** Bites drink often, since the Plain Seeds start at Feeding style 0.95, but the Energy is tiny: under 1% of meat kept in every run. The harness flags "Drinking: Energy from drinking" as not in play in 14 of the 15 Landscape-rate pairs, every one but Archipelago at 2×. Drunk-dry Deaths are at most about 2% of Deaths.

Kills per minute (Deaths by wounds), against stage 3's at 1×: Classic 123 (168), Archipelago 105 (350), Canyons 134 (214), Oasis 107 (133), Riverlands 126 (163). These aren't like for like. Being swallowed is now a Death of its own and is not counted as a kill by wounds. On Archipelago the Swallows (328 per minute) make up the gap and more.

"Starvations, % of Deaths" now counts Deaths by Swallowing in its denominator, so it isn't like for like with stage 3 either.

### Digestion paused at capacity, and Gestation

**Digestion paused at capacity** is 0.00% of Boid-ticks on every Landscape at every rate, and is flagged as not in play. The reported aim "Energy Capacity binds" is not met before the retune.

**Boids waiting on Gestation** with Energy enough to reproduce, % of Boid-ticks, mean over 5 seeds:

| Landscape   | 0.5× | 1×   | 2×   |
| ----------- | ---- | ---- | ---- |
| Classic     | 7.56 | 9.68 | 8.93 |
| Archipelago | 1.30 | 2.14 | 2.42 |
| Canyons     | 5.78 | 7.51 | 7.00 |
| Oasis       | 7.00 | 8.32 | 8.81 |
| Riverlands  | 8.52 | 8.91 | 9.26 |

### The swallower and drinker shares, fixed

The harness prints, at each rate, the highest share of what a living Species kept over the Niche window that it swallowed, and that it drank:

| Landscape   | Swallowed, 0.5×         | Swallowed, 1×           | Swallowed, 2×              | Drunk, 0.5×                 | Drunk, 1×              | Drunk, 2×              |
| ----------- | ----------------------- | ----------------------- | -------------------------- | --------------------------- | ---------------------- | ---------------------- |
| Classic     | 9.7% (seed 3 Blue)      | 7.1% (seed 1 Blue)      | 51.3% (seed 3 Blue IV)     | 0.3% (seed 4 Blue IV)       | 0.9% (seed 3 Blue)     | 0.5% (seed 5 Blue IV)  |
| Archipelago | 87.9% (seed 2 Teal)     | 86.7% (seed 4 Sand)     | **92.8% (seed 4 Sand II)** | 0.1% (seed 1 Sand)          | 0.2% (seed 3 Coral)    | 1.1% (seed 2 Teal II)  |
| Canyons     | 30.2% (seed 4 Sand II)  | 71.0% (seed 2 Teal IV)  | 68.3% (seed 3 Coral III)   | **1.5% (seed 3 Coral III)** | 0.4% (seed 3 Coral II) | 0.6% (seed 1 Sand)     |
| Oasis       | 2.5% (seed 5 Coral)     | 21.3% (seed 2 Teal II)  | 53.2% (seed 4 Sand III)    | 0.1% (seed 2 Teal)          | 0.6% (seed 3 Coral)    | 0.4% (seed 3 Coral V)  |
| Riverlands  | 20.9% (seed 4 Sand III) | 39.1% (seed 4 Sand III) | 69.8% (seed 3 Coral II)    | 0.6% (seed 4 Sand III)      | 0.2% (seed 5 Coral)    | 0.8% (seed 4 Sand III) |

The rule: each share is the higher of 0.25 and the highest baseline share rounded up to the next 0.05 above it, so no baseline Species carries the word.

- **Swallower share: 0.95.** The highest swallowed share was 92.8% (Archipelago, 2×, seed 4 Sand II).
- **Drinker share: 0.25.** The highest drunk share was 1.5% (Canyons, 0.5×, seed 3 Coral III), so the spec's quarter stands.

These are fixed in `NICHE_RULES` against this baseline. The retune may lower them only as its last lever before reporting that it can't reach the gate, never below 0.25, and it records why.

**The swallower share is a concern for the retune.** At 0.95, a swallower must keep at least 95% of its Energy from Swallowing. That makes it a meat specialist, so "swallower omnivore" can't occur. Many baseline hunters already swallow most of what they eat: at the provisional 0.25, 11 Archipelago Species at 1× read "swallower", across all 5 seeds. At 0.95, the reported aim of at least one swallower at 1× needs a near-pure swallower. The word adds no Niche the gate can count unless the retune produces one.

### Power and Runaway Traits

Both are reported at 1×, not gated. Power counts the seeds in which at least 75% of the living Species average 90–110. The Runaway column counts flagged size or sprint speed Traits.

| Landscape   | Power: seeds in balance | Stage 3 Power criterion | Runaway size or sprint speed Traits | Stage 3 |
| ----------- | ----------------------- | ----------------------- | ----------------------------------- | ------- |
| Classic     | 5 of 5                  | PASS                    | 5                                   | 8       |
| Archipelago | 3 of 5                  | FAIL                    | 9                                   | 6       |
| Canyons     | 3 of 5                  | FAIL                    | 3                                   | 3       |
| Oasis       | 5 of 5                  | FAIL                    | 2                                   | 4       |
| Riverlands  | 3 of 5                  | PASS                    | 6                                   | 7       |

The other reported criteria at 1×:

- **Ambushers and endurance hunters:** one ambusher (Oasis seed 1, Sand III, "large ambusher hunter"), and no endurance hunter.
- **Size splits:** Canyons in 1 of 5 seeds, Riverlands in 2 of 5, and none elsewhere.
- **Foundings:** 3.4 to 6.8 Speciations a run. Between 57% and 88% of judged foundings are alive two minutes later.
