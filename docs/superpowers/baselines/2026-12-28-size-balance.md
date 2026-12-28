# Size balance baseline

## Mechanism check

Tasks 2–5 are in (absolute Power pricing, breeding Energy at Mass^0.75, a fixed part of Eating Time at `EATING_TIME_FIXED_SHARE` 0.5, the harness's size-endings line). Nothing else changed: the Food bands are not built yet. This check asks whether those mechanisms alone let a small and a big herbivore Species coexist (a split: two established herbivore Species at least 2.5× apart in Mass).

Every run is `npm run balance -- --landscape <name> --seeds 1,2,3,4,5 --rates 1` (5 Random Seeds, 36,000 ticks, 1× only). Machine: arm64 (`uname -m`). Commit: 5a7d913. Outputs are kept outside the repo, in the scratchpad.

### Results at 1×

| Run                         | Splits | Medium endings (seeds) | Median herbivore Mass | Mean Boids at the end | Carnivores alive | Runaway size or speed Traits |
| --------------------------- | ------ | ---------------------- | --------------------- | --------------------- | ---------------- | ---------------------------- |
| Classic, fixed part 0.5     | none   | 1, 2, 3, 4             | 1.26                  | 278                   | 5 of 5           | 2                            |
| Oasis, fixed part 0.5       | none   | 1, 2, 3, 4, 5          | 1.40                  | 336                   | 5 of 5           | 2                            |
| Archipelago, fixed part 0.5 | none   | 3                      | 0.42                  | 482                   | 4 of 5           | 5                            |
| Classic, probe 0.25         | none   | 1, 2, 3, 4, 5          | 1.05                  | 277                   | 5 of 5           | 2                            |
| Classic, probe 0.75         | none   | 1, 2, 3, 4, 5          | 1.31                  | 325                   | 5 of 5           | 3                            |

Stage 2 (its after-retune section, 1×) for the same Landscapes: mean Boids 795 (Classic), 669 (Oasis), 845 (Archipelago); Runaway size or speed Traits 8, 10 and 15. Mean Boids and Runaway Traits both fell sharply.

Established herbivore Masses per seed (the harness prints one number per seed, so each seed held a single established herbivore Species):

- Classic: 1.20, 0.92, 1.50, 1.26, 2.65 (seed 5 "other": Coral split into many tiny lineages, none established besides the first).
- Oasis: 1.11, 1.76, 0.98, 1.40, 1.67.
- Archipelago: 0.42, 0.39, 0.53, 0.44, 0.33 (all small; seed 5 ended with one Species Family).
- Classic probe 0.25: 1.90, 1.05, 0.94, 0.79, 1.94. Probe 0.75: 1.53, 1.31, 1.29, 0.71, 1.59.

### Did any seed split?

**No.** No run, probes included, has a seed with two established herbivore Species 2.5× apart. Each seed ends with one established herbivore Species. Its Mass varies a lot between seeds (0.33 to 2.65), so the size drift is alive, but within a seed only one size wins.

### What the probes showed

Moving the fixed part of Eating Time to 0.25 or 0.75 on Classic did not produce a split. The median herbivore Mass barely moved (1.05, 1.26, 1.31 for 0.25, 0.5, 0.75), and per-seed Masses overlap across the three. The fixed part, alone, does not open a second Niche on Classic's single Food type; that is what the Food bands are for, so the probes do not say the mechanism is useless, only that it is not enough by itself on uniform Food.

### Caveats

- Mixed Food is where the stage expects a split. I did not check which Landscapes lay out mixed Food, and the probes ran on Classic only.
- Archipelago's herbivores drifted small (median 0.42), the opposite of stage 2's runaway to big.
- Only 1× was run, so the Food regrowth dial and the crowding gate over all rates are not judged here (the 1× gate lines, ≥2 Species alive, no collapse and the mean Boids cap, all pass on the three Landscapes).

### Verdict

Stop rule: no split in any run, so the check is **BLOCKED**. The stage waits on the user's decision.
