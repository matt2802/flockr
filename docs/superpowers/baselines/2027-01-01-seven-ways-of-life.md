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
