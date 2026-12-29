# Size balance baseline

## Mechanism check

Tasks 2–5 are in (absolute Power pricing, Reproduction Energy at Mass^0.75, a fixed part of Eating Time at `EATING_TIME_FIXED_SHARE` 0.5, the harness's size-endings line). Nothing else changed: the Food bands are not built yet. This check asks whether those mechanisms alone let a small and a big herbivore Species coexist (a split: two established herbivore Species at least 2.5× apart in Mass).

Every run is `npm run balance -- --landscape <name> --seeds 1,2,3,4,5 --rates 1` (5 Random Seeds, 36,000 ticks, 1× only). Machine: arm64 (`uname -m`). Commit: 5a7d913. Outputs are kept outside the repo, in the scratchpad.

### Results at 1×

| Run | Speciations a run | Splits | Medium endings (seeds) | Median herbivore Mass | Mean Boids at the end | Carnivores alive | Runaway size or speed Traits |
| --------------------------- | ------ | ---------------------- | --------------------- | --------------------- | ---------------- | ---------------------------- |
| Classic, fixed part 0.5 | 1.6 | none | 1, 2, 3, 4 | 1.26 | 278 | 5 of 5 | 2 |
| Oasis, fixed part 0.5 | 0.0 | none | 1, 2, 3, 4, 5 | 1.40 | 336 | 5 of 5 | 2 |
| Archipelago, fixed part 0.5 | 0.0 | none | 3 | 0.42 | 482 | 4 of 5 | 5 |
| Classic, probe 0.25 | 0.0 | none | 1, 2, 3, 4, 5 | 1.05 | 277 | 5 of 5 | 2 |
| Classic, probe 0.75 | 0.4 | none | 1, 2, 3, 4, 5 | 1.31 | 325 | 5 of 5 | 3 |
| Classic, threshold 0.145 | 16.8 | seed 5 (0.78, 2.57) | 1, 2, 3, 4 | 1.05 | 325 | 5 of 5 | 5 |
| Classic, threshold 0.10 | 115.2 | seed 5 (0.65, 2.48, 2.04) | 1, 3, 4 | 1.51 | 316 | 5 of 5 | 6 |

Stage 2 (its after-retune section, 1×) for the same Landscapes: mean Boids 795 (Classic), 669 (Oasis), 845 (Archipelago); Runaway size or speed Traits 8, 10 and 15. Mean Boids and Runaway Traits both fell sharply.

The two threshold probes ran Classic with the harness's `--threshold` flag, no code change, and the fixed part at 0.5. The default threshold is 0.19. Established herbivore Masses per seed (the harness prints one number per seed, so each seed held a single established herbivore Species):

- Classic: 1.20, 0.92, 1.50, 1.26, 2.65 (seed 5 "other": Coral split into many tiny lineages, none established besides the first).
- Oasis: 1.11, 1.76, 0.98, 1.40, 1.67.
- Classic threshold 0.145: 1.13, 0.97, 1.88, 0.78, and 0.78 + 2.57 (seed 5, split). Threshold 0.10: 0.83, 2.04, 1.10, 1.51, and 0.65 + 2.48 + 2.04 (seed 5, split).
- Archipelago: 0.42, 0.39, 0.53, 0.44, 0.33 (all small; seed 5 ended with one Species Family).
- Classic probe 0.25: 1.90, 1.05, 0.94, 0.79, 1.94. Probe 0.75: 1.53, 1.31, 1.29, 0.71, 1.59.

### Did any seed split?

**Not at the default threshold, but only because Speciation had almost stopped.** At 0.19 the runs had about 0 Speciations a run (0.0 to 1.6), so almost no second herbivore Species formed (Classic seed 5 had 8 Speciations, none of them established at the end), and those runs could not test the mechanism. Each seed ended with one established herbivore Species, in Masses from 0.33 to 2.65.

With the Speciation threshold lowered, **Classic splits**: at 0.145 (16.8 Speciations a run) seed 5 ends with established herbivore Masses 0.78 and 2.57, 3.3× apart; at 0.10 (115 a run, in bursts) seed 5 ends with 0.65 and 2.48 (and a third at 2.04). The other seeds stay medium. A split in one seed of five, with medium in the rest, is the varied coexistence the spec wants.

### What the probes showed

- Moving the fixed part of Eating Time to 0.25 or 0.75 changed little: median herbivore Mass 1.05, 1.26, 1.31, and no splits, but Speciation was still near zero, so these probes are weak evidence either way.
- Lowering the Speciation threshold is what let a split appear. It is a lever for the retune (Task 9).

### Caveats

- Classic is the mixed-Food Landscape (two bushes and eight crumb Patches), so the threshold probes ran on mixed Food. Oasis and Archipelago were not probed with a lower threshold.
- Archipelago's herbivores drifted small (median 0.42), the opposite of stage 2's runaway to big.
- Only 1× was run, so the Food regrowth dial and the crowding gate over all rates are not judged here (the 1× gate lines, ≥2 Species alive, no collapse and the mean Boids cap, all pass on the three Landscapes).

### Verdict

The first runs, at the default threshold, had almost no Speciation and so could not split. With a lower threshold Classic splits, so the mechanism check **passes, on condition that the Speciation threshold is lowered**, and that threshold is a lever for the retune (Task 9). The check did not isolate the fixed part of Eating Time's own contribution: every threshold probe ran with the fixed part at 0.5, and the fixed-part probes ran at the default threshold, where nothing could split. The retune isolates it (below, "Does the fixed part of Eating Time help splits?").

## The retune

Everything is in (Tasks 1–8: absolute Power pricing, reproduction Energy at Mass^0.75, the fixed part of Eating Time, the size-endings line and the crowding gate, the Food bands, Canyons' medium Food), then retuned once.

Every run is `npm run balance -- --landscape <name>` with 5 Random Seeds, 36,000 ticks and Food regrowth 0.5×, 1× and 2×, unless it says otherwise. The final runs were on 6f72ec4 (the tunables moved in e8889ba; 6f72ec4 changes only a test), on arm64 (`uname -m`). The core's determinism differs between arm64 and x64 (issue #105). Outputs are kept outside the repo, in the scratchpad.

### Before the retune

On a171196, the build with every rule in and no number moved. The gate passed on all five Landscapes, but **no seed split**: at the Speciation threshold of 0.19 there were 0 to 2.4 Speciations a run, so every seed ended with one established herbivore Species.

| Landscape   | Gate | Mean Boids at the end, 0.5× / 1× / 2× | Speciations a run, 1× | Splits | Medium endings | Median herbivore Mass |
| ----------- | ---- | ------------------------------------- | --------------------- | ------ | -------------- | --------------------- |
| Classic     | PASS | 184 / 348 / 616                       | 2.4                   | 0      | 5              | 1.27                  |
| Archipelago | PASS | 250 / 390 / 1,234                     | 0.0                   | 0      | 1              | 0.45                  |
| Canyons     | PASS | 203 / 316 / 925                       | 0.0                   | 0      | 5              | 0.71                  |
| Oasis       | PASS | 196 / 331 / 580                       | 0.0                   | 0      | 5              | 1.20                  |
| Riverlands  | PASS | 201 / 346 / 746                       | 0.4                   | 0      | 5              | 1.12                  |

So 0 of 25 split, 21 of 25 ended medium, and the medians spanned 2.8×. Only splits needed tuning.

### Retune log

Each change, its reason and its effect. Splits and medium endings are of 25 seeds at 1× unless it says otherwise. Probes that ran only Classic and Riverlands (the two mixed-Food Landscapes, where splits happened) used Random Seeds 1–10 at 1×.

1. **Speciation threshold 0.19 → 0.145** (harness `--threshold`, no code change). _Why:_ the mechanism check found Speciation had all but stopped at 0.19, so no second Species could form. _Effect:_ 2 splits (Classic seed 2, 1.45 and 0.46; Riverlands seed 3, 0.56 and 2.48), 18 medium, medians spanning 2.9×, gate PASS on all five, 8 to 35 Speciations a run at 1×.
2. **Threshold 0.165 and 0.13**, to bracket it. _Effect:_ 0.165 gave 0 splits (22 medium); 0.13 gave 1 split (Oasis seed 4) and up to 105 Speciations a run at 2× (Riverlands). Neither beat 0.145.
3. **The fixed part of Eating Time 0.5 → 0.75, and 0.6**, at 0.145. _Why:_ at a bush, the Energy taken in per tick of eating, against Upkeep, grows as Mass^0.25 / (fixed + (10 − fixed) × Mass^0.5) ticks, which peaks at Mass (share / (1 − share))²: at a half that is Mass 1, so bushes favoured a medium Boid, not a big one. 0.6 puts the peak at 2.25 and 0.75 at 9. _Effect:_ 0.75 gave 0 splits, and Archipelago lost its carnivores in one seed (2 Species in 4 of 5, the gate's minimum). 0.6 gave 0 splits but raised the medians (Classic 1.25 → 1.66, Oasis 1.28 → 1.60). Alone, neither made splits.
4. **Crumbs 0.5 → 0.25 of a Mass-1 Mouthful** (`CRUMB_RICHNESS_MOUTHFULS`: Classic's eight poor Patches, Archipelago, Oasis' crumbs, Riverlands' poor stretch, and Fertile Ground), at 0.145. _Why:_ crumbs lean further to small Boids, and a medium Boid pays the fixed part of Eating Time for less on each. _Effect:_ 2 splits, both on Classic (1.60 and 0.35; 2.58 and 0.50), 14 medium, Archipelago's herbivores down to 0.32, Riverlands ending all-small or all-big seed by seed. At threshold 0.155 instead: 0 splits.
5. **Crumbs 0.25 and the fixed part 0.6 together**, at 0.145. _Effect:_ **3 splits** (all on Riverlands: 0.82 and 2.41, 0.45 and 1.61, 0.89 and 3.27), 16 medium, medians spanning 5.0×, gate PASS on all five, the most Boids 1,567 (Archipelago at 2×). This is the final candidate.
6. **How much of that is luck: Random Seeds 6–10 at 1×** on all five Landscapes. _Effect:_ the final candidate split in 0 of these 25 seeds (19 medium); crumbs 0.25 alone with the fixed part at 0.5 split in 1 (Classic seed 9). Over 50 seeds the two tie, 3 splits each: **about 6% of seeds split**, so the final candidate's 3 of 25 on the gate's seeds is the lucky end of chance.
7. **Other levers, on Classic and Riverlands** (crumbs 0.25, fixed part 0.6). Reproduction Energy at Mass^0.85 instead of 0.75: 2 splits of 20. Mutation rate 0.07: 6 of 20, but 133 and 99 Speciations a run at 1× and one burst of 448 (Classic seed 6), and 13 Runaway Traits per Landscape; with the threshold raised to keep Speciation down, 0.07 split no more than 0.05 (0.165: 2 of 20; 0.18: 1 of 20). So splits follow how many Species are founded more than the Mutation rate itself. Threshold 0.135: 3 of 20; 0.125: 5 of 20.
8. **Thresholds 0.125 and 0.135 in full** (crumbs 0.25, fixed part 0.6). _Effect:_ 0.125 gave 2 splits of 25 and Speciation bursts at 2× (232 a run in Classic, one seed 423); 0.135 gave 1 split. Neither beat 0.145, so **0.145 stays**.

Not moved: `POWER_MASS_EXPONENT` (0), `REPRODUCTION_MASS_EXPONENT` (0.75), `FOOD_BANDS` (1 and 4 Mouthfuls), the bushes (10 Mouthfuls), Canyons' medium Food (2 Mouthfuls), the Mutation rate (0.05), `NICHE_RULES` and every Mass-1 anchor. The gate passed after every change, so no number was moved for it.

### Does the fixed part of Eating Time help splits?

At the final tunables (threshold 0.145, crumbs 0.25), Classic and Riverlands over Random Seeds 1–10 at 1×, with only the fixed part changed (a local probe, not committed):

| Fixed part | Classic, seeds 1–5 | Classic, seeds 6–10 | Riverlands, seeds 1–10 | Splits of 20 | Medium of 20 |
| ---------- | ------------------ | ------------------- | ---------------------- | ------------ | ------------ |
| 0 (none)   | 0                  | 0                   | 0                      | 0            | 18           |
| 0.5        | 2                  | 1                   | 0                      | 3            | 12           |
| 0.6 (kept) | 0                  | 0                   | 3                      | 3            | 16           |

On Classic's seeds 1–5 alone, the comparison the check asked for, the tuned fixed part and none both split 0 times, so that comparison shows nothing. Over the 20 seeds, no fixed part split 0 times against 3 at either value. **That points to the fixed part helping splits, but it is not established**: 0 of 20 against 3 of 20 is within chance (about one in nine). Without the fixed part, more seeds end medium (18 of 20), which is what it is for: without it no Food size pushes Boids away from the middle.

### The gate, after the retune

| Landscape   | Gate | 2 Species alive, 1× | No collapse | Food regrowth dial: mean Boids at the end, 0.5× / 1× / 2× | Crowding: under 2,000 at every rate |
| ----------- | ---- | ------------------- | ----------- | --------------------------------------------------------- | ----------------------------------- |
| Classic     | PASS | 5 of 5 seeds        | PASS        | 179 / 339 / 847                                           | PASS                                |
| Archipelago | PASS | 5 of 5              | PASS        | 285 / 566 / 1,567                                         | PASS                                |
| Canyons     | PASS | 5 of 5              | PASS        | 184 / 328 / 993                                           | PASS                                |
| Oasis       | PASS | 5 of 5              | PASS        | 202 / 379 / 603                                           | PASS                                |
| Riverlands  | PASS | 5 of 5              | PASS        | 193 / 363 / 717                                           | PASS                                |

### Per Landscape, after the retune

Established herbivore Masses per seed at 1×, as the harness prints them (`m` medium, `S` split, `o` other: neither, such as one Species below Mass 0.5).

| Landscape   | Seed 1 | Seed 2 | Seed 3       | Seed 4       | Seed 5       | Median herbivore Mass | Speciations a run, 0.5× / 1× / 2× |
| ----------- | ------ | ------ | ------------ | ------------ | ------------ | --------------------- | --------------------------------- |
| Classic     | 1.37 m | 1.81 m | 1.61 m       | 0.88 m       | 1.75 m       | 1.61                  | 3.2 / 18.8 / 59.8                 |
| Archipelago | 0.32 o | 0.30 o | 0.32 o       | 0.25 o       | 0.34 o       | 0.32                  | 0.4 / 16.8 / 7.6                  |
| Canyons     | 1.17 m | 0.85 m | 0.72 m       | 1.21 m       | 0.98 m       | 0.98                  | 5.6 / 13.4 / 44.8                 |
| Oasis       | 1.35 m | 1.11 m | 0.98 m       | 1.72 m       | 2.26 o       | 1.35                  | 3.6 / 14.6 / 48.4                 |
| Riverlands  | 1.78 m | 1.53 m | 0.82, 2.41 S | 0.45, 1.61 S | 0.89, 3.27 S | 1.57                  | 7.0 / 35.0 / 78.2                 |

The other criteria at 1×, as the harness reported them:

| Landscape   | Carnivores alive | Runaway size or speed Traits                                                                          | Power criterion (90–110 in 75% of Species)                                           | Sets of Niches (distinct of 5)                                                                                                                                                        |
| ----------- | ---------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Classic     | 5 of 5           | 3: seed 4 Coral size, seed 4 Blue size, seed 5 Coral speedRating                                      | FAIL: seed 1 Blue, Coral XXXV; seed 2 Blue VII                                       | 3: grazer + scavenger (3); grazer + large grazer + scavenger + small grazer; grazer + large hunter + large scavenger + scavenger                                                      |
| Archipelago | 4 of 5           | 5: every seed's herbivore size                                                                        | FAIL: seed 1 Sand; seed 3 Violet XVIII, Violet XIX; seed 4 Teal XXXIV; seed 5 Coral  | 4: hunter + small grazer + small herding grazer (2); scavenger + small herding grazer; small herding grazer; large hunter + small herding grazer                                      |
| Canyons     | 5 of 5           | 2: seed 1 Sand size, seed 3 Violet size                                                               | FAIL: seed 3 Violet XVII; seed 4 Teal XV, Teal XVIII; seed 5 Coral                   | 4: grazer + scavenger (2); herding grazer + scavenger; grazer + hunter + large scavenger; grazer + hunter                                                                             |
| Oasis       | 5 of 5           | 5: seed 1 Sand size, seed 2 Teal size, seed 3 Violet size, seed 3 Coral size, seed 5 Blue speedRating | FAIL: seed 2 Blue XXXVI, Blue XXXVIII, Blue XL; seed 5 Coral                         | 5: herding grazer + scavenger; grazer + herding grazer + scavenger + small grazer; herding grazer + scavenger + small grazer; grazer + scavenger; large grazer + scavenger            |
| Riverlands  | 5 of 5           | 4: seed 2 Blue speedRating, seed 3 Violet size, seed 4 Teal size, seed 5 Blue size                    | FAIL: seed 1 Lime XIX; seed 3 Coral; seed 4 Teal XLIII; seed 5 Blue XI, Blue XXXVIII | 5: grazer + scavenger; grazer + large hunter + scavenger; grazer + large grazer + scavenger; grazer + hunter + small herding grazer; grazer + large grazer + scavenger + small grazer |

The Power criterion fails everywhere because Species founded by Speciation, many of a Boid or two, often sit outside 90–110; the founding Species mostly sit within it.

## Before against after: size balance

Stage 2 after its retune (its baseline's final section) against this stage after its retune, both at 1× unless it says otherwise. Landscapes in the order Classic, Archipelago, Canyons, Oasis, Riverlands. Stage 2 had no size-endings line; its figures here are read from its seed endings, which give every herbivore Species' Mass but not its population, so "established" can't be applied to them.

| Measure (at 1×)                            | Stage 2, after the retune                                                                           | Size balance, after the retune                                                               |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Stage gate (with crowding)                 | passes on all five without crowding; crowding fails in Archipelago (5,426 at 2×)                    | passes on all five, crowding included                                                        |
| Runaway size or speed Traits               | 51 (46 size, 5 speed)                                                                               | **19** (16 size, 3 speed): Classic 3, Archipelago 5, Canyons 2, Oasis 5, Riverlands 4        |
| Mean Boids at the end, 1×                  | 795, 845, 666, 669, 712                                                                             | **339, 566, 328, 379, 363**                                                                  |
| Mean Boids at the end, 2×                  | 1,460, 5,426, 1,162, 938, 1,358                                                                     | **847, 1,567, 993, 603, 717**                                                                |
| Seeds that split (of 25)                   | none measured; at most 2 read from the endings (Canyons and Riverlands seed 5, populations unknown) | **3** (Riverlands seeds 3, 4 and 5); about 6% of seeds over 50                               |
| Seeds that end medium (of 25)              | about 9 read from the endings                                                                       | **16** (Classic 5, Archipelago 0, Canyons 5, Oasis 4, Riverlands 2)                          |
| Median herbivore Mass, lowest and highest  | Archipelago about 0.19, Oasis about 0.54 (about 2.8×)                                               | **Archipelago 0.32, Classic 1.61 (5.0×)**                                                    |
| Carnivores alive (seeds)                   | 24 of 25 (Classic 4)                                                                                | 24 of 25 (Archipelago 4)                                                                     |
| Distinct sets of Niches across 5 seeds     | 4, 2, 4, 3, 4 (17)                                                                                  | 3, 4, 4, 5, 5 (21)                                                                           |
| Seeds with 3 Species in different Niches   | 0, 0, 2, 0, 1 (3)                                                                                   | 2, 2, 1, 2, 4 (11)                                                                           |
| Speciations a run (Classic, 1×)            | 2.0                                                                                                 | 18.8                                                                                         |
| Power criterion (90–110 in 75% of Species) | passes in 4 of 5 Landscapes (fails in Archipelago)                                                  | **passes in 0 of 5**: fails on every Landscape, on short-lived Species founded by Speciation |

**What moved.** Boid counts at 1× fell back to stage 1's (365, 492, 365, 391, 373) or below, except Archipelago (566), and at 2× every Landscape is under the hot path's 2,000: Archipelago's 5,426 is 1,567. Runaway size or speed Traits fell from 51 to 19. Herbivores no longer shrink everywhere: they end medium on Classic, Canyons and Oasis, small on Archipelago, and from small to big on Riverlands, so the Landscapes now lean different ways, 5× apart at the medians. Niche variety rose, mostly from Species founded late in a run.

**What didn't.** **Splits are rare.** 3 of the 25 gate seeds split, meeting the aim exactly, but all on Riverlands, and on Random Seeds 6–10 none did: about 6% of seeds split, not the 12% the aim implies. Classic, built as the Landscape most likely to split, split in none of its gate seeds after the retune (with the fixed part at 0.5 it split in 2 of 5, and Riverlands in none). Speciation is far commoner (18.8 a run on Classic against 2.0), most of it Species of a Boid or two that soon die, and the Power criterion now fails on every Landscape because of them. Archipelago has no medium endings: all five end with one small herbivore Species (0.25–0.34), which is its lean, but it counts as neither.

### Size endings against the aims

- **At least 3 of 25 seeds split:** met, 3 (Riverlands seeds 3, 4, 5), but by luck: 0 of the next 25.
- **At least 3 of 25 end medium:** met, 16.
- **Landscape medians span at least 2×:** met, 5.0× (Archipelago 0.32 to Classic 1.61).
- **Runaway size falls against stage 2's 51:** met, 19.
- **Boid counts at 1× fall back towards stage 1's:** met everywhere but Archipelago (566 against 492).
- **Anti-goal, a World where only one Landscape ever splits:** currently hit. Every split in the 50 seeds at the final tunables is on Riverlands; the fixed part at 0.5, which tied it at 3 splits, split only on Classic.
