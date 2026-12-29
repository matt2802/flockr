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
