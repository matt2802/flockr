# Seven ways of life baseline

## Before

The viability test (spec, Success 2) on the rules as they stand, before any Trait or rule of this redesign is removed or added: the sim at 713e82f, which the commit adding the test leaves unchanged. The run was on arm64 (`uname -m`); the core's determinism differs between arm64 and x64 (issue #105).

`npm run viability`: all seven ways on every Landscape and Random Seeds 1–5, 36,000 ticks, 175 runs. Until the labels are reworked, `fits` reads today's Niches: a darter is any grazer, a herd grazer a herding one and a tank grazer a large one.

**Five of the seven pass.** Pack hunters and solo hunters fail.

| Way         | Needed | Viable   | Classic | Archipelago | Canyons | Oasis | Riverlands | Verdict |
| ----------- | ------ | -------- | ------- | ----------- | ------- | ----- | ---------- | ------- |
| darter      | 13     | 25 of 25 | 5       | 5           | 5       | 5     | 5          | PASS    |
| herd grazer | 12     | 19 of 25 | 4       | 5           | 3       | 4     | 3          | PASS    |
| tank grazer | 13     | 24 of 25 | 5       | 5           | 4       | 5     | 5          | PASS    |
| scavenger   | 13     | 14 of 25 | 2       | 0           | 3       | 4     | 5          | PASS    |
| swallower   | 13     | 19 of 25 | 3       | 4           | 5       | 2     | 5          | PASS    |
| pack hunter | 12     | 0 of 25  | 0       | 0           | 0       | 0     | 0          | FAIL    |
| solo hunter | 13     | 5 of 25  | 1       | 0           | 2       | 1     | 1          | FAIL    |

The labels living lineages ended with, as the number of Worlds with each (a World counts once per label, so a row can add up to more than 25):

| Way         | Labels                                                                                                                                                                       |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| darter      | grazer 22, small grazer 6, likely grazer 3, small herding grazer 3, herding grazer 2                                                                                         |
| herd grazer | grazer 22, herding grazer 16, large grazer 10, small herding grazer 5, small grazer 3, large herding grazer 1                                                                |
| tank grazer | large grazer 24, grazer 4, herding grazer 1, lineage died out 1                                                                                                              |
| scavenger   | large scavenger 10, scavenger 10, lineage died out 10, large swallower 2, small scavenger 1                                                                                  |
| swallower   | large swallower 19, large scavenger 5, lineage died out 4                                                                                                                    |
| pack hunter | large scavenger 18, large swallower 8, large hunter 6, scavenger 5, herding scavenger 2, large herding hunter 2, swallower 1, large herding scavenger 1, likely meat eater 1 |
| solo hunter | large scavenger 15, scavenger 13, large hunter 5, large swallower 4, lineage died out 3, large ambush swallower 1                                                            |

No World emptied or fell below 20 Boids.

### The long run

`npm run long-run` (spec, Success 3): every Landscape from its ordinary Line-up on Random Seeds 1 and 2, 108,000 ticks, 10 runs, on arm64. The rules are still those of 713e82f.

**Passes:** no World fell to 0 Boids. The fewest Boids each World held:

| Seed | Classic | Archipelago | Canyons | Oasis | Riverlands |
| ---- | ------- | ----------- | ------- | ----- | ---------- |
| 1    | 193     | 224         | 131     | 172   | 194        |
| 2    | 187     | 141         | 137     | 107   | 181        |

Living Species by label, over the 10 Worlds (spec, Success 4):

| Label                  | At 10 minutes | At 30 minutes |
| ---------------------- | ------------- | ------------- |
| grazer                 | 33            | 21            |
| large grazer           | 1             | 17            |
| small grazer           | 3             | 6             |
| herding grazer         | 3             | 2             |
| small herding grazer   | 1             | 1             |
| scavenger              | 5             | 3             |
| large scavenger        | 8             | 1             |
| large swallower        | 4             | 5             |
| large ambush swallower | 1             | 1             |
| drinker                | 4             | 7             |
| large drinker          | 5             | 2             |
| large hunter           | 1             | 0             |

### Carnivores, starvation and pack kills

The reported measures (spec, Success 4) from `npm run balance -- --landscape <name> --rates 1`: Random Seeds 1–5, 36,000 ticks, on the same rules.

| Landscape   | Mean largest food share of living carnivore Species | Starvation's share of Deaths | Pack kills' share of kills |
| ----------- | --------------------------------------------------- | ---------------------------- | -------------------------- |
| Classic     | 48% (12 Species)                                    | 83% of 20,495                | 5% of 5,741                |
| Archipelago | 57% (13 Species)                                    | 48% of 26,939                | 2% of 16,049               |
| Canyons     | 55% (19 Species)                                    | 83% of 25,849                | 5% of 6,740                |
| Oasis       | 56% (13 Species)                                    | 84% of 22,317                | 7% of 6,152                |
| Riverlands  | 54% (17 Species)                                    | 80% of 23,324                | 5% of 7,188                |

Pooled over the five, the largest food share is 54% over 74 carnivore Species, starvation about 75% of Deaths and pack kills about 4% of kills. The spec quotes 72% for starvation; compare later runs with the figures here, which are measured as the harness now measures them. Kills are counted as the Food Web counts them, so each Swallow and each Boid drunk dry is a lone kill.

## All the rules, before the retune

`npm run viability` at 2e1a0df, with every rule and label of this redesign in and no number tuned: all seven ways on every Landscape and Random Seeds 1–5, 36,000 ticks, 175 runs, on arm64. "Trial" is the spec's count from the throwaway trials, before the four Trait cuts.

**Six of the seven pass.** Herd grazers fail.

| Way         | Needed | Viable   | Classic | Archipelago | Canyons | Oasis | Riverlands | Verdict | Before | Trial |
| ----------- | ------ | -------- | ------- | ----------- | ------- | ----- | ---------- | ------- | ------ | ----- |
| darter      | 13     | 24 of 25 | 4       | 5           | 5       | 5     | 5          | PASS    | 25     | 16    |
| herd grazer | 12     | 8 of 25  | 2       | 3           | 2       | 1     | 0          | FAIL    | 19     | 12    |
| tank grazer | 13     | 22 of 25 | 5       | 2           | 5       | 5     | 5          | PASS    | 24     | 21    |
| scavenger   | 13     | 20 of 25 | 5       | 0           | 5       | 5     | 5          | PASS    | 14     | 19    |
| swallower   | 13     | 18 of 25 | 3       | 4           | 3       | 4     | 4          | PASS    | 19     | 23    |
| pack hunter | 12     | 20 of 25 | 4       | 1           | 5       | 5     | 5          | PASS    | 0      | 12    |
| solo hunter | 13     | 15 of 25 | 4       | 1           | 3       | 5     | 2          | PASS    | 5      | 22    |

Before, a darter was any grazer, so its two counts don't compare.

One World emptied: solo hunters in Archipelago at Random Seed 4. Three more fell below 20 Boids, all in Archipelago: tank grazers at Random Seed 4 (12), and solo hunters at Random Seeds 3 (13) and 5 (12).

### Why Archipelago empties

Archipelago from its ordinary Line-up, 36,000 ticks, Random Seeds 1–15, on the rules at 1bbe7b0. The labels and the pack kill rule added since don't change how a World runs.

In the trials a carnivore's Food Attitudes could drift above 0, and it then wasted time eating Food that gave it nothing. Diet now holds those Attitudes at 0 (ADR 0016), so carnivores lost that brake: they multiply, eat nearly everything and starve. With the waste put back in a scratch copy, no World emptied or lost its carnivores. The rule stays (user): a carnivore never eats Food, and a herbivore never eats Carcasses. So the retune slows carnivores with numbers instead.

| One change                           | Emptied | No carnivores at the end |
| ------------------------------------ | ------- | ------------------------ |
| none                                 | 3 of 15 | 7 of 15                  |
| `BITE_BACK_SHARE` 0.75 to 1          | 0       | 0                        |
| `CARCASS_ENERGY_PER_MASS` 55 to 45   | 0       | 2                        |
| `HEALTH_PER_MASS` 15 to 20           | 1       | 1                        |
| `carcassFadeTicks` 2,700 to 1,800    | 1       | 5                        |
| carnivore `CRUISE_SPEED` 0.6 to 0.75 | 1       | 7                        |

## The retune

Three numbers moved, and all three gates pass together. Everything ran on arm64.

| Number            | From   | To     | Why                                                                                                                                      |
| ----------------- | ------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `BITE_BACK_SHARE` | 0.75   | 0.9    | herds last, and carnivores overhunt less                                                                                                 |
| `HEALTH_PER_MASS` | 15     | 20     | before the fade moved, more swallowers stayed swallowers and Classic's boom and bust at 2× was milder                                    |
| `BITE_SIZE_FADE`  | 3 to 5 | 2 to 4 | Archipelago keeps its carnivores at 1×: prey from a quarter to a fifth of a carnivore's Mass is too small to Bite and too big to swallow |

### The gates

- **The Balance Bar** passes overall on all 5 Landscapes, with carnivores alive and 3 Niches in 5 of 5 Random Seeds on each.
- **`npm run long-run`** passes: no World fell to 0 Boids. The fewest was 44, in Archipelago at Random Seed 1.
- **`npm run viability`** passes all seven ways. Random Seeds 6–10 were run once, after the numbers were chosen, and pass too. Random Seeds 11–15 helped choose, for five of the ways.

| Way         | Needed | Before the retune | Random Seeds 1–5 | Classic | Archipelago | Canyons | Oasis | Riverlands | 6–10 (confirming) | 11–15 |
| ----------- | ------ | ----------------- | ---------------- | ------- | ----------- | ------- | ----- | ---------- | ----------------- | ----- |
| darter      | 13     | 24                | 16               | 2       | 3           | 4       | 4     | 3          | 19                | –     |
| herd grazer | 12     | 8                 | 15               | 2       | 5           | 3       | 2     | 3          | 15                | 18    |
| tank grazer | 13     | 22                | 19               | 5       | 0           | 4       | 5     | 5          | 16                | 16    |
| scavenger   | 13     | 20                | 20               | 5       | 0           | 5       | 5     | 5          | 20                | –     |
| swallower   | 13     | 18                | 16               | 4       | 4           | 4       | 1     | 3          | 20                | 15    |
| pack hunter | 12     | 20                | 19               | 4       | 2           | 4       | 4     | 5          | 15                | 18    |
| solo hunter | 13     | 15                | 13               | 4       | 2           | 1       | 3     | 3          | 16                | 16    |

**Solo hunters pass on Random Seeds 1–5 with nothing to spare.** Over the three sets they are viable in 45 of 75 Worlds, where the same share needs 39, so a later change can easily tip one set of 25 below the line. Tank grazers and scavengers are viable nowhere in Archipelago.

**Packs in Archipelago didn't improve,** though they were one of the retune's first targets. They are viable there in 2, 1 and 0 of 5 Worlds on Random Seeds 1–5, 6–10 and 11–15, against 1 of 5 before. A fade of 2 to 3 gave them 3 or 4 of 5 in every full run of it, so this is a cost of choosing 2 to 4.

### Reported, not gated

- **Worlds under 20 Boids, or emptied,** in the viability runs: none on Random Seeds 1–5 or 6–10. Before the retune one emptied and three fell below 20.
- **Archipelago from its ordinary Line-up,** Random Seeds 1–15: none emptied and 1 ended without carnivores, from 3 and 7. On 16–45: none and none.
- **At 2× Food regrowth Worlds still boom and bust.** The Balance Bar asks only that they hold more Boids than at 1×. Falls are the deepest in a World's Boid count from tick 6,000, over Random Seeds 1–5:

  | Landscape   | Median fall | Worst fall | Carnivores alive at the end |
  | ----------- | ----------- | ---------- | --------------------------- |
  | Classic     | 59%         | 87%        | 4 of 5                      |
  | Archipelago | 64%         | 77%        | 5 of 5                      |
  | Canyons     | 67%         | 85%        | 5 of 5                      |
  | Oasis       | 76%         | 98%        | 3 of 5                      |
  | Riverlands  | 76%         | 83%        | 5 of 5                      |

  With `BITE_BACK_SHARE` 1 alone, Classic's were 86% and 100%, with carnivores alive in 4 of 5. On Random Seeds 11–15 at 2×, 2 of 5 Archipelago Worlds emptied (11 and 15) and no Classic World did.

| Landscape   | Mean largest food share of living carnivore Species | Starvation's share of Deaths | Pack kills' share of kills |
| ----------- | --------------------------------------------------- | ---------------------------- | -------------------------- |
| Classic     | 59% (17 Species)                                    | 44% of 27,635                | 45% of 15,691              |
| Archipelago | 60% (18 Species)                                    | 28% of 35,049                | 40% of 25,349              |
| Canyons     | 56% (15 Species)                                    | 48% of 29,168                | 41% of 15,351              |
| Oasis       | 61% (15 Species)                                    | 55% of 27,945                | 49% of 12,759              |
| Riverlands  | 61% (17 Species)                                    | 49% of 29,825                | 50% of 15,360              |
| **Pooled**  | **59%**, from 54%                                   | **44%**, from 75%            | **44%**, from 4%           |

The pack kill rule changed too, and drinking went, so the pack kill figures don't compare directly.

Living Species by label, evolved unaided over the 10 long-run Worlds:

| Label                  | At 10 minutes | At 30 minutes |
| ---------------------- | ------------- | ------------- |
| grazer (any size)      | 26            | 13            |
| tank grazer            | 8             | 22            |
| darter (any size)      | 9             | 10            |
| herd grazer (any size) | 0             | 4             |
| scavenger (any size)   | 10            | 12            |
| swallower (any size)   | 4             | 10            |
| pack hunter (any size) | 5             | 2             |
| solo hunter (any size) | 6             | 2             |
| likely grazer          | 0             | 1             |

**Speed.** 600 ticks of Classic's World started with 2,000 Boids, three times each: 1,511, 1,505 and 1,531 ms on `main`, and 1,437, 1,443 and 1,452 ms here, with more Boids left at the end (1,791 against 1,057). Per Boid and tick, about 1,610 ns and 1,280 ns.

### Every trial

Counts are of Random Seeds 1–5 unless said. "Archipelago" is its ordinary Worlds over 36,000 ticks: emptied / ended without carnivores. Its first screen, on Random Seeds 1–15, takes in 6–10 in ordinary Worlds; no viability run on 6–10 was made until the confirming one.

**One lever at a time,** from the starting numbers:

| Lever                        | Herd grazers (8) | Archipelago, of 15 (3 / 7) | Kept                     |
| ---------------------------- | ---------------- | -------------------------- | ------------------------ |
| `BITE_BACK_SHARE` 1          | 17               | 0 / 0                      | the direction, yes       |
| `BITE_BACK_SHARE` 0.5        | 1                | 1 / 5                      | no                       |
| `CARCASS_ENERGY_PER_MASS` 45 | 8                | 0 / 2                      | no                       |
| `HEALTH_PER_MASS` 20         | 9                | 1 / 1                      | yes, as the second lever |
| `HEALTH_PER_MASS` 25         | 9                | 0 / 0                      | no                       |
| `HEALTH_PER_MASS` 12         | 8                | 1 / 5                      | no                       |
| `HEALTH_MASS_EXPONENT` 1.3   | 8                | 0 / 3                      | no                       |

`BITE_BACK_SHARE` 1 alone passed viability and the long run but failed the Balance Bar on Classic, which held fewer Boids at 2× Food regrowth (316) than at 1× (339).

**A second lever, with `BITE_BACK_SHARE` 1.** Mean Boids at the end at 1× / 2×, Random Seeds 1–5 and 11–15:

| Second lever                  | Swallowers (14) | Classic (343 / 386) | Archipelago (371 / 497) | Kept |
| ----------------------------- | --------------- | ------------------- | ----------------------- | ---- |
| `HEALTH_PER_MASS` 20          | 21              | 372 / 483           | 467 / 625               | yes  |
| `CARCASS_ENERGY_PER_MASS` 45  | 21              | 339 / 389           | 436 / 701               | no   |
| `CARCASS_ENERGY_PER_MASS` 50  | 21              | 318 / 526           | 445 / 250               | no   |
| `carcassFadeTicks` 1,800      | 20              | 378 / 393           | 411 / 331               | no   |
| carnivore `CRUISE_SPEED` 0.75 | 15              | 329 / 455           | 530 / 335               | no   |
| carnivore `CRUISE_SPEED` 0.5  | 19              | 334 / 606           | 466 / 361               | no   |
| `HEALTH_MASS_EXPONENT` 1.3    | 7               | 400 / 584           | 409 / 400               | no   |
| `BITE_SIZE_FADE` 2 to 3       | 18              | 403 / 662           | 485 / 695               | no   |
| `BITE_SIZE_FADE` 2 to 4       | 17              | 387 / 548           | 448 / 543               | no   |
| `BITE_SIZE_FADE` 2 to 5       | 18              | 335 / 599           | 352 / 419               | no   |

With `HEALTH_PER_MASS` 20 as well, the Balance Bar failed on Archipelago, where carnivores lasted in 3 of 5 Random Seeds.

**A third lever,** in Archipelago over Random Seeds 1–15 and 16–45, with `BITE_BACK_SHARE` 1:

| With                                                    | Of 45 | Kept     |
| ------------------------------------------------------- | ----- | -------- |
| nothing more                                            | 3 / 4 |          |
| `HEALTH_PER_MASS` 18                                    | 3 / 8 | no       |
| `HEALTH_PER_MASS` 20                                    | 0 / 6 |          |
| `HEALTH_PER_MASS` 25                                    | 2 / 4 | no       |
| `HEALTH_PER_MASS` 30                                    | 1 / 4 | no       |
| `HEALTH_PER_MASS` 20, carnivore `CRUISE_SPEED` 0.5      | 0 / 1 | see next |
| `HEALTH_PER_MASS` 20, `CARCASS_ENERGY_PER_MASS` 60      | 3 / 6 | no       |
| `HEALTH_PER_MASS` 20, `CARCASS_ENERGY_PER_MASS` 50      | 1 / 2 | no       |
| `HEALTH_PER_MASS` 20, `carcassFadeTicks` 3,600          | 2 / 5 | no       |
| `HEALTH_PER_MASS` 20, `STARVING_ENERGY_PER_HEALTH` 0.25 | 0 / 6 | no       |
| `HEALTH_PER_MASS` 20, `BITE_SIZE_FADE` 4 to 8           | 4 / 6 | no       |
| `HEALTH_PER_MASS` 20, `BITE_SIZE_FADE` 2 to 3           | 0 / 0 | see next |
| `HEALTH_PER_MASS` 20, `BITE_SIZE_FADE` 2 to 4           | 0 / 0 | see next |
| `BITE_SIZE_FADE` 2 to 3                                 | 2 / 2 | see next |
| `BITE_SIZE_FADE` 2 to 4                                 | 0 / 1 | no       |
| `BITE_SIZE_FADE` 2 to 5                                 | 5 / 7 | no       |
| carnivore `CRUISE_SPEED` 0.5                            | 3 / 6 | no       |

**The full gates.** Viability is on Random Seeds 1–5, then 11–15 where run, as darter, herd, tank, scavenger, swallower, pack, solo; 11–15 has herd, tank, swallower, pack, solo.

| Share | Health | Fade or Cruise speed | Random Seeds 1–5           | 11–15              | Failed                     |
| ----- | ------ | -------------------- | -------------------------- | ------------------ | -------------------------- |
| 1     | 15     | fade 2 to 3          | 23, 18, 14, 21, 18, 24, 20 | 15, 15, 11, 22, 21 | swallowers on 11–15        |
| 1     | 20     | fade 2 to 3          | 20, 22, 16, 20, 17, 22, 18 | 20, 14, 17, 23, 19 | –                          |
| 1     | 20     | fade 2 to 4          | 20, 18, 16, 21, 20, 14, 18 | 17, 16, 19, 20, 17 | –                          |
| 1     | 20     | Cruise speed 0.5     | 17, 17, 18, 20, 23, 18, 21 | 13, 18, 22, 14, 14 | –                          |
| 0.9   | 20     | fade 2 to 3          | 21, 14, 13, 20, 20, 23, 17 | 16, 14, 12, 22, 15 | swallowers on 11–15        |
| 0.9   | 20     | Cruise speed 0.5     | 19, 15, 20, 21, 22, 16, 21 | 12, 19, 20, 13, 16 | the Balance Bar on Canyons |
| 0.9   | 20     | fade 2 to 4          | 16, 15, 19, 20, 16, 19, 13 | 18, 16, 15, 18, 16 | –, **kept**                |

**A fade of 2 to 4 with Health left at 15** was dropped after its screens, without the full gates. Health 20 had already been taken as the second lever, with the fade still at 3 to 5, and a fade of 2 to 3 with Health 15 then failed swallowers on Random Seeds 11–15. In its own screens, at a share of 1, it did well: swallowers 17, packs 18, and carnivores lost in 1 of 45 Archipelago Worlds. At a share of 0.9 it was never tried. So whether Health needs to move at all with the chosen fade is not shown.

Ending the fade at 3 leaves a tank unable to Bite back at a small hunter. At a share of 0.9 tanks scored 13 with it against 19 with a fade ending at 4, but 16 against 16 at a share of 1, so the cost to tanks is likely rather than shown. With that fade and Health, shares of 0.8 and 0.75 gave herds 15 and 19, and lost Archipelago's carnivores in 1 and 2 of 45 Worlds. With that fade and Health at 15, a share of 0.9 gave herds 17 and lost them in 1.

**Why 0.9 and not 1.** At 1 a Bite back is as strong as a hunter's Bite, so the rule that it is weaker would be gone in all but name. Full strength has a little more to spare over Random Seeds 1–5 and 11–15, within chance, so dropping the rule for a simpler fight is open to the user.

**Hunters on tough herds.** Bites back were first weakened so that packs and lone hunters could live where the only starting grazers are the designed herd grazers. Viable, of 25, with the lineage alive in brackets:

| Numbers                                          | Pack hunter | Solo hunter |
| ------------------------------------------------ | ----------- | ----------- |
| before the retune                                | 24 (25)     | 14 (20)     |
| share 0.9, Health 20, fade 2 to 4: **kept**      | 12 (18)     | 8 (19)      |
| share 1, Health 20, fade 2 to 4                  | 12 (18)     | 9 (16)      |
| share 0.9, Health 20, fade 2 to 3                | 12 (19)     | 10 (20)     |
| share 1, Health 20, fade 2 to 3                  | 9 (16)      | 4 (16)      |
| share 0.9, Health 20, carnivore Cruise speed 0.5 | 14 (17)     | 4 (13)      |
| share 1, Health 20, carnivore Cruise speed 0.5   | 12 (16)     | 8 (15)      |

So herds were made safer partly at their hunters' cost. Packs are still viable on tough herds in about half of Worlds. Whether they do better there than lone hunters isn't shown: 12 against 8 viable, and 18 against 19 alive, are within chance.

Not tried: the herbivores' Cruise speed, Food's amounts and the Speciation threshold, since the gates passed without them.
