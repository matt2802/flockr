# Size balance baseline

## Mechanism check

Tasks 2–5 are in (absolute Power pricing, breeding Energy at Mass^0.75, a fixed part of Eating Time at `EATING_TIME_FIXED_SHARE` 0.5, the harness's size-endings line). Nothing else changed: the Food bands are not built yet. This check asks whether those mechanisms alone let a small and a big herbivore Species coexist (a split: two established herbivore Species at least 2.5× apart in Mass).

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

**Not at the default threshold, but only because Speciation had stopped.** At 0.19 the runs had about 0 Speciations a run (0.0 to 1.6), so no second herbivore Species could form, and those runs could not test the mechanism. Each seed ended with one established herbivore Species, in Masses from 0.33 to 2.65.

With the Speciation threshold lowered, **Classic splits**: at 0.145 (16.8 Speciations a run) seed 5 ends with established herbivore Masses 0.78 and 2.57, 3.3× apart; at 0.10 (115 a run, in bursts) seed 5 ends with 0.65 and 2.48 (and a third at 2.04). The other seeds stay medium. A split in one seed of five, with medium in the rest, is the varied coexistence the spec wants.

### What the probes showed

- Moving the fixed part of Eating Time to 0.25 or 0.75 changed little: median herbivore Mass 1.05, 1.26, 1.31, and no splits, but Speciation was still near zero, so these probes are weak evidence either way.
- Lowering the Speciation threshold is what let a split appear. It is a lever for the retune (Task 9).

### Caveats

- Classic is the mixed-Food Landscape (two bushes and eight crumb Patches), so the threshold probes ran on mixed Food. Oasis and Archipelago were not probed with a lower threshold.
- Archipelago's herbivores drifted small (median 0.42), the opposite of stage 2's runaway to big.
- Only 1× was run, so the Food regrowth dial and the crowding gate over all rates are not judged here (the 1× gate lines, ≥2 Species alive, no collapse and the mean Boids cap, all pass on the three Landscapes).

### Verdict

The first runs, at the default threshold, had no Speciation and so could not split. With a lower threshold Classic splits, so the mechanism check **passes**, and the Speciation threshold is a lever for the retune (Task 9).
