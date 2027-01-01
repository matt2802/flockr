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
