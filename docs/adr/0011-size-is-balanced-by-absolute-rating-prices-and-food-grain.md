# Size is balanced by absolute Rating prices, a smaller breeding edge and Food grain

After stage 2 of the behaviour model redesign, herbivores drift small on every Landscape (Mass ends around 0.12 to 0.8 against a start of 1.33), Runaway size Traits rose from 37 to 51, and Boid counts doubled, reaching about 5,400 in Archipelago at 2× Food regrowth, far beyond the ~2,000 Boids the hot path is built for. A spike on Classic and Archipelago (5 seeds, 1×, full length) measured what drives it ([the size-balance spec](../superpowers/specs/2026-12-28-size-balance-design.md)):

- **The growth is headcount, not more Food.** Food eaten is pinned at the Food Budget in every variant. Herbivore n × Mass^0.75 is about constant per Landscape, so the same Energy feeds more, smaller Boids, which also breed about twice as often.
- **The main cause is how ADR 0010 prices Ratings.** Power's share of living cost grows with Mass^0.75 like the rest, so a small Boid buys the same speed and Sight for less. Pricing that share in absolute Energy roughly doubles herbivore Mass and returns Boid counts to stage-1 levels. Pricing it by Mass^1 makes the drift worse.
- **The breeding edge is a smaller, separate cause.** With reproduction Energy in proportion to Mass, a Mass-0.2 Species on the same Food has about 5× the births, so 5× the Mutations. Scaling it with Mass^0.75 halves births.
- **Food grain decides mean size** (all crumbs ends at herbivore Mass 0.22, the usual mix at 0.58, all bushes at 0.86), **but no variant split into a small and a big Species in one seed**: nothing makes specialising pay, so a medium generalist takes mixed Food.

So size needs its unearned advantages removed, and an edge on some Food for each end, so that small, medium and big Boids are all viable and the Landscape tilts which ones coexist.

## Decision

- **Power's share of living cost is priced in absolute Energy.** Living cost becomes `LIVING_ENERGY_PER_MASS × ((1 − s) × Mass^0.75 + s × Mass^p × Power / 100)`, with `p` the tunable `POWER_MASS_EXPONENT`, starting at 0. The retune may raise it towards 0.75 if absolute pricing lets big Boids take every run. This amends ADR 0010; the Mass^0.75 scaling of the rest of living cost stands.
- **Breeding Energy grows with Mass^0.75,** the tunable `REPRODUCTION_MASS_EXPONENT` (retunable up to 1). Energy Capacity stays a multiple of it, so a Boid can always hold enough to reproduce. The consequence: a full Energy store lasts the same time at any size. Small Boids still run dry sooner through the Gut, whose capacity grows with Mass while Digestion grows with Mass^0.75, and they still need less Energy to breed, only no longer proportionally less.
- **Every Mouthful has a fixed part of Eating Time,** the same at any Mass (`EATING_TIME_FIXED_SHARE`, a share of a Mass-1 Boid's whole Eating Time, starting at half). A Mouthful cut short by what is left, or by Gut room, still pays the whole fixed part and its share of the rest. A Mass-1 Boid's whole Eating Time and its Mouthful are unchanged. Crumbs then favour small Boids, bushes favour big ones and Food of a few Mouthfuls favours medium ones: one law that pushes both ways, which is what lets two sizes split mixed Food. This amends ADR 0005.
- **Two Food bands replace the Food Attitude:** an Attitude towards small Food and one towards rich Food (`smallFoodAttitude`, `richFoodAttitude`), blended smoothly by the Food's Food Richness measured in the eater's own Mouthfuls (`FOOD_BANDS`). Plain Seeds start both equal to today's Food Attitude, so a plain Boid behaves as before. They let a Species' behaviour follow its size to the Food that suits it.
- **Landscapes lean a size,** each by its Food mix: Archipelago small, Oasis big, Classic room for both, Canyons medium, Riverlands its rich and poor stretches. Chance decides within the lean. This amends ADR 0007.

All four numbers are design ratios in `tunables.ts`. Every law equals today's at Mass 1.

## Considered Options

- **A. Fix the drift only:** price Ratings partly in absolute Energy, trim the breeding edge, give each Landscape its own Food mix. Measured to work, but ends with one size per run.
- **B. A, plus an edge for each size on Food and Attitudes towards Food by size.** Chosen. Mixed Food can split into small and big, uniform Food leaves one medium Species, and the Landscape tilts the odds. More design and tuning.
- **C. Feeding edges only, keeping ADR 0010's pricing.** Rejected: the spike shows Food grain alone leaves herbivores small (0.86 at best) while Ratings stay cheaper for small Boids.
- **Power priced by Mass^1.** Rejected: measured worse than today, since it makes Ratings cheaper still for small Boids relative to big ones' needs.

## Consequences

Measured after the one retune ([the size-balance baseline](../superpowers/baselines/2026-12-28-size-balance.md)), on all five Landscapes, 5 Random Seeds each, against stage 2:

- **The retune moved three numbers.** The Speciation threshold fell from 0.19 to 0.145: with Boids no longer shrinking, 0.19 all but stopped Speciation, so no second herbivore Species could form. The fixed part of Eating Time rose from half to 0.6 of a Mass-1 Boid's whole Eating Time: at a half, intake at a bush against Upkeep peaks at Mass 1, so bushes favoured medium Boids, and at 0.6 the peak is at Mass 2.25. Crumbs fell from half a Mass-1 Mouthful to a quarter, on every Landscape that grows them and on Fertile Ground. `POWER_MASS_EXPONENT` stays 0, `REPRODUCTION_MASS_EXPONENT` 0.75 and `FOOD_BANDS` 1 and 4 Mouthfuls.
- **The drift to small is gone, and the crowding with it.** Mean Boids at 1× are 339, 566, 328, 379 and 363 (stage 2: 795, 845, 666, 669, 712), and at 2× every Landscape is under the hot path's 2,000 (Archipelago 1,567, against 5,426). Runaway size or speed Traits fell from 51 to 19. The gate, crowding included, passes on all five Landscapes.
- **The Landscapes lean different ways.** Median herbivore Mass is 0.32 on Archipelago, 0.98 on Canyons, 1.35 on Oasis, 1.57 on Riverlands and 1.61 on Classic, 5× apart. 16 of the 25 seeds end medium.
- **Splits happen, but rarely.** 3 of the 25 seeds split into a small and a big herbivore Species, all on Riverlands, which meets the aim of 3, but the next 25 Random Seeds split none: about 6% of seeds split over 50. Classic, laid out to split most often, split in none of its five after the retune. Splitting follows how many Species are founded, and no tunable tried raised it without Speciation bursts. Varied coexistence is there, chiefly as Landscapes leaning to different sizes and seeds of one Landscape ending at different sizes; a small and a big Species sharing one World is an occasional outcome, not a usual one.
- **Speciation is much commoner,** about 19 Species founded in ten minutes of Classic at 1× and 60 at 2×, against 2 in stage 2, most of a Boid or two that soon die. The Species list churns more, and the Power criterion now fails on every Landscape, on those short-lived Species.
- **The fixed part of Eating Time's own part in splits is not established.** Without it, Classic and Riverlands over 10 Random Seeds split 0 times in 20, against 3 with it, at either value tried: in its favour, but within chance.
- **Archipelago ends small in every seed** (0.25 to 0.34), its lean, so it has no medium endings and no splits.
- Divergence weighs every Trait equally (ADR 0004), so a Species whose Boids span small and big sizes can stay one Species, and read as one medium ending, until its lineages diverge in many Traits at once. A later stage may revisit that if splits should be commoner.
