# Movement and Drives baseline

## Before the retune

The build has every rule of stage 3 in and no number moved:

- cruise, sprint and Stamina;
- Hunger, Alarm and Confidence;
- split-based Speciation (ADR 0012) at the Speciation threshold of 0.08;
- the harness's foundings report and movement words (Task 8).

This is the retune's "before" (Task 9).

Every run is `npm run balance -- --landscape <name> --seeds 1,2,3,4,5 --rates 0.5,1,2`: 5 Random Seeds, 36,000 ticks, Food regrowth 0.5×, 1× and 2×. The runs were on 61503df, on arm64 (`uname -m`). The core's determinism differs between arm64 and x64 (issue #105). Outputs are kept outside the repo, in the scratchpad.

### The gate

The gate passed on all five Landscapes.

| Landscape   | Gate | 2 Species alive, 1× | No collapse, 1× | Food regrowth dial: mean Boids at the end, 0.5× / 1× / 2× | Crowding: under 2,000 at every rate |
| ----------- | ---- | ------------------- | --------------- | --------------------------------------------------------- | ----------------------------------- |
| Classic     | PASS | 5 of 5 seeds        | PASS            | 167 / 334 / 509                                           | PASS                                |
| Archipelago | PASS | 5 of 5              | PASS            | 271 / 466 / 1,380                                         | PASS                                |
| Canyons     | PASS | 5 of 5              | PASS            | 186 / 302 / 820                                           | PASS                                |
| Oasis       | PASS | 5 of 5              | PASS            | 174 / 323 / 574                                           | PASS                                |
| Riverlands  | PASS | 5 of 5              | PASS            | 187 / 299 / 485                                           | PASS                                |

Outside the gate, carnivores died out at 2× in most seeds of two Landscapes:

- Archipelago: alive at the end in 1 of 5 seeds;
- Canyons: alive in 2 of 5.

At 0.5×, Oasis kept carnivores in 4 of 5 seeds. At 1× every seed of every Landscape kept them.

### Speciation and foundings

"Alive 2 minutes later" counts only foundings judged before the run ended: a Species founded in the last 7,200 ticks is left out.

| Landscape   | Speciations a run, 0.5× / 1× / 2× | Foundings line, 1×                                                                    |
| ----------- | --------------------------------- | ------------------------------------------------------------------------------------- |
| Classic     | 7.2 / 7.4 / 8.6                   | 7.4 Speciations a run; founding groups median 23, smallest 10; 24 of 28 alive (86%)   |
| Archipelago | 2.2 / 3.4 / 1.4                   | 3.4 Speciations a run; founding groups median 31, smallest 10; 9 of 14 alive (64%)    |
| Canyons     | 5.2 / 7.6 / 5.0                   | 7.6 Speciations a run; founding groups median 18.5, smallest 10; 16 of 28 alive (57%) |
| Oasis       | 6.4 / 6.6 / 6.4                   | 6.6 Speciations a run; founding groups median 23, smallest 10; 19 of 26 alive (73%)   |
| Riverlands  | 8.2 / 8.0 / 8.0                   | 8.0 Speciations a run; founding groups median 23, smallest 10; 27 of 34 alive (79%)   |

Over the 25 seeds at 1×:

- 95 of 130 judged foundings were alive 2 minutes later (73%), above the aim of half.
- No Species was founded with fewer than 10 Boids.
- Speciation is steady at about 7 a run. Stage 2b had 13 to 35 a run at 1×, most of them Species of a Boid or two.

### Size endings

Established herbivore Masses per seed at 1×, as the harness prints them: `S` split, `m` medium, `o` other.

| Landscape   | Seed 1                   | Seed 2       | Seed 3                         | Seed 4                   | Seed 5                   | Splits | Median herbivore Mass |
| ----------- | ------------------------ | ------------ | ------------------------------ | ------------------------ | ------------------------ | ------ | --------------------- |
| Classic     | 1.00, 0.40, 1.68 S       | 1.98, 1.42 m | 2.37, 1.82, 2.56, 2.02, 2.51 o | 1.26, 0.51, 0.49 S       | 1.48, 2.84 o             | 2      | 1.68                  |
| Archipelago | 0.30 o                   | 0.29 o       | 0.39, 0.35 o                   | 0.38, 0.33 o             | 0.33 o                   | 0      | 0.33                  |
| Canyons     | 1.35 m                   | 1.41, 0.51 S | 0.84 m                         | 1.43, 2.02, 0.78, 0.90 S | 0.47, 1.24, 1.96 S       | 3      | 1.24                  |
| Oasis       | 2.11, 1.02 o             | 1.67, 0.41 S | 1.43, 0.63 o                   | 1.39 m                   | 1.65, 0.50, 2.03 S       | 2      | 1.41                  |
| Riverlands  | 1.08, 0.36, 1.60, 1.52 S | 2.67, 3.28 o | 0.39, 2.28, 2.18, 0.47, 2.29 S | 3.67, 0.33, 1.05, 2.12 S | 0.33, 1.46, 1.59, 1.03 S | 4      | 1.52                  |

- **Seeds split by size:** 11 of 25, on 4 Landscapes (all but Archipelago). Stage 2b had 3, all on Riverlands.
- **Medium endings:** 5 of 25 (Classic 2; Canyons 1 and 3; Oasis 4). Stage 2b had 16.
- **Landscape medians:** span 5.1×, from Archipelago's 0.33 to Classic's 1.68.

### Carnivores, Niches and the other criteria at 1×

| Landscape   | Carnivores alive | Seeds with 3 Niches | Distinct sets of Niches (of 5) | Power criterion                                                    | Runaway size or sprint speed Traits |
| ----------- | ---------------- | ------------------- | ------------------------------ | ------------------------------------------------------------------ | ----------------------------------- |
| Classic     | 5 of 5           | 5                   | 3                              | FAIL: seed 1 Blue, Coral II, Coral V; seed 2 Blue; seed 4 Coral II | 9                                   |
| Archipelago | 5 of 5           | 2                   | 3                              | PASS                                                               | 7                                   |
| Canyons     | 5 of 5           | 5                   | 5                              | FAIL: seed 1 Sand, Sand V; seed 3 Coral, Coral IV                  | 6                                   |
| Oasis       | 5 of 5           | 5                   | 5                              | FAIL: seed 1 Sand, Lime IV; seed 2 Blue III; seed 4 Sand           | 9                                   |
| Riverlands  | 5 of 5           | 5                   | 5                              | PASS                                                               | 10                                  |

Against stage 2b:

- **Carnivores alive:** 25 of 25, against 24.
- **Seeds with 3 Niches:** 22 of 25, against 11.
- **Distinct sets of Niches:** 21, the same as stage 2b.
- **Runaway size or sprint speed Traits:** 41, against 19. Most are size, in founded Species as well as the founding ones.

The Niche sets per seed at 1×:

- **Classic:**
  - grazer + large herding hunter + scavenger + small grazer;
  - grazer + large grazer + scavenger (seeds 2, 3 and 5);
  - grazer + hunter + scavenger + small grazer.
- **Archipelago:**
  - large hunter + small herding grazer (seeds 1 and 2);
  - hunter + small grazer + small herding grazer (seeds 3 and 4);
  - hunter + small herding grazer.
- **Canyons:**
  - grazer + hunter + large scavenger + scavenger;
  - grazer + large hunter + scavenger;
  - herding grazer + large scavenger + scavenger;
  - grazer + hunter + large grazer;
  - grazer + herding grazer + herding hunter + scavenger + small herding grazer.
- **Oasis:**
  - grazer + large grazer + large hunter + large scavenger + scavenger;
  - herding grazer + large scavenger + scavenger + small grazer;
  - grazer + large scavenger + scavenger + small grazer;
  - grazer + herding grazer + large scavenger + scavenger + small herding grazer;
  - grazer + large grazer + large scavenger + scavenger + small grazer.
- **Riverlands:**
  - grazer + large hunter + large scavenger + scavenger + small herding grazer;
  - large grazer + large scavenger + scavenger;
  - large grazer + large hunter + small grazer + small herding grazer;
  - grazer + large grazer + large hunter + scavenger + small herding grazer;
  - grazer + scavenger + small herding grazer.

**No ambusher or endurance hunter** appeared, under either the provisional cut-offs or the final ones. They are the same values (below).

### Activity at 1×

These are the new activity measures, the mean over seeds. Turns cut short is shown beside them because cruising changes it.

| Landscape   | Boids sprinting (% Boid-samples) | Mean Alarm | Herbivore chasers fed past threshold | Carnivore chasers fed past threshold | Turns cut short (% Boid-ticks) |
| ----------- | -------------------------------- | ---------- | ------------------------------------ | ------------------------------------ | ------------------------------ |
| Classic     | 19.6                             | 0.21       | 16.3%                                | 24.7%                                | 49.2                           |
| Archipelago | 16.5                             | 0.34       | 14.9%                                | 17.1%                                | 54.5                           |
| Canyons     | 19.3                             | 0.28       | 18.1%                                | 24.9%                                | 46.9                           |
| Oasis       | 19.2                             | 0.30       | 19.1%                                | 23.0%                                | 57.1                           |
| Riverlands  | 19.9                             | 0.27       | 19.0%                                | 22.9%                                | 51.0                           |

What the measures count:

- **A chaser** is a Boid with any chase Attitude, towards Boids, Food or Carcasses: every pull Hunger fades.
- **"Fed past threshold"** means its Hunger is under its Hunger threshold, so its chases are fading.
- **Sprinting** is read as the share of sampled Boids that sprinted on the tick of a sample.

None of the new measures is flagged as not in play on any Landscape or rate. The flags that remain all predate this stage:

- Digestion paused at capacity, everywhere;
- rich Food, on the Landscapes with one Food Richness;
- Thicket, on Landscapes with none.

### The hunters, and the cut-offs they fixed

These are every hunter and pack hunter Species alive at the end at 1×, with its average Cruise speed and Stamina Rating. There were 17, all hunters: no pack hunters.

| Landscape   | Seed | Species  | Niche                | Mass | Diet | Cruise speed | Stamina Rating |
| ----------- | ---- | -------- | -------------------- | ---- | ---- | ------------ | -------------- |
| Classic     | 1    | Blue IV  | large herding hunter | 2.81 | 0.97 | 0.90         | 6.70           |
| Classic     | 4    | Blue     | hunter               | 1.71 | 0.97 | 0.93         | 6.37           |
| Archipelago | 1    | Sand     | large hunter         | 2.05 | 0.97 | 0.81         | 8.08           |
| Archipelago | 2    | Teal     | large hunter         | 2.83 | 0.95 | 0.82         | 5.70           |
| Archipelago | 2    | Teal III | large hunter         | 2.37 | 0.98 | 0.90         | 6.27           |
| Archipelago | 3    | Coral    | hunter               | 1.62 | 0.98 | 0.93         | 9.04           |
| Archipelago | 4    | Sand II  | hunter               | 1.88 | 0.98 | 0.97         | 5.86           |
| Archipelago | 5    | Coral    | hunter               | 1.31 | 0.98 | 0.97         | 8.48           |
| Canyons     | 1    | Sand II  | hunter               | 1.88 | 0.98 | 0.98         | 6.82           |
| Canyons     | 2    | Teal     | large hunter         | 2.52 | 0.96 | 0.83         | 9.63           |
| Canyons     | 2    | Teal II  | large hunter         | 3.23 | 0.92 | 0.97         | 9.19           |
| Canyons     | 4    | Sand     | hunter               | 1.75 | 0.96 | 0.93         | 4.47           |
| Canyons     | 5    | Coral II | herding hunter       | 1.91 | 0.97 | 0.98         | 7.82           |
| Oasis       | 1    | Sand     | large hunter         | 2.33 | 0.96 | 0.94         | 10.4           |
| Riverlands  | 1    | Sand II  | large hunter         | 2.21 | 0.98 | 0.84         | 11.0           |
| Riverlands  | 3    | Coral    | large hunter         | 2.61 | 0.98 | 0.85         | 8.17           |
| Riverlands  | 4    | Sand     | large hunter         | 2.14 | 0.92 | 0.93         | 4.50           |

Cruise speed runs from 0.81 to 0.98. The Stamina Rating runs from 4.5 to 11.0, and 15 of the 17 are below a plain Boid's 10. The cut-offs follow the plan's rule, as the herding rule was fixed:

- **`ambusherCruiseSpeed` stays 0.5.** The rule takes the lower of 0.5 and the slowest hunter's cruise less 0.1, rounded down to 0.05. The slowest cruise is 0.81, so that gives min(0.5, 0.70) = 0.5.
- **`enduranceStaminaRating` stays 13.** The rule takes the higher of 13 and the deepest hunter's Stamina plus 1, rounded up to 0.5. The deepest is 11.0, so that gives max(13, 12.0) = 13.
- **`ambusherStaminaRating` stays 10,** as the spec fixes it.

No baseline hunter is an ambusher or an endurance hunter. Hunters have already shed Stamina, most of them below a plain Boid's, but they still cruise near their sprint. So an ambusher needs the slow cruise to evolve, not the Stamina.

## After the retune

Two numbers moved (15f3c5b):

- **`PLAIN_PHYSIQUE.staminaTicks` 180 → 90:** a plain Boid's pool lasts a second and a half of sprinting, not three. `RATING_SCALES.staminaRating` is relative to it, so every Stamina Rating's pool halves with it.
- **`PLAIN_CARNIVORE_SEED.cruiseSpeed` 0.9 → 0.6:** the plain carnivore cruises at three fifths of its sprint. It no longer inherits the herbivore's 0.9. The plain herbivore is unchanged.

Every other number is as it was, the Speciation threshold (0.08) included.

The runs are as before: `npm run balance -- --landscape <name> --seeds 1,2,3,4,5 --rates 0.5,1,2`, on 15f3c5b, on arm64. The final runs give exactly the outputs of the candidate run of the same two changes (c4 below), as the core is deterministic. Checks on Random Seeds 6–10 ran at 1× only, on e3094a6 with the same two changes applied.

### The retune log

Each change, its reason and its effect. Counts are of 25 seeds at 1× unless it says otherwise.

0. **Diagnostic, not a candidate: Alarm passed on at 0** (`ALARM_PASSED_ON_SHARE` 0.6 → 0, Classic and Oasis at 1× and 2×). _Why:_ to see whether the high mean Alarm comes from Bites or from Alarm feeding itself. _Effect:_ mean Alarm fell from 0.21 to 0.17 and from 0.34 to 0.23 on Classic, and from 0.30 to 0.20 and from 0.42 to 0.33 on Oasis. Passing Alarm on adds a fifth to a third; the rest is Bites seen directly, which rise with the population. A chain of passing on falls by 0.6 at each step and fades with the half-life, so it cannot sustain itself, as Review Focus 5's test also shows.
1. **`ALARM_SPRINT_LEVEL` 0.5 → 0.15.** _Why:_ a plain Seed's Alarm response of 0.2 never reaches 0.5, so Alarm never made a plain Boid sprint. At 0.15 a plain herbivore sprints for about 50 ticks after seeing a Bite. _Effect:_ carnivores alive fell to 23 of 25 (Archipelago and Riverlands 4 of 5), splits fell to 8, no new label. Rejected.
2. **`staminaTicks` 180 → 90.** _Why:_ 15 of 17 baseline hunters shed Stamina below a plain Boid's, so the pool seldom bound. _Effect:_ one endurance hunter (Classic seed 1 Blue, Stamina Rating 13.4), carnivores alive at 2× in 21 of 25 seeds (18 before), 12 splits on 4 Landscapes, Runaway Traits 38. On seeds 6–10, no label.
3. **The plain carnivore's Cruise speed 0.9 → 0.6.** _Why:_ from 0.9, no hunter cruised below 0.81 in ten minutes, so an ambusher (below 0.5) was out of reach. _Effect:_ one ambusher (Archipelago seed 2 Teal II, Cruise speed 0.37), Runaway Traits 24, 11 splits on 4 Landscapes, carnivores alive at 2× unchanged at 18. On seeds 6–10, 3 ambushers in 2 seeds (Canyons and Riverlands seed 10).
4. **Both, 2 and 3 (chosen).** _Effect:_ one ambusher in seeds 1–5 (Archipelago seed 5 Coral II) and 4 in seeds 6–10 (Archipelago seeds 7, 9 and 10). Carnivores alive at 1× in 25 of 25, and at 2× in 21. 12 splits on 3 Landscapes. Runaway Traits 28. Gate PASS on all five.
5. **`staminaTicks` 60, with 3.** _Effect:_ no label, 7 splits, Runaway Traits 32, carnivores alive at 2× in 19. Rejected.
6. **`STAMINA_REFILL_MULTIPLE` 3 → 5, with 4.** _Why:_ a slower refill makes a deeper pool worth more, aimed at endurance hunters. _Effect:_ no endurance hunter (deepest hunter 11.7). Ambushers 1, and 3 in seeds 6–10. 9 splits on 5 Landscapes, carnivores alive at 2× in 20. No better than 4. Rejected.
7. **The Stamina Rating's pool at 20 three → four times a plain Boid's, with 4.** _Why:_ the same aim, by making high Ratings give more. _Effect:_ no endurance hunter (deepest 12.3), carnivores alive at 1× in 24, ambushers 0, and 2 in seeds 6–10. Rejected.

For comparison, the pre-retune build on seeds 6–10 at 1× had no label and carnivores alive in 24 of 25.

### The gate

The gate passed on all five Landscapes.

| Landscape   | Gate | 2 Species alive, 1× | No collapse, 1× | Food regrowth dial: mean Boids at the end, 0.5× / 1× / 2× | Crowding: under 2,000 at every rate |
| ----------- | ---- | ------------------- | --------------- | --------------------------------------------------------- | ----------------------------------- |
| Classic     | PASS | 5 of 5 seeds        | PASS            | 179 / 273 / 605                                           | PASS                                |
| Archipelago | PASS | 5 of 5              | PASS            | 286 / 475 / 1,061                                         | PASS                                |
| Canyons     | PASS | 5 of 5              | PASS            | 172 / 316 / 705                                           | PASS                                |
| Oasis       | PASS | 5 of 5              | PASS            | 151 / 293 / 589                                           | PASS                                |
| Riverlands  | PASS | 5 of 5              | PASS            | 173 / 315 / 681                                           | PASS                                |

Carnivores alive at the end, of 5 seeds, at 0.5× / 1× / 2×:

- Classic: 4 / 5 / 4;
- Archipelago: 5 / 5 / 3 (before: 5 / 5 / 1);
- Canyons: 5 / 5 / 4 (before: 5 / 5 / 2);
- Oasis: 5 / 5 / 5;
- Riverlands: 5 / 5 / 5.

### Speciation and foundings

| Landscape   | Speciations a run, 0.5× / 1× / 2× | Foundings line, 1×                                                                    |
| ----------- | --------------------------------- | ------------------------------------------------------------------------------------- |
| Classic     | 7.0 / 8.6 / 7.4                   | 8.6 Speciations a run; founding groups median 26, smallest 10; 24 of 32 alive (75%)   |
| Archipelago | 3.4 / 3.2 / 2.2                   | 3.2 Speciations a run; founding groups median 45.5, smallest 10; 7 of 11 alive (64%)  |
| Canyons     | 8.4 / 9.2 / 3.8                   | 9.2 Speciations a run; founding groups median 21, smallest 10; 25 of 36 alive (69%)   |
| Oasis       | 6.0 / 7.0 / 5.6                   | 7.0 Speciations a run; founding groups median 19, smallest 10; 21 of 26 alive (81%)   |
| Riverlands  | 9.0 / 9.6 / 9.8                   | 9.6 Speciations a run; founding groups median 25.5, smallest 10; 23 of 31 alive (74%) |

Over the 25 seeds at 1×, 100 of 136 judged foundings were alive 2 minutes later (74%). The founding groups' median is 23.5 Boids, and none was under 10.

### Size endings

Established herbivore Masses per seed at 1×: `S` split, `m` medium, `o` other.

| Landscape   | Seed 1                   | Seed 2                   | Seed 3                         | Seed 4                   | Seed 5             | Splits | Median herbivore Mass |
| ----------- | ------------------------ | ------------------------ | ------------------------------ | ------------------------ | ------------------ | ------ | --------------------- |
| Classic     | 0.67, 1.89, 0.49, 2.18 S | 0.70, 1.66, 2.21 S       | 0.42, 2.01 S                   | 1.69, 1.60 m             | 0.53, 2.40, 1.94 S | 4      | 1.67                  |
| Archipelago | 0.38, 0.39 o             | 0.36, 0.40, 0.37 o       | 0.32 o                         | 0.29 o                   | 0.34 o             | 0      | 0.37                  |
| Canyons     | 1.72, 1.65, 1.45 m       | 1.49, 1.09, 1.31, 1.13 m | 0.72, 1.15, 1.56 o             | 0.64, 1.49 o             | 0.85, 1.23, 0.66 o | 0      | 1.23                  |
| Oasis       | 1.41, 0.41 S             | 1.45, 0.56, 0.39 S       | 0.90, 0.32, 1.61, 1.54, 1.35 S | 3.66, 0.38 S             | 0.51, 1.52 S       | 5      | 1.13                  |
| Riverlands  | 2.61, 3.19, 2.18 o       | 1.69, 1.63, 1.72 m       | 0.40, 1.69 S                   | 1.58, 1.38, 2.02, 0.35 S | 2.02, 0.58, 0.38 S | 3      | 1.69                  |

- **Seeds split by size:** 12 of 25, on 3 Landscapes (Classic, Oasis and Riverlands). Canyons lost its 3 splits: its seeds 3 to 5 end with Masses 1.9× to 2.3× apart, under the split rule's 2.5×.
- **Medium endings:** 4 of 25.
- **Landscape medians:** span 4.6×, from Archipelago's 0.37 to Riverlands' 1.69.

### Carnivores, Niches and the other criteria at 1×

| Landscape   | Carnivores alive | Seeds with 3 Niches | Distinct sets of Niches (of 5) | Power criterion                                                                                 | Runaway size or sprint speed Traits |
| ----------- | ---------------- | ------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------- | ----------------------------------- |
| Classic     | 5 of 5           | 5                   | 5                              | PASS                                                                                            | 8                                   |
| Archipelago | 5 of 5           | 3                   | 4                              | FAIL: seed 2 Teal; seed 3 Coral; seed 4 Sand; seed 5 Coral                                      | 6                                   |
| Canyons     | 5 of 5           | 3                   | 4                              | FAIL: seed 1 Lime II, Lime IV, Lime V; seed 2 Teal IV; seed 3 Coral III; seed 5 Coral, Coral IV | 3                                   |
| Oasis       | 5 of 5           | 5                   | 5                              | FAIL: 8 Species in seeds 1, 3, 4 and 5                                                          | 4                                   |
| Riverlands  | 5 of 5           | 5                   | 5                              | PASS                                                                                            | 7                                   |

The Niche sets per seed at 1×:

- **Classic:**
  - grazer + large grazer + large scavenger + scavenger + small grazer;
  - grazer + large grazer + large herding hunter;
  - grazer + hunter + large grazer + scavenger + small grazer;
  - grazer + herding grazer + large scavenger + scavenger;
  - grazer + large grazer + large scavenger.
- **Archipelago:**
  - hunter + small grazer + small herding grazer (2 seeds);
  - hunter + small herding grazer;
  - large hunter + small herding grazer;
  - ambusher hunter + hunter + large hunter + small herding grazer.
- **Canyons:**
  - grazer + large hunter;
  - grazer + hunter + large scavenger (2 seeds);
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

### The new labels

One ambusher in the 25 seeds: **Archipelago seed 5, Coral II, "ambusher hunter"**: Mass 1.50, Diet 0.98, Cruise speed 0.45, Stamina Rating 6.7. So the label code has met a real one, and the harness printed it in the Niche line and in the criterion.

The 18 hunters alive at the end at 1× cruise at 0.45 to 0.97, 0.68 on average, against the seed's 0.6. Their Stamina Ratings run from 6.3 to 12.1. No endurance hunter appeared: the deepest pool is Archipelago seed 3 Coral's, 12.1, under the cut-off of 13.

On Random Seeds 6–10 at 1×, 4 ambusher Species appeared in 3 seeds, all on Archipelago (Cruise speeds 0.26 to 0.49). Of the 36 hunters over seeds 1–10, 13 cruise below the seed's 0.6 and the rest above. So most hunters speed up from 0.6, and a slow cruise is held mostly on Archipelago.

### Activity at 1×

| Landscape   | Boids sprinting (% Boid-samples) | Mean Alarm | Herbivore chasers fed past threshold | Carnivore chasers fed past threshold | Turns cut short (% Boid-ticks) |
| ----------- | -------------------------------- | ---------- | ------------------------------------ | ------------------------------------ | ------------------------------ |
| Classic     | 15.7                             | 0.23       | 17.6%                                | 21.0%                                | 46.7                           |
| Archipelago | 15.5                             | 0.33       | 13.6%                                | 14.1%                                | 53.7                           |
| Canyons     | 18.9                             | 0.28       | 18.8%                                | 23.2%                                | 46.5                           |
| Oasis       | 17.5                             | 0.32       | 19.1%                                | 24.5%                                | 56.2                           |
| Riverlands  | 15.4                             | 0.24       | 18.9%                                | 23.2%                                | 50.0                           |

Sprinting fell by 0.4 to 4.5 points with the shorter pool. Mean Alarm is about where it was: it follows the Bites (retune log, item 0). The Alarm response ran away towards 0 in 43 Species in the baseline and never towards its top, so evolution treats Alarm as a cost.

The flags for mechanisms not in play are the same as before the retune, all older than this stage.

### Before and after

| Measure (at 1×)                          | Stage 2b, after its retune             | Stage 3, before the retune (e3094a6) | Stage 3, after the retune (15f3c5b)          |
| ---------------------------------------- | -------------------------------------- | ------------------------------------ | -------------------------------------------- |
| Gate (with crowding)                     | passes on all five                     | passes on all five                   | passes on all five                           |
| Speciations a run                        | 18.8 on Classic; 13.4 to 35.0          | 7.4 on Classic; 3.4 to 8.0           | **8.6 on Classic; 3.2 to 9.6**               |
| Founding group median                    | a Boid or two                          | 23 Boids, smallest 10                | **23.5 Boids, smallest 10**                  |
| Founded Species alive 2 minutes later    | not measured; most died within seconds | 95 of 130 (73%)                      | **100 of 136 (74%)**                         |
| Seeds split by size                      | 3, on 1 Landscape                      | 11, on 4 Landscapes                  | **12, on 3 Landscapes**                      |
| Ambushers and endurance hunters          | no labels                              | 0                                    | **1 ambusher** (4 more on seeds 6–10)        |
| Carnivores alive                         | 24 of 25                               | 25 of 25                             | **25 of 25**                                 |
| Carnivores alive at 2×                   | not reported                           | 18 of 25                             | **21 of 25**                                 |
| Distinct sets of Niches                  | 21                                     | 21                                   | **23**                                       |
| Seeds with 3 Species in different Niches | 11                                     | 22                                   | **21**                                       |
| Runaway size or sprint speed Traits      | 19                                     | 41                                   | **28**                                       |
| Power criterion                          | fails on all five                      | fails on 3                           | **fails on 3** (Archipelago, Canyons, Oasis) |
| Medium endings                           | 16                                     | 5                                    | **4**                                        |
| Mean Boids at the end, 1×                | 339, 566, 328, 379, 363                | 334, 466, 302, 323, 299              | **273, 475, 316, 293, 315**                  |
| Mean Boids at the end, 2×                | 847, 1,567, 993, 603, 717              | 509, 1,380, 820, 574, 485            | **605, 1,061, 705, 589, 681**                |

Landscapes in the Boid rows are Classic, Archipelago, Canyons, Oasis and Riverlands.

**Against the spec's aims:**

- **Species founded as groups:** met. 74% alive 2 minutes later, against the aim of half, and none founded under 10 Boids.
- **Splits along size on more than one Landscape:** met. 12 of 25 seeds, on 3 Landscapes, against the aim of 3 on 2.
- **New ways of moving:** met, barely. One ambusher in the 25 seeds, and only with the plain carnivore started at a Cruise speed of 0.6. This bends the spec's "(Claude's call)" that Plain Seeds start near the neutral value of each new Trait (a Cruise speed of 1): the plain carnivore starts at 0.6, and only the plain herbivore stays near neutral, at 0.9. No endurance hunter appeared under any candidate.
- **Hunters stop dying of the chase:** met. Carnivores alive in 25 of 25 seeds, against stage 2b's 24.
- **Churn:** met. 8.6 Speciations a run on Classic against stage 2b's 18.8.
- **The existing criteria:** Runaway Traits are 28, above stage 2b's 19 though down from 41. The Power criterion fails on Archipelago, Canyons and Oasis. Medium endings stay few (4 against 16): herbivores now split or end apart rather than medium. Archipelago still ends small in every seed, with no split and no medium ending.
