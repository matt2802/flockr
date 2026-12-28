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

To be filled in by the retune (Task 9).
