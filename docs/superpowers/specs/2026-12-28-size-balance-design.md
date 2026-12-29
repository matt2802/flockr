# Size balance: small, medium and big Boids all viable

A stage of the behaviour model redesign (`docs/superpowers/specs/2026-12-27-behaviour-model-design.md`), added between stage 2 (Ratings and Power, PR #114) and stage 3 (Movement and Drives). Branch `feat/size-balance`.

## Intent

After stage 2, herbivores drift small on every Landscape (herbivore Mass ends around 0.12–0.8 against a start of 1.33). Runaway size rose from 37 to 51, and Boid counts doubled, reaching about 5,400 in Archipelago at 2× Food regrowth, far beyond the ~2,000 Boids the hot path is built for.

The user wants **small, medium and big Boids all viable, coexisting in varied ways**: sometimes a small and a big Species split a World between them, sometimes one medium Species fills both roles. **The Landscape tilts the odds and chance decides** (user). The user suspects the balance of size's upsides and downsides is off, and that small Boids evolve faster; the spike below confirms both. The user also asked for an **Attitude towards different sizes of Food**, so that a Species' behaviour can follow its size to the Food that suits it.

## What the spike found

A throwaway spike (2026-12-28; Classic and Archipelago, 5 seeds, 1×, full 36,000 ticks; report kept in the PR) measured which advantages of being small drive the drift:

- **The population growth is headcount, not more Food.** Food eaten is pinned at the Food Budget (17.4–18.3 a tick against regrowth of 17.24) in stage 1, stage 2 and every variant. Herbivore n × Mass^0.75 is about constant per Landscape. The same Energy feeds more, smaller Boids, which also breed about twice as often. Seeds that lose their carnivores swell further (1,400–2,200 Boids).
- **The main cause is how stage 2 prices Ratings.** Power's share of living cost scales with Mass^0.75 like the rest, so a small Boid buys the same absolute speed and Sight for less. Pricing Power's share in absolute Energy (Mass^0) roughly doubles herbivore Mass (Classic 0.58 → 1.00, Archipelago 0.18 → 0.36), grows carnivores (0.74 → 1.46), returns Boid counts to stage-1 levels (349 / 462) and nearly stops Speciation bursts. Pricing by Mass^1 makes it worse.
- **The edge in Reproduction is a smaller, separate cause.** Reproduction Energy in proportion to Mass makes generations faster as Boids shrink: a Mass-0.2 Species on the same Food has about 5× the births per tick, so 5× the Mutations. Scaling reproduction Energy with Mass^0.75 halves births and nearly stops Speciation bursts; stacked with absolute Power pricing, Classic herbivores reach Mass 1.61, with "large grazer" in 2 of 5 seeds.
- **Turning mainly matters to carnivores** (without the light-Boid turning edge, carnivore Mass rises to about 1.25).
- **Food grain decides mean size**: on Classic's layout with the same Food Budget, all crumbs ends at herbivore Mass 0.22, the usual mix at 0.58, all bushes at 0.86. But **no variant split into a small and a big Species in one seed**: nothing makes specialising pay, so a medium generalist takes mixed Food.

Correction to the spike's report: a Mouthful cut short by what is left holds a Boid for that part of its Eating Time (`swallow` in `eating.ts`), so a big Boid does not waste whole Eating Times on crumbs. Small wins on crumbs because every Boid finds crumbs at the same rate while a big one needs more of them.

## Success (this stage)

Measured in the balance harness on all 5 Landscapes × 5 seeds (numbers are Claude's call):

- **Gate:** the sprint's stage gate (no seed falls to 0 Boids; more Boids the faster Food regrows; at least 2 Species alive in 4 of 5 seeds), **plus** mean Boids at the end under 2,000 on every Landscape at 2× Food regrowth (the hot path's budget, `docs/coding-standards.md`).
- **Reported, the point of the stage** (aimed at in the retune, reported plainly if missed):
  - **Size splits happen:** at least 3 of the 25 seeds end with two herbivore Species alive whose average Masses differ by at least 2.5×.
  - **Medium endings happen too:** at least 3 of the 25 seeds end with a single herbivore Species, or with all herbivore Species within 1.5× of each other in Mass, between the Niche rules' small and large lines (Mass 0.5–2).
  - **Landscapes differ:** the Landscapes' median herbivore Mass spans at least 2× from the lowest to the highest Landscape.
  - **Runaway size falls** against stage 2's 51, and Boid counts at 1× fall back towards stage 1's.
  - The existing success criteria (carnivores alive, Niches, distinct endings, Power, Runaway) are reported against stage 2, as every stage does.

## Goals, non-goals, anti-goals

- **Goals:** remove the unearned advantages of being small; give big and small each an edge on some kind of Food, so mixed Food can hold both; let behaviour follow size to that Food; let the Landscapes lean different ways.
- **Non-goals:** big Boids being hard for small hunters to kill (hunting, stage 4); cruise and sprint (stage 3); new Landscapes; changing the Niche labelling rules (frozen in stage 1).
- **Anti-goals:** a fixed best size, small or big, winning every run; per-size special cases instead of laws through Mass (the user's standing preference); a World where only one Landscape ever splits.

## Constraints

- The sprint's constraints hold: the pure deterministic core tested through its seam (ADR 0002); the hot path allocates nothing per tick; every number is a design ratio in `tunables.ts`; Glossary terms first.
- **A plain Mass-1 Boid's Upkeep, Digestion and reproduction Energy stay as they are**, so everything tuned against a Mass-1 Boid keeps its meaning. Each law below is written so it is unchanged at Mass 1.
- One retune, last, after every rule change (the user's standing preference).

## Approaches

- **A. Fix the drift only:** price Ratings partly in absolute Energy, trim the edge in Reproduction, give each Landscape its own Food mix. Measured to work; ends with one size per run.
- **B. A, plus an edge for each size on Food, and Attitudes towards Food by size:** mixed Food can split into small and big, uniform Food leaves one medium Species, and the Landscape tilts the odds. More design and tuning.
- **C. Feeding edges only, keeping stage 2's pricing:** keeps ADR 0010 intact, but the spike shows Food grain alone leaves herbivores small (0.86 at best) while Ratings stay cheaper for small Boids.

**Picked: B (user).** The user added the Food Attitudes.

## The design

### 1. Ratings cost absolute Energy (reopens part of ADR 0010)

Power's share of living cost no longer grows with Mass. A Boid's living cost becomes:

`LIVING_ENERGY_PER_MASS × ((1 − s) × Mass^0.75 + s × Mass^p × Power / 100)`

with `s = POWER_SHARE_OF_LIVING` as today and a new tunable `POWER_MASS_EXPONENT = p`, **starting at 0** (the spike's measured form). At Mass 1 this equals today's cost at any Power. The retune may raise p towards 0.75 if absolute pricing overshoots (big Boids taking every run). This is close to what stage 1 had (flat Sight and Bite costs), now on the Power curve. Needs a new ADR (0011) amending ADR 0010's "Power's share grows with Mass as the rest does".

### 2. A smaller edge in Reproduction

Reproduction Energy grows with `Mass^b`, a new tunable `REPRODUCTION_MASS_EXPONENT = b`, **starting at 0.75** (measured), retunable between 0.75 and 1. Energy Capacity stays a multiple of reproduction Energy, so a Boid can always hold enough to reproduce. At Mass 1 both are unchanged.

Consequence to state plainly in the ADR: with b = 0.75, a full Energy store lasts the same time at any size. Small Boids still run dry sooner through the Gut (Gut capacity grows with Mass, Digestion with Mass^0.75), and they still need fewer Energy to breed, only no longer _proportionally_ fewer. The user's intuition "small Boids hold less and drain faster" survives in the Gut, not in the store.

### 3. Eating Time gets a fixed part (amends ADR 0005)

Every Mouthful holds a Boid still for a **fixed part, the same at any Mass**, plus today's part that grows with Mass^0.5. A Mouthful cut short by what is left (a crumb) or by Gut room still pays the whole fixed part, and its share of the rest.

- A small Boid at a bush takes many tiny Mouthfuls and pays the fixed part on each: its intake per tick against its needs falls, and it stands exposed at the bush longer.
- A big Boid on crumbs pays the fixed part for a scrap each time, against needs that grow with Mass^0.75.
- So crumbs favour small, bushes favour big, and Food of a few Mouthfuls favours medium. One law that pushes both ways is what lets two sizes split mixed Food (disruptive selection), where today a medium generalist wins.

**Unchanged at Mass 1 (Claude's call, after the builder check):** a Mass-1 Boid's whole Eating Time stays what it is (10 ticks). The fixed part is taken out of it, not added on top: Eating Time per whole Mouthful = `fixed + (EATING_TIME_TICKS_PER_MASS − fixed) × Mass^0.5`. The Mouthful, and so every Food's Energy through `foodRichnessOfMouthfuls`, is untouched. The fixed part is a new tunable, a share of a Mass-1 Boid's whole Eating Time; **start at half of it** (Claude's call). This is not a new term: the Glossary's Eating Time entry is rewritten to include it, and "handling time" stays on its Avoid list.

**Mechanism check first (Claude's call):** the spike never measured this law. Before building the rest, the plan's first task probes it in the harness on Classic: does the fixed part, with sections 1 and 2, produce any seed with two herbivore Species at least 2.5× apart in Mass? If not, the builder reports back with what was tried before the remaining tasks go ahead, because the stage's point rests on it.

### 4. Food bands: Attitudes towards small and rich Food (user's idea; replaces the Food Attitude)

The single Food Attitude becomes two, like the Size bands, by the Food's **Food Richness** (the Energy it grew with, as `food.ts` stores it, not what is left of it) measured in the Boid's own Mouthfuls (the Cue):

- **small-Food Attitude**: towards Food whose Food Richness is less than about one of its Mouthfuls;
- **rich-Food Attitude**: towards Food whose Food Richness is several of its Mouthfuls or more.

Food Richness, not the Energy left, is the Cue (Claude's call, after the builder check): a part-eaten bush stays rich Food until it is gone, so the blended Attitude never changes mid-meal and can be worked out per Food. Reading the Energy left instead would add a second route to a split (a big Boid leaving a bush's remnant to small Boids); it is noted as a later option, not built.

They blend smoothly between the two edges, as the Size bands do, so the Attitude never jumps (edges at 1 and 4 Mouthfuls, Claude's call). Measured in the Boid's own Mouthfuls, the same crumb is a full meal to a small Boid and a scrap to a big one, so a Species growing big keeps its Food Attitudes' meaning.

- A Boid eats a Food it touches only if its blended Attitude towards that Food is positive (today: only if its Food Attitude is positive).
- Of the Food in Sight, a Boid heads for the one it is drawn to most, not just the nearest: the target with the highest blended Attitude weighed against distance (the exact weighing is left to the builder; one target at a time and no per-tick allocation, as today).
- **The plain Seeds start with both equal to today's Food Attitude** (herbivore 1, carnivore 0), so a plain Boid behaves exactly as today, and Mutation gives each a gradient to evolve along.
- The Species Card's single Food row becomes two rows.

### 5. Landscapes tilt the odds (amends ADR 0007)

Each Landscape's Food mix leans a different way; chance decides within it:

- **Archipelago** (crumbs, as today) leans small.
- **Oasis** (one rich bush, as today) leans big.
- **Classic** (two bushes and eight crumb Patches, as today) has room for both: the Landscape most likely to split.
- **Canyons** moves to medium Food, at the painting default of 2 Mouthfuls, so a medium Species can take everything (Claude's call).
- **Riverlands** keeps its rich and poor stretches.

The retune may adjust these richnesses, keeping each Landscape's lean. Food Budgets stay as they are.

## The harness

- A new reported criterion, **size endings**: per seed, the **established** herbivore Species alive at the end: at least 10 Boids, or at least 5% of the seed's herbivores, whichever is larger (Claude's call, after the builder check), so a one-Boid offshoot of a Speciation burst can neither make a split nor spoil a medium ending (Diet below the carnivore threshold) with their average Masses. It judges the "size splits happen", "medium endings happen" and "Landscapes differ" lines above, and prints each seed's herbivore Masses on the seed-ending line.
- The 2× Boid-count line joins the gate.
- The Niche rules are unchanged (frozen in stage 1).

## The retune

One task, last. It may move p, b, the fixed part of Eating Time, the Food band edges, the Landscapes' Food richnesses (keeping each lean), the Speciation threshold and anything else needed, but not the Niche rules or the Mass-1 anchors. It records a baseline document, `docs/superpowers/baselines/2026-12-28-size-balance.md`, against stage 2's.

## ADRs touched

| ADR                                | Effect                                                                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0003 Traits trade off through Mass | Amended: the Reproduction Energy law's exponent.                                                                                                                               |
| 0005 Gut and Eating Time           | Amended: the fixed part of Eating Time.                                                                                                                                        |
| 0007 Landscapes                    | Amended: each Landscape's Food mix leans a size.                                                                                                                               |
| 0010 Ratings and Power             | Amended by the new ADR: Power's share priced in absolute Energy.                                                                                                               |
| **0011 (new)**                     | Size is balanced by absolute Rating prices, a smaller edge in Reproduction and Food grain. Considered options: A, B and C above, and pricing Power by Mass^1 (measured worse). |

## Changes to the sprint plan

- This stage is inserted between stages 2 and 3; the sprint design doc's Stages list gains it.
- **Stage 4's "small meals are eaten on the move" (Claude's call in the sprint doc) is revisited.** As written, a big Boid would eat crumbs without stopping, erasing small Boids' edge on crumbs and undoing this stage. Stage 4's spec must keep the fixed part of Eating Time for every Mouthful, or replace the edge with another one. Noted in the sprint doc now.

## Glossary changes

- New: **Food bands** (the two Attitudes and the Cue, in a Boid's own Mouthfuls). Avoid: food preference, taste.
- Rewritten: **Attitude** and **Cue** (the Food Attitude becomes the Food bands), **Food**, **Eating Time** (the fixed part), **Power** (priced in absolute Energy), **Reproduction** and **Mass** (the Reproduction Energy law), **Energy Capacity** if its wording depends on the Reproduction Energy law.

## Left to the builder

- The exact weighing of Attitude against distance when choosing a Food target, within one target at a time and no per-tick allocation.
- The smooth blend between the Food band edges (the Size bands' smoothstep is the model).
- Where the Food band Cue is computed so the hot path stays allocation-free.
- How the harness prints size endings.
