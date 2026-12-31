# Species at a glance baseline

The new Niche labels, held near a cut-off, read on the same runs as the old ones. The sim is unchanged: only the labels and Species' names differ.

- **Before:** `main` at 94a964a.
- **After:** `feat/species-at-a-glance` at a56479e.

Every run is `npm run balance -- --landscape <name> --seeds 1,2,3,4,5 --rates 0.5,1,2`: 5 Random Seeds, 36,000 ticks, Food regrowth 0.5×, 1× and 2×, both builds on arm64 (`uname -m`). The Boid counts, populations and ending averages are equal between the two builds on all five Landscapes. Outputs are kept outside the repo, in the scratchpad.

Two things to know when reading them:

- A living Species that ate nothing in the last two minutes now keeps its last Niche, where the old harness gave it none.
- Species' names differ between the two sets of outputs, because the new build renames them.

## The gate

**The gate passed on all five Landscapes, before and after.** Only its Niche conditions can differ, and the others give the same figures.

| Landscape   | Gate before / after | Random Seeds with 3 Species in different Niches, 1×, before → after (at least 4) | Random Seeds ending with the commonest set of Niches, before → after (at most 3) |
| ----------- | ------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Classic     | PASS / PASS         | 4 → 5                                                                            | 1 → 2 (grazer + large scavenger + scavenger)                                     |
| Archipelago | PASS / PASS         | 5 → 5                                                                            | 2 → 2 (grazer + large swallower + small grazer)                                  |
| Canyons     | PASS / PASS         | 5 → 5                                                                            | 1 → 1                                                                            |
| Oasis       | PASS / PASS         | 5 → **4**                                                                        | 1 → 1                                                                            |
| Riverlands  | PASS / PASS         | 5 → **4**                                                                        | 1 → 1                                                                            |

**Oasis and Riverlands pass at the minimum: one more Random Seed short of 3 Niches would fail either.** The Random Seeds that miss are 3 on Oasis (grazer and scavenger) and 2 on Riverlands (grazer and drinker).

Outside the gate, the Random Seeds with 3 Niches change on two Landscapes, both at 2×: Canyons 3 → 2 and Oasis 4 → 5.

### Boids and carnivores at each rate

The same before and after, since the sim is.

| Landscape   | Mean Boids at the end, 0.5× / 1× / 2× | Random Seeds with carnivores alive, 0.5× / 1× / 2× |
| ----------- | ------------------------------------- | -------------------------------------------------- |
| Classic     | 167 / 241 / 412                       | 4 / 5 / 5                                          |
| Archipelago | 246 / 377 / 1131                      | 5 / 5 / 2                                          |
| Canyons     | 171 / 303 / 763                       | 4 / 5 / 3                                          |
| Oasis       | 146 / 261 / 569                       | 5 / 5 / 5                                          |
| Riverlands  | 173 / 296 / 484                       | 5 / 5 / 5                                          |

## Flicker

A quick flip is a label a Species leaves and comes back to within 30 seconds. Counted over all five Landscapes, Random Seeds 1 and 2, ten minutes each:

| Labels                                    | Quick flips | Gate                                               |
| ----------------------------------------- | ----------- | -------------------------------------------------- |
| As first built, read afresh each time     | 71          | Passed on all five                                 |
| Averaged over two minutes                 | 26          | Oasis failed, with 3 Niches in 3 of 5 Random Seeds |
| Held until clearly past a cut-off (final) | 1           | Passes on all five                                 |

So labels are held. A held label depends a little on what its Species was before: Stout Wick (Riverlands, Random Seed 1) ends as a drinker, where read afresh it would be a large scavenger.

## Species in each role

Living Species at the end of the run, all 25 runs at each rate (5 Landscapes × 5 Random Seeds):

| Food regrowth | grazer | hunter | pack hunter | scavenger | swallower | drinker |
| ------------- | ------ | ------ | ----------- | --------- | --------- | ------- |
| 0.5×          | 117    | 1      | 0           | 27        | 8         | 1       |
| 1×            | 105    | 3      | 0           | 46        | 13        | 12      |
| 2×            | 62     | 2      | 0           | 68        | 9         | 15      |

At 1×, by Landscape:

| Landscape   | grazer | hunter | pack hunter | scavenger | swallower | drinker |
| ----------- | ------ | ------ | ----------- | --------- | --------- | ------- |
| Classic     | 25     | 1      | 0           | 8         | 0         | 3       |
| Archipelago | 22     | 0      | 0           | 1         | 11        | 1       |
| Canyons     | 15     | 0      | 0           | 17        | 0         | 2       |
| Oasis       | 21     | 2      | 0           | 10        | 0         | 1       |
| Riverlands  | 22     | 0      | 0           | 10        | 2         | 5       |

**The aim of at least one swallower and one drinker at 1× is met** across the Landscapes, but not on each one: **Classic, Canyons and Oasis have no swallower**. Every Landscape has a drinker. No pack hunter is alive at the end of any run.

## Where the old hunters went

At 1×, the old rules gave the 179 living Species these roles: 105 grazers, 31 scavengers and 43 hunters. All the grazers and scavengers keep their role. The 43 hunters are now:

| New role  | Old hunters |
| --------- | ----------- |
| scavenger | 15          |
| swallower | 13          |
| drinker   | 12          |
| hunter    | 3           |

**Why.** The old rule added kills, Swallows and drinks together as live meat, and weighed that sum against Carcasses. The new rule compares each food source by itself. So a Species whose live meat is split over several sources can read as a scavenger, although at least half its meat came from live Boids.

- Riverlands, Random Seed 3, Swift Skimmer (Coral IV before): Swallows gave 24% of its Energy and drinks 23%, 47% together. Carcasses beat each of them, so "large hunter" is now "large scavenger".
- Oasis, Random Seed 3, Skimmer (Coral before): drinks gave 35% and Swallows 3%. It was a "drinker hunter", so its live meat at least matched its Carcasses. Carcasses still beat every single source, so it is now a "scavenger".

**Decided by the user (2026-12-30):** the label rule is right. Hunters are few because the sim lets one Species split its feeding between kills, Swallows and drinks too freely. That is future work with its own spec, and nothing was changed here in response.

The old labels' word "drinker" (at least a quarter of its Energy from drinks) was on 38 Species at 1×. As a role, drinker now needs drinks to be the largest source, or to have been and still be close to it, and 12 Species have it.

## Shared labels

Pairs of living Species in one run, at 1×, that share a label although one of their six bars is at least 5 points apart. Reported, not gated.

| Landscape   | Pairs  | Random Seeds with one | The most different pair                                                      |
| ----------- | ------ | --------------------- | ---------------------------------------------------------------------------- |
| Classic     | 11     | 3 of 5                | Random Seed 2, Great Skimmer and Dim-eyed Skimmer (grazer): Sight 14.1 / 7.5 |
| Archipelago | 1      | 1 of 5                | Random Seed 3, Thrum and Little Thrum (grazer): Stamina 9.3 / 14.5           |
| Canyons     | 6      | 2 of 5                | Random Seed 2, Swift Quill and Plodding Quill (grazer): Speed 11.9 / 5.5     |
| Oasis       | 3      | 2 of 5                | Random Seed 5, Lurking and Restless Skimmer (scavenger): Bite 17.7 / 10.6    |
| Riverlands  | 3      | 3 of 5                | Random Seed 4, Wide-eyed and Swift Marrow (grazer): Size 11.2 / 5.5          |
| **All**     | **24** |                       |                                                                              |

The most different pair of all is Oasis's: Lurking Skimmer and Restless Skimmer, both "scavenger", with Bite 7.1 points apart.
