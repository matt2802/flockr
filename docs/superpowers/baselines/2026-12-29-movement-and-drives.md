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
