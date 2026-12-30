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

## After the retune

The build is every stage 4 rule change with the retune (Task 10): the tunables below, and a fix to one tally. The harness is Task 9's, unchanged.

Every run is `npm run balance -- --landscape <name> --seeds 1,2,3,4,5 --rates 0.5,1,2`: 5 Random Seeds, 36,000 ticks, Food regrowth 0.5×, 1× and 2×. The runs were on 6f5bfee, on arm64 (`uname -m`). Outputs are kept outside the repo, in the scratchpad. The retune's candidates ran in copies of the repo that differed from it only in tunables. The chosen one's outputs and the runs on 6f5bfee are identical, line for line.

The stage 3 rows are the first section of this doc (a096955). The "before" rows are the section above (3f19346; the core is unchanged at e85385d).

**The gate passes on all five Landscapes. The swallower and drinker label shares did not move** (`NICHE_RULES.swallowerShare` 0.95, `drinkerShare` 0.25), and nor did any other Niche rule.

### What moved

| Tunable                                      | Before | After | Why                                                                                                                                                       |
| -------------------------------------------- | ------ | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DRINK_PER_DIGESTION`                        | 1      | 8     | At 1 Drinking was under 1% of the meat kept. At 8 a drink-end Bite into a plain Boid takes in as fast as a Mass-1 Boid eats (`INTAKE_PER_DIGESTION`).     |
| `FEEDING_STYLE_CURVE_EXPONENT`               | 1.5    | 1.2   | A steeper slope towards drinking near the kill end. Within the curve test's limits: the herbivore Seed's 0.95 keeps 94% of its wound, 0.87 at the middle. |
| Plain carnivore Seed's `feedingStyle`        | 0.95   | 0.6   | Started at 0.95, no carnivore Species moved towards drinking. At 0.6 evolution takes carnivore Species either way. The herbivore Seed stays at 0.95.      |
| `GESTATION_PER_CAPACITY_FILL`                | 1      | 1.75  | With the capacity below, so that a banked Boid reaches its capacity: Energy Capacity binds.                                                               |
| `ENERGY_CAPACITY_PER_REPRODUCTION_ENERGY`    | 1.5    | 1.3   | The same. Gestation is 1.4 times as long as before (1.75 × 0.8 against 1 × 1).                                                                            |
| Speciation threshold (`DEFAULT_ENVIRONMENT`) | 0.08   | 0.06  | More seeds end with three Species in different Niches.                                                                                                    |

**What did not move:** `SWALLOW_MASS_RATIO` (0.2), `GESTATION_MASS_EXPONENT` (0.25), the Mass-1 anchors, `EATING_TIME_FIXED_SHARE` and every Niche rule. No Gut rule was stripped: the gate passed with Sated's reading and the whole-Mouthful check for Carcasses as they are, and nothing in the harness pointed at the Gut.

**The tally fix.** "Digestion paused at capacity" could not count in play. Upkeep is spent after Digestion, so a Boid banked at its capacity starts each tick a little under it: Digestion is cut to the room left, never stopped outright. The tally now counts every Boid-tick in which the capacity held Digestion back (332c8bf). What Digestion does is unchanged. Read with the fixed tally, the build before the retune holds Digestion back in 1.13%, 0.07%, 0.48%, 0.81% and 0.87% of Boid-ticks at 1× (Classic, Archipelago, Canyons, Oasis, Riverlands), not the 0.00% the section above reports.

### The retune log

Each candidate ran at 1× on all five Landscapes, seeds 1 to 5; those marked "all rates" also ran at 0.5× and 2×. "Niches" is the seeds with 3 Species in different Niches at 1× (Classic, Archipelago, Canyons, Oasis, Riverlands); the gate needs 4 of 5 on each. "Fall" is the median deepest fall at 1× over the 25 seeds. "Drinkers" counts drinker Species at 1×. Candidates up to c5 predate the tally fix, so their capacity readings are not given. "D" is `DRINK_PER_DIGESTION`, "e" the curve exponent, "carn" the carnivore Seed's Feeding style, "fill" `GESTATION_PER_CAPACITY_FILL`, "cap" the Energy Capacity multiple and "th" the Speciation threshold.

| Candidate | Change from the build before the retune | Niches        | Fall | Drinkers | Note                                                                         |
| --------- | --------------------------------------- | ------------- | ---- | -------- | ---------------------------------------------------------------------------- |
| before    | none                                    | 2, 4, 4, 5, 3 | 36%  | 0        | Classic and Riverlands fail                                                  |
| c1        | D 8, e 1.2                              | 4, 4, 4, 5, 4 | 41%  | 0        | all rates: the gate passes on all five. Drinking 2–4% of meat kept           |
| c2        | fill 2                                  | 0, 2, 3, 5, 3 | 23%  | 0        | the shallowest falls, the fewest Niches                                      |
| c3        | D 8, e 1.2, fill 2                      | 4, 1, 1, 3, 3 | 27%  | 0        |                                                                              |
| c4        | D 8, e 1.2, fill 1.5                    | 4, 3, 5, 3, 4 | 31%  | 0        |                                                                              |
| c5        | D 8, e 1.2, fill 3, cap 1.2             | 4, 0, 2, 4, 4 | 25%  | 0        |                                                                              |
| c6        | D 16, e 1.2                             | 2, 3, 4, 4, 4 | 38%  | 6        | capacity under 1.1%                                                          |
| c7        | D 8, e 1.2, carn 0.8                    | 5, 3, 4, 4, 5 | 34%  | 3        |                                                                              |
| c8        | D 8, e 1.2, carn 0.6                    | 4, 4, 3, 5, 5 | 35%  | 33       | Drinking 17–27% of meat kept                                                 |
| c9        | D 12, e 1.2, carn 0.8                   | 4, 3, 3, 4, 4 | 38%  | 9        |                                                                              |
| c10       | c9, fill 1.25                           | 4, 1, 4, 5, 5 | 40%  | 11       |                                                                              |
| c11       | c8, th 0.07                             | 4, 4, 5, 5, 4 | 33%  | 29       | all rates: the gate passes on all five. Capacity under 1% on every Landscape |
| c12       | c8, th 0.06                             | 5, 5, 5, 5, 4 | 34%  | 37       |                                                                              |
| c13       | c12, fill 1.5                           | 4, 4, 4, 4, 4 | 35%  | 26       | capacity in play                                                             |
| c14       | c12, `SWALLOW_MASS_RATIO` 0.25          | 4, 5, 3, 4, 5 | 46%  | 31       | no swallower; dropped                                                        |
| c15       | c12, fill 1.25, cap 1.3                 | 4, 5, 5, 5, 5 | 37%  | 42       |                                                                              |
| c16       | c12, fill 2                             | 3, 3, 2, 5, 4 | 34%  | 33       |                                                                              |
| **c17**   | **c12, fill 1.75, cap 1.3**             | 4, 5, 5, 5, 5 | 35%  | 38       | **all rates: the gate passes on all five; chosen**                           |
| c18       | c12, fill 2.5, cap 1.3                  | 3, 4, 5, 4, 5 | 37%  | 29       |                                                                              |
| c19       | c17, D 6                                | 4, 4, 4, 5, 5 | 38%  | 15       | Classic keeps carnivores in 4 of 5                                           |
| c20       | c17, carn 0.7                           | 5, 4, 4, 5, 4 | 41%  | 9        |                                                                              |
| c21       | D 8, e 1.2, fill 2, cap 1.3, th 0.06    | 3, 3, 4, 5, 5 | 37%  | 0        | the carnivore Seed at 0.95                                                   |
| c22       | c21, carn 0.8                           | 5, 4, 4, 5, 5 | 38%  | 1        |                                                                              |
| c23       | c21, carn 0.7                           | 5, 4, 5, 5, 5 | 37%  | 12       |                                                                              |
| c24       | c8, fill 1.75, th 0.07                  | 5, 5, 5, 3, 4 | 33%  | 29       |                                                                              |
| c25       | c8, fill 2, th 0.07                     | 5, 4, 3, 5, 5 | 36%  | 35       |                                                                              |
| c26       | D 8, e 1.2, carn 0.8, fill 2, th 0.07   | 4, 5, 3, 4, 3 | 31%  | 2        |                                                                              |

**How much is seed luck.** c1, c8 and c11 also ran on seeds 6 to 10 at 1×. They kept 3 Niches in 22, 21 and 22 of those 25 seeds, each failing one Landscape at 3 of 5. So a seed keeps 3 Niches about 85% of the time, and 4 of 5 on all five Landscapes is close to a coin toss for any of them. c17 kept 3 Niches in 24 of 25 seeds at 1×, the most of any candidate that passed at every rate.

**What the log shows:**

- **Drinking needs both a bigger drink and a carnivore Seed off the kill end.** A bigger drink alone (c1, c6) left it under 5% of meat kept, and no Species reached the drinker share until c6's drink of 16. With the carnivore Seed at 0.6 (c8 on), Drinking is about a quarter of the meat kept.
- **Longer Gestation trades Niches for shallower falls.** Fill 2 alone (c2) gave the shallowest falls of the retune, 23%, but 3 Niches in only 13 of 25 seeds. A lower Speciation threshold buys the Niches back.
- **With Drinking in play, longer Gestation no longer lowers the falls much** (c13, c16, c17, c18 all sit at 34% to 37%). The falls are the overshoot after tick 6,000, and drinkers keep more carnivores alive through a lean spell. On Oasis seed 5, for one, carnivores rose from 40 to 85 while herbivores fell from 367 to 152.
- **A larger Swallowing ratio (c14) made no swallower** and deepened the falls.

c17 was chosen: it passes the gate at every rate on all five Landscapes, with the most seeds keeping 3 Niches, drinkers on every Landscape, and Energy Capacity in play. Its median fall (35%) misses the aim. c11 had a shallower one (33%) and also passes, but kept 3 Niches in fewer seeds and left Energy Capacity under 1% on every Landscape.

### The gate

| Landscape   | Gate | No collapse, 1× | Food regrowth dial: mean Boids at the end, 0.5× / 1× / 2× | Crowding | Carnivores alive, 1× | 3 Species in different Niches, 1× | Commonest set of Niches, 1× |
| ----------- | ---- | --------------- | --------------------------------------------------------- | -------- | -------------------- | --------------------------------- | --------------------------- |
| Classic     | PASS | PASS            | 167 / 241 / 412                                           | PASS     | 5 of 5 seeds         | 4 of 5                            | 1 of 5 seeds                |
| Archipelago | PASS | PASS            | 246 / 377 / 1,131                                         | PASS     | 5 of 5               | 5 of 5                            | 2 of 5                      |
| Canyons     | PASS | PASS            | 171 / 303 / 763                                           | PASS     | 5 of 5               | 5 of 5                            | 1 of 5                      |
| Oasis       | PASS | PASS            | 146 / 261 / 569                                           | PASS     | 5 of 5               | 5 of 5                            | 1 of 5                      |
| Riverlands  | PASS | PASS            | 173 / 296 / 484                                           | PASS     | 5 of 5               | 5 of 5                            | 1 of 5                      |

Classic's Niche condition passes at 4 of 5, the bar itself: seed 1 ends with a grazer and a large drinker hunter only.

The carnivore and Niche conditions at the other rates, reported, not gated:

| Landscape   | Carnivores alive, 0.5× | 3 Niches, 0.5× | Carnivores alive, 2× | 3 Niches, 2× |
| ----------- | ---------------------- | -------------- | -------------------- | ------------ |
| Classic     | 4 of 5                 | 1 of 5         | 5 of 5               | 5 of 5       |
| Archipelago | 5 of 5                 | 2 of 5         | 2 of 5               | 2 of 5       |
| Canyons     | 4 of 5                 | 2 of 5         | 3 of 5               | 3 of 5       |
| Oasis       | 5 of 5                 | 3 of 5         | 5 of 5               | 4 of 5       |
| Riverlands  | 5 of 5                 | 5 of 5         | 5 of 5               | 5 of 5       |

Archipelago at 2× keeps carnivores in only 2 of 5 seeds (stage 3: 3, before the retune: 3), and Classic at 0.5× keeps 3 Niches in 1 of 5 (before: 3).

The Niche sets per seed at 1×, seeds 1 to 5:

- **Classic:** grazer + large drinker hunter; grazer + large scavenger + scavenger; drinker hunter + grazer + large drinker hunter; drinker scavenger + grazer + large drinker hunter; drinker hunter + drinker scavenger + grazer.
- **Archipelago:** grazer + large ambusher drinker hunter + large ambusher hunter + large drinker hunter + small grazer + small herding grazer; grazer + large drinker hunter + large hunter + small grazer (seeds 2 and 3); grazer + large drinker hunter + large hunter + small grazer + small herding grazer; grazer + large hunter + small grazer.
- **Canyons:** grazer + large drinker scavenger + large hunter; grazer + large drinker hunter + large drinker scavenger + large scavenger; drinker scavenger + grazer + herding grazer + large drinker hunter + large scavenger + scavenger; grazer + herding grazer + large grazer + large scavenger + scavenger; herding grazer + hunter + large drinker hunter + large scavenger + scavenger.
- **Oasis:** grazer + herding grazer + large grazer + scavenger; drinker scavenger + grazer + large drinker hunter + scavenger; drinker hunter + drinker scavenger + grazer + large grazer + scavenger; grazer + large grazer + large hunter; drinker hunter + drinker scavenger + grazer + large drinker hunter + large grazer + scavenger.
- **Riverlands:** drinker hunter + grazer + herding grazer + large drinker hunter + large drinker scavenger; drinker hunter + grazer + large drinker hunter; drinker scavenger + grazer + herding grazer + large grazer + large hunter + large scavenger; grazer + large hunter + large scavenger + scavenger + small grazer; grazer + herding grazer + large scavenger + scavenger.

### The deepest fall

The median and worst over the 5 seeds at each rate, with stage 3's and the build before the retune's in brackets:

| Landscape   | 0.5×                                            | 1×                               | 2×                               |
| ----------- | ----------------------------------------------- | -------------------------------- | -------------------------------- |
| Classic     | 29% / 38% (stage 3 26% / 31%; before 32% / 40%) | 35% / 54% (47% / 60%; 41% / 56%) | 59% / 61% (52% / 59%; 46% / 64%) |
| Archipelago | 18% / 21% (12% / 22%; 17% / 28%)                | 36% / 44% (20% / 29%; 24% / 52%) | 15% / 66% (16% / 39%; 65% / 77%) |
| Canyons     | 30% / 41% (34% / 49%; 19% / 29%)                | 24% / 47% (34% / 65%; 33% / 53%) | 41% / 72% (31% / 48%; 63% / 66%) |
| Oasis       | 33% / 43% (34% / 63%; 32% / 42%)                | 49% / 50% (28% / 59%; 44% / 75%) | 29% / 51% (40% / 59%; 35% / 76%) |
| Riverlands  | 32% / 42% (28% / 45%; 38% / 41%)                | 29% / 40% (32% / 57%; 39% / 42%) | 47% / 56% (35% / 64%; 48% / 68%) |

Each seed's fall at 1×:

| Landscape   | Seed 1 | Seed 2 | Seed 3 | Seed 4 | Seed 5 |
| ----------- | ------ | ------ | ------ | ------ | ------ |
| Classic     | 35%    | 54%    | 35%    | 31%    | 48%    |
| Archipelago | 31%    | 44%    | 37%    | 34%    | 36%    |
| Canyons     | 47%    | 41%    | 24%    | 23%    | 22%    |
| Oasis       | 27%    | 49%    | 35%    | 50%    | 50%    |
| Riverlands  | 38%    | 40%    | 24%    | 27%    | 29%    |

**Over the 25 seeds at 1×, the median deepest fall is 35%, against stage 3's 29% and 36% before the retune. The aim, a median below stage 3's, is missed.** The worst at 1× is 54% (Classic seed 2), against 65% and 75%: the worst falls are shallower than either. Classic, Canyons and Riverlands are shallower at 1× than stage 3; Archipelago and Oasis are deeper. The worst fall over all 75 runs is Canyons' 72% at 2×.

### Swallows, drinks and Deaths by cause

The mean per run over the 5 seeds:

| Landscape   | Rate | Deaths by wounds | Starvation (of which drunk dry) | Swallowing (= Swallows) | Drinks  |
| ----------- | ---- | ---------------- | ------------------------------- | ----------------------- | ------- |
| Classic     | 0.5× | 290              | 2,029 (183)                     | 25                      | 76,372  |
|             | 1×   | 563              | 3,386 (424)                     | 150                     | 200,928 |
|             | 2×   | 1,054            | 6,517 (889)                     | 590                     | 382,879 |
| Archipelago | 0.5× | 418              | 1,773 (162)                     | 732                     | 64,295  |
|             | 1×   | 574              | 2,586 (403)                     | 2,228                   | 177,920 |
|             | 2×   | 1,010            | 5,906 (209)                     | 1,657                   | 152,597 |
| Canyons     | 0.5× | 354              | 2,286 (196)                     | 108                     | 83,213  |
|             | 1×   | 713              | 4,272 (436)                     | 185                     | 195,225 |
|             | 2×   | 538              | 8,459 (510)                     | 874                     | 210,845 |
| Oasis       | 0.5× | 244              | 2,086 (237)                     | 12                      | 93,487  |
|             | 1×   | 628              | 3,745 (493)                     | 91                      | 220,705 |
|             | 2×   | 1,011            | 7,493 (879)                     | 146                     | 388,158 |
| Riverlands  | 0.5× | 333              | 2,174 (218)                     | 144                     | 84,224  |
|             | 1×   | 591              | 3,711 (467)                     | 363                     | 221,425 |
|             | 2×   | 1,054            | 7,127 (964)                     | 646                     | 434,002 |

The activity lines at 1×, mean over 5 seeds with the range of runs:

| Landscape   | Swallows per minute | Energy from Swallowing, % of meat kept | Drinks per minute      | Energy from drinking, % of meat kept | Drunk dry, % of Deaths | Kills per minute | A kill leaves a Carcass: carnivore Energy from kills, % of meat kept |
| ----------- | ------------------- | -------------------------------------- | ---------------------- | ------------------------------------ | ---------------------- | ---------------- | -------------------------------------------------------------------- |
| Classic     | 15.0 (7.50–40.6)    | 2.94 (1.40–7.74)                       | 20,093 (17,850–21,459) | 27.2 (22.8–33.0)                     | 10.4 (8.00–12.3)       | 56.3 (45.6–74.2) | 28.7 (23.4–33.1)                                                     |
| Archipelago | 223 (171–295)       | 39.9 (35.2–49.0)                       | 17,792 (13,483–21,015) | 26.6 (20.4–32.7)                     | 7.56 (5.69–10.1)       | 57.4 (30.2–85.0) | 33.8 (29.7–37.7)                                                     |
| Canyons     | 18.5 (4.50–33.0)    | 3.33 (0.81–6.58)                       | 19,522 (13,496–29,129) | 23.5 (20.0–29.2)                     | 8.54 (6.19–11.8)       | 71.3 (49.5–89.0) | 27.5 (20.1–32.8)                                                     |
| Oasis       | 9.06 (1.30–32.1)    | 1.71 (0.13–6.07)                       | 22,070 (15,303–28,157) | 24.1 (21.3–29.5)                     | 11.0 (8.17–13.8)       | 62.8 (40.8–73.9) | 30.0 (26.0–36.3)                                                     |
| Riverlands  | 36.3 (11.6–64.2)    | 6.08 (0.70–12.5)                       | 22,142 (16,928–25,882) | 25.8 (22.0–34.4)                     | 10.0 (8.23–14.2)       | 59.1 (44.6–83.1) | 27.7 (23.0–33.9)                                                     |

**Drinking is in play on every Landscape at every rate:** about a quarter of the meat kept at 1×, up from under 1%. The harness flags no Drinking measure anywhere.

**Drinking kills about as often as wounds do.** At 1×, Boids drunk dry (403 to 493 a run) are 8% to 11% of Deaths, against 563 to 713 Deaths by wounds. Before the retune, drunk dry was about 2% of Deaths, at most 3%. Kills per minute (Deaths by wounds) roughly halved against the build before the retune (Classic 56 against 123, Archipelago 57 against 105), as drinkers take part of what killers did. This is a point to watch against the spec's anti-goal, "a drinker that kills as well as a killer does".

**Swallowing is much as before, but for Canyons:** 40% of the meat kept on Archipelago at 1× (52% before), 2% to 6% elsewhere. Canyons fell from 13% to 3.3%.

**"A kill leaves a Carcass" isn't like for like with stage 3's "Kill, then eat".** Task 6 renamed the measure, and it now reads the Food Web's sums: a kill is eaten as a Carcass from the next tick, not on the killing tick.

### Swallowers and drinkers

At 1×: **no swallower, and 38 drinker Species in 18 of the 25 seeds**, on every Landscape.

- **Classic** (10, in seeds 1, 3, 4, 5): seed 1 Blue II and Blue VI (large drinker hunters); seed 3 Blue II (large drinker hunter), Blue III and Blue V (drinker hunters); seed 4 Blue II (drinker scavenger), Blue IV and Blue VIII (large drinker hunters); seed 5 Blue IV (drinker hunter), Blue VI (drinker scavenger).
- **Archipelago** (6, in seeds 1 to 4): seed 1 Sand IV and Sand VI (large drinker hunters), Sand V (large ambusher drinker hunter); seed 2 Teal V; seed 3 Coral III; seed 4 Sand II (large drinker hunters).
- **Canyons** (7, in seeds 1, 2, 3, 5): seed 1 Sand IV (large drinker scavenger); seed 2 Teal and Teal IV (large drinker hunters), Teal VII (large drinker scavenger); seed 3 Coral (large drinker hunter), Coral IV (drinker scavenger); seed 5 Coral VIII (large drinker hunter).
- **Oasis** (7, in seeds 2, 3, 5): seed 2 Teal V (drinker scavenger), Teal VIII (large drinker hunter); seed 3 Coral (drinker hunter), Coral V (drinker scavenger); seed 5 Coral (large drinker hunter), Coral II (drinker hunter), Coral V (drinker scavenger).
- **Riverlands** (8, in seeds 1, 2, 3): seed 1 Sand VI (large drinker scavenger), Sand VII (drinker hunter), Sand VIII and Sand IX (large drinker hunters); seed 2 Teal and Teal VIII (drinker hunters), Teal VII (large drinker hunter); seed 3 Coral III (drinker scavenger).

The highest share of what a living Species kept that it swallowed, and that it drank:

| Landscape   | Swallowed, 0.5×         | Swallowed, 1×             | Swallowed, 2×           | Drunk, 0.5×            | Drunk, 1×                | Drunk, 2×                |
| ----------- | ----------------------- | ------------------------- | ----------------------- | ---------------------- | ------------------------ | ------------------------ |
| Classic     | 6.2% (seed 3 Blue IV)   | 9.7% (seed 4 Blue IV)     | 39.5% (seed 2 Blue III) | 37.8% (seed 3 Blue IV) | 53.0% (seed 3 Blue V)    | 46.9% (seed 5 Blue)      |
| Archipelago | 79.6% (seed 4 Sand)     | 85.3% (seed 5 Coral IV)   | 56.2% (seed 1 Sand)     | 10.0% (seed 2 Teal II) | 61.9% (seed 1 Sand V)    | 45.2% (seed 1 Sand IV)   |
| Canyons     | 55.2% (seed 5 Coral II) | 24.6% (seed 5 Coral VIII) | 51.6% (seed 1 Sand II)  | 32.0% (seed 1 Sand V)  | 40.0% (seed 2 Teal)      | 45.4% (seed 1 Sand VI)   |
| Oasis       | 5.0% (seed 4 Sand III)  | 22.2% (seed 4 Sand V)     | 6.1% (seed 4 Sand II)   | 32.1% (seed 1 Sand IV) | 39.6% (seed 2 Teal VIII) | 65.7% (seed 1 Sand VIII) |
| Riverlands  | 53.4% (seed 5 Coral V)  | 47.2% (seed 4 Sand II)    | 79.1% (seed 3 Coral IV) | 56.9% (seed 1 Sand)    | 55.6% (seed 2 Teal VIII) | 41.2% (seed 5 Coral)     |

**The aim of at least one swallower is missed.** The highest swallowed share at any rate is 85.3%, under the 95% share. The share was not lowered: it is the retune's last lever before reporting the gate blocked, and the gate passed without it. **The aim of at least one drinker is met**, at every rate.

### Digestion held back at capacity, and Gestation

**Digestion paused at capacity** (with the fixed tally), % of Boid-ticks, mean over 5 seeds:

| Landscape   | 0.5× | 1×   | 2×   |
| ----------- | ---- | ---- | ---- |
| Classic     | 4.64 | 5.60 | 5.77 |
| Archipelago | 0.85 | 1.29 | 0.64 |
| Canyons     | 3.99 | 3.90 | 2.83 |
| Oasis       | 5.52 | 5.29 | 5.14 |
| Riverlands  | 5.15 | 5.59 | 5.89 |

**The aim "Energy Capacity binds" is met:** the harness flags it as in play on every Landscape (a run at 1% or more). Before the retune, read with the fixed tally, it was 0.07% to 1.13% at 1×.

**Boids waiting on Gestation** with Energy enough to reproduce, % of Boid-ticks, mean over 5 seeds:

| Landscape   | 0.5× | 1×   | 2×   |
| ----------- | ---- | ---- | ---- |
| Classic     | 12.2 | 14.1 | 14.4 |
| Archipelago | 4.47 | 6.00 | 2.93 |
| Canyons     | 11.6 | 11.7 | 8.71 |
| Oasis       | 14.0 | 13.9 | 13.4 |
| Riverlands  | 13.6 | 14.5 | 15.1 |

Up from 2% to 10% before the retune, since Gestation is 1.4 times as long.

### Power, Runaway Traits and the other criteria

All reported at 1×, not gated.

| Landscape   | Power: seeds in balance | Before | Runaway size or sprint speed Traits | Before | Seeds split by size | Speciations a run | Foundings alive 2 minutes later |
| ----------- | ----------------------- | ------ | ----------------------------------- | ------ | ------------------- | ----------------- | ------------------------------- |
| Classic     | 5 of 5                  | 5      | 9                                   | 5      | 1 of 5              | 10.4              | 33 of 39 (85%)                  |
| Archipelago | 2 of 5                  | 3      | 5                                   | 9      | 2 of 5              | 8.4               | 17 of 26 (65%)                  |
| Canyons     | 3 of 5                  | 3      | 4                                   | 3      | 0 of 5              | 8.6               | 33 of 39 (85%)                  |
| Oasis       | 3 of 5                  | 5      | 3                                   | 2      | 1 of 5              | 9.8               | 30 of 37 (81%)                  |
| Riverlands  | 4 of 5                  | 3      | 7                                   | 6      | 4 of 5              | 10.4              | 32 of 38 (84%)                  |

- **Size endings:** herbivores split by size in 8 of 25 seeds (before: 3), most on Riverlands (seeds 2 to 5). Median herbivore Mass: Classic 1.20, Archipelago 0.50, Canyons 1.03, Oasis 1.49, Riverlands 0.97. Medium endings: Classic 1, Canyons 4, Oasis 1.
- **Foundings:** 8.4 to 10.4 Speciations a run (before: 3.4 to 6.8), with the lower Speciation threshold. Between 65% and 85% of judged foundings are alive two minutes later (before: 57% to 88%).
- **Ambushers and endurance hunters:** two ambushers, both on Archipelago seed 1 (Sand, "large ambusher hunter", and Sand V, "large ambusher drinker hunter"). No endurance hunter.

### The kill rate

`carnivoreGainsFromAKill` over Random Seeds 1 to 100, by a throwaway `tsx` script: **50 of 100 on arm64, 47 on x64** (seeds 1 to 40: 20 and 18, against the kill test's bar of 14). Stage 3's was 49 and Task 6's 39. The build before the retune gains in 41 of 100 (seeds 1 to 40: 15) by the same helper on arm64.

**The helper counts only kills.** A gain needs Energy kept from Boids the carnivore killed: the Carcasses of its kills, Bitten to Death or drunk dry, and the Boids it swallowed. A drink from a Boid it leaves alive doesn't count. Counting drinks as well, as the helper did before the task review, the carnivore Seed at Feeding style 0.6 gained from its first drink, in 96 of 100 seeds (97 on x64), whether or not it ever killed.

**These aren't like for like with stage 3's.** Stage 3 counted a rise in Energy after a kill eaten on the killing tick. Now a kill is eaten as a Carcass from the next tick, a kill can be a Swallow or a Boid drunk dry, and the carnivore Seed starts at Feeding style 0.6, so its Bites wound at 54% of a kill-end Bite's.

### Before and after

| Headline (at 1× unless marked)                                        | Stage 3 (a096955)                                                                                   | Before the retune (3f19346)               | After the retune (6f5bfee)           |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------ |
| Gate (option C), Classic / Archipelago / Canyons / Oasis / Riverlands | PASS / FAIL / FAIL / PASS / PASS (option C applied after the fact; its own gate passed on all five) | FAIL / PASS / PASS / PASS / FAIL          | **PASS / PASS / PASS / PASS / PASS** |
| Median deepest fall over 25 seeds (worst)                             | 29% (65%)                                                                                           | 36% (75%)                                 | 35% (54%)                            |
| Carnivores alive                                                      | 5 of 5 on every Landscape                                                                           | 5 of 5 on every Landscape                 | 5 of 5 on every Landscape            |
| Seeds with 3 Niches (of 5)                                            | 5, 3, 3, 5, 5                                                                                       | 2, 4, 4, 5, 3                             | 4, 5, 5, 5, 5                        |
| Distinct Niche sets (of 5)                                            | 5, 4, 4, 5, 5                                                                                       | 5, 5, 5, 4, 5                             | 5, 4, 5, 5, 5                        |
| Swallower / drinker Species                                           | no labels                                                                                           | 0 / 0                                     | 0 / 38 (in 18 of 25 seeds)           |
| Mean Boids at the end, 1×                                             | 273, 475, 316, 293, 315                                                                             | 248, 442, 286, 278, 332                   | 241, 377, 303, 261, 296              |
| Mean Boids at the end, 2×                                             | 605, 1,061, 705, 589, 681                                                                           | 548, 903, 548, 503, 443                   | 412, 1,131, 763, 569, 484            |
| Drinking, % of meat kept                                              | none                                                                                                | 0.10–0.21                                 | 23.5–27.2                            |
| Digestion paused at capacity, % of Boid-ticks                         | 0.00 (old tally)                                                                                    | 0.00 (old tally); 0.07–1.13 (fixed tally) | 1.29–5.60                            |
| Kill rate, seeds 1 to 100                                             | 49                                                                                                  | 41 (kills only; 57 counting drinks)       | 50 (x64: 47)                         |

Lists of five are Classic, Archipelago, Canyons, Oasis, Riverlands. Stage 3's gate verdicts apply option C to its rows, as the section above does: Archipelago and Canyons kept 3 Niches in only 3 of 5 seeds.

### Seeded tests on arm64 and x64

The core isn't bit-identical across machines (#105), and CI is x64. The seeded tests this task added or touched, and the scenario tests the retune could move, were run on both: on arm64 by `npm test`, on x64 by bundling each test file with a vitest stand-in and running it on an x64 Node under Rosetta.

| Test                                                              | arm64                                       | x64               |
| ----------------------------------------------------------------- | ------------------------------------------- | ----------------- |
| The default World keeps carnivores alive in at least 4 of 5 seeds | 5 of 5 (47 to 77 carnivores at tick 20,000) | 5 of 5 (41 to 71) |
| The kill test, at least a third of seeds 1 to 40                  | 20 of 40 (bar 14)                           | 18 of 40          |
| Archipelago, at least 2 Species in 4 of 5 seeds at tick 20,000    | 5 of 5 (2 to 5 Species)                     | 5 of 5 (3 to 6)   |
| Canyons, the same                                                 | 5 of 5 (5 to 7)                             | 5 of 5 (3 to 7)   |
| Oasis and Riverlands scenario tests                               | pass                                        | pass              |
| The rest of `defaultWorld.test.ts`                                | pass                                        | pass              |

Each carnivore-survival World takes 10 to 13 seconds on arm64 and x64 alike, well under CI's 120-second timeout.
