# Stage 2: Ratings and Power

Stage 2 of the behaviour model redesign (`docs/superpowers/specs/2026-12-27-behaviour-model-design.md`, "the design" below). Read the design first: this spec carves stage 2 out of it and settles what the design left open for this stage. Where the two disagree, this spec wins for stage 2.

Marked **(user)**: decided by the user. Marked **(Claude's call)**: proposed by Claude, open to correction. Unmarked detail is left to the builder (see the last section).

## Intent

Evolution produces power creep, not specialisation (the design, cause 2): behavioural Traits are free, and the laws through Mass make every physical Trait cheaper for a small Boid, so Species drift towards "ever smaller and faster" and grow stronger overall. The stage-1 baseline shows it: size or speed is a Runaway Trait in every Landscape (37 across 25 seeds), and plain starts narrowed the endings from 20 distinct sets of Niches to 13.

Stage 2 makes evolution roughly zero-sum. Each physical attribute that is strictly better when free becomes a **Rating** from 0 to 20, and their total, priced on a rising curve, is a Boid's **Power**: a soft budget that costs living Energy and that Mutation pulls back towards 100. A Species gets better at one thing by getting worse at another. At the same time stage 2 reshapes how Boids react to each other and flock, so that the Genome takes its new shape once, before stages 3 and 4 build on it: size bands replace the single size Attitude, one Herding Trait replaces cohesion and alignment, separation becomes a law, and the approach and group-size Cues go.

## Success

Stage 2 is judged by the stage gate and by a report against the stage-1 baseline (the design, Constraints):

- **The gate, on every Landscape (user):** no seed falls to 0 Boids; more Boids the faster Food regrows; at least 2 Species alive in 4 of 5 seeds.
- **Reported, compared with the stage-1 baseline (re-read under the new herding rule, below):** carnivore survival, seeds with 3 Niches, distinct sets of Niches, Runaway size or speed Traits, and now the Power criterion.
- **What stage 2 hopes to move:** fewer Runaway size or speed Traits, and the Power criterion passing. The success criteria aren't required until stage 4, and a stage-2 result that doesn't move them is reported plainly, not tuned around.

## Goals, non-goals, anti-goals

**Goals:** the Genome reshaped as below; Power built and reported; the herding Niche rule rebuilt on behaviour and the baseline re-read under it; one retune that passes the gate; every mechanism In Play.

**Non-goals (stage 3 or 4, per the design):** cruise and sprint speeds, Stamina, Drives, gestation, swallowing, feeding style, small meals on the move. Movement stays a single speed. Loading Species Codes made before this change (none are implemented). The storytelling UI.

**Anti-goals:** the design's three (a new single winner, roles written into the model, a model too complicated to explain), plus: Power that quietly prices size, so that small Boids buy speed with points they save or big Boids are rewarded twice.

## Constraints

- Everything in the design's Constraints: the pure, deterministic core (ADR 0002); the hot path (about 2,000 Boids at 60 ticks a second, no per-tick allocation); glossary first; laws through Mass and tunables as design ratios in `tunables.ts`.
- **Derived quantities are worked out once per Boid, when it is added, never per tick** (Claude's call): a Rating's physical quantity, Power and the living cost it sets, as the Mass laws are cached today (`MassLawCache` in `src/core/mass.ts`).
- The Niche rules stay frozen except for the herding rule, which this stage must change because the Trait it reads is removed. That change is called out in the PR and the baseline is re-read under it (the design, Measurement).

## Approaches

The design settled the approach for the whole sprint (B: four stages, each its own spec, PR and retune). Within stage 2 the open choice was how the harness reads "herding" once the cohesion Trait it reads (`scripts/niches.ts`, average cohesion ≥ 2) is gone:

1. **From behaviour: how closely a Species' Boids keep together, measured in the harness from Boid positions.** Model-independent, so the same rule reads the stage-1 baseline again and the comparison holds.
2. **From the new Herding Trait above a threshold.** Simple, but the stage-1 baseline can't be read by it, so the herding prefix stops being comparable across stages.
3. **Drop the herding prefix until stage 3.** Loses the herd Niche from the report for a stage.

**Picked: 1 (user).**

## The Genome

### Ratings (user, with Claude's details)

The physical attributes that are strictly better when free become Ratings from 0 to 20. With movement still a single speed, stage 2 has four (Claude's call; the design's list less the stage-3 ones):

| Rating    | Replaces                                 | Its physical quantity                      |
| --------- | ---------------------------------------- | ------------------------------------------ |
| speed     | `speed`                                  | World units moved per tick                 |
| Sight     | `sightRange` and `sightConeWidthRadians` | the area Sight covers (see Sight below)    |
| Bite      | `bite`                                   | Health one Bite takes before Toughness     |
| Toughness | `toughness`                              | Toughness, as ADR 0006's Bite rule uses it |

- The Genome stores each Rating as a continuous number in [0, 20]; Mutation, Spread and Divergence work on it as on any Trait.
- **A Rating of 10 gives today's default Seed value of its quantity** (Claude's call), so a plain Boid is physically today's plain Boid and the foraging rates, scaled from a Mass-1 Boid's Upkeep, stay where they are. The quantities at 0 and 20, and the shape of the mapping between, are the builder's (see the last section); today's Trait bounds are a starting point, not a requirement.
- Stage 3 splits speed into cruise and sprint and adds Stamina, and re-spreads Power's 100 over six Ratings. Stage 2 doesn't prepare for that beyond keeping the Rating list a single table the code loops over.

### Sight (Claude's call)

- The **Sight Rating** sets the area Sight covers (range² × cone width ÷ 2): the area cap of today (`MAX_SIGHT_AREA`), made a Rating.
- A new behavioural Trait, **Sight shape**, outside Power, splits that area between range and cone width: from narrow and far to wide and near. It replaces today's two Sight Traits and the shrinking of whichever is over the cap.
- A Sight Rating of 10 and the plain Seed's Sight shape give today's default Seed's range and cone width.
- Thicket still halves the range of a Boid inside it.

### Power (user, with Claude's details)

- **Power is the sum of each Rating's price, on a rising curve**, so each point costs more the higher the Rating already is. A Boid with every Rating at 10 has Power 100 (so each Rating at 10 prices at 25 in stage 2).
- **Size stays outside Power (user).** Toughness is a Rating and still adds Mass (the design), so a tank grazer is heavy.
- **Attitudes, Diet, Herding and Sight shape stay outside Power** (the design): they set which way a Boid steers, not how strong it is.

### Power's living cost (user: a soft budget; Claude's form)

- A Boid's living cost becomes `LIVING_ENERGY_PER_MASS × Mass^0.75 × ((1 − s) + s × Power / 100)`, where **s, Power's share of living cost**, is a tunable (Claude's call on the form). Each point of Power costs the same share of what a Boid can digest, whatever its size, because Digestion grows as Mass^0.75 too (the design).
- **The flat Energy costs of Sight and Bite go** (`TRAIT_ENERGY_PER_TICK`): Power's share takes their place. **They are absorbed, not dropped** (Claude's call, after the builder check): today a plain Boid's flat Sight and Bite costs are about 0.0142 per tick, about 40% of its living cost. So `LIVING_ENERGY_PER_MASS` starts at what makes a Mass-1 Boid at Power 100 pay today's living cost including them (about 0.032), and s starts at their share of it (about 0.44). A Mass-1 plain Boid then pays exactly what it pays today, and `MASS_1_UPKEEP` and every foraging rate scaled from it are unchanged; a test pins that. The consequence is deliberate and the design's: the old flat costs didn't grow with Mass, so they weighed heavily on small Boids and hardly at all on big ones. Now they grow as Mass^0.75, so a small Boid pays less than today and a big one more (a Mass-5 Boid about 45% more living cost, a Mass-0.2 Boid about half). The retune watches whether that tips Species towards small, and may move s or the constant, but not the Mass^0.75 scaling.
- **Moving still costs Mass × speed²** at the Environment's movement cost (ADR 0003), so the speed Rating is paid for twice, through Power and through moving. The design accepts this: the small Boid's advantage in moving cost is physics, and Power charges its speed on top.
- `MASS_1_UPKEEP`, which the foraging rates are scaled from, is worked out from a plain Boid (every Rating at 10, so Power 100) with no Toughness Mass, as today, so the foraging rates don't move when s is retuned.

### The pull to the middle (user, with Claude's form)

- **At Reproduction, after Mutation, a Child's Ratings are nudged so that its Power moves a share of the way towards 100.** The share is a tunable (the pull's strength), set in the retune so that most Boids sit within about 90–110 and selection has to work to hold a Species away from the middle (user).
- **Claude's call on the form:** scale all of the Child's Ratings by one factor, chosen so the Power lands where the pull says. Scaling keeps the shape of a Boid's Ratings (what it specialises in) and moves only its total, a Rating at 0 stays at 0, and if the price curve is a power of the Rating the factor has a closed form, so it allocates nothing. The builder may pick another form that keeps the shape; it must be allocation-free and deterministic.
- **The pull is part of Mutation and scales with the Mutation rate** (Claude's call, after the builder check): the share is the pull's strength × the Environment's Mutation rate ÷ its default. So the balance between Mutation's drift and the pull holds whatever the Mutation slider or the harness's `--mutation` says, and at a Mutation rate of 0 there is no pull: a Child is an exact copy of its parent, as today (`mutateTraits`).
- The pull applies to Children only. Spawned Boids and Newcomers start from their Seed with the starting jitter, as today, and their Seeds are chosen near Power 100.

## Reacting to other Boids (user)

- **Size bands:** three Attitudes, towards Boids **smaller** than the Boid, **about its size** and **larger** than it, each from chase through ignore to flee. They replace the single size Attitude.
- They blend smoothly on the relative size Cue, (other − own) ÷ (other + own): one weight per band, together always adding up to 1, so a Boid's Attitude changes smoothly as the other's size crosses a band edge and the hot path has no sudden jumps. The band widths and the blend's shape are the builder's.
- **The Diet Attitude stays** (the design): it is added to the bands' blend.
- **The approach and group-size Cues go** (the design), with their Attitudes and with the group-size count the core keeps for them (`groupSize`, `nextGroupSize`, `GROUP_RANGE`, `GROUP_CUE_HALF_SIZE`), unless the builder finds something else reads them.
- So a Boid's Attitude towards another Boid is its size bands' blend plus its Diet Attitude × the other's Diet. ADR 0001's principle stands: it responds to Cues, never to Species.
- The check that lets a mechanic skip Boids that chase nothing (`mayChaseBoids`) follows: a Boid may chase if any size band is positive or its Diet Attitude is.

## Flocking (user)

- **Herding**, one behavioural Trait from herd through ignore to avoid (Claude's call: the Attitude scale, −5 to 5), replaces the cohesion and alignment weights. Positive steers towards and aligns with the Boid's own Species in Sight, as cohesion and alignment do today; negative steers away from them, with no alignment. Claude's call: at a positive Herding, cohesion and alignment keep today's default ratio to each other (1 to 0.8), so a Herding of 1 flocks as a plain Boid does today.
- **Separation becomes a fixed law** every Boid follows, at today's default weight, a tunable.

## Starting Species and Newcomers

- **The plain herbivore Seed:** every Rating at 10 (Power 100), Herding 1, every size band and the Diet Attitude at ignore, the rest as today's plain herbivore.
- **The plain carnivore Seed** (Claude's call): it must hunt, and with plain starts every Boid is its size, so prey fall in the about-its-size band. It chases the smaller and about-its-size bands and ignores larger Boids. It keeps today's tilt towards Bite (today it has twice the herbivore's), paid for by a lower Rating elsewhere so that its Power stays within 95–105; the builder picks which. Its Diet, Food and Carcass Attitudes stay as today.
- **Newcomers** stay drawn near the Plain Seed of their kind with the starting jitter (stage 1, ADR 0009), and then take the full pull to Power 100 (Claude's call, while planning): jitter across four Ratings can move Power by ±30. So a Newcomer has a random shape of Ratings at Power 100, and joins as an equal.
- Every Seed's Thicket Attitude still starts at ignore.

## Measurement

### Power in the harness and the snapshot

- A Species' average Power is shown and read the same way as its average Mass: from the snapshot's per-Species averages. Whether the core reports it or the harness works it out from the average Ratings is the builder's; worked out from the average Ratings, a convex price curve gives a lower figure than the average of each Boid's Power, so the snapshot should give the average of each Boid's Power (Claude's call).
- **The Power criterion, reported only** (Claude's call on "most"): at the default Food regrowth, of the Species alive at the end of each seed, at least three-quarters have an average Power within 90–110. The Balance Bar's "Power is kept in balance" line, "not checked" in stage 1, reports it.
- The Runaway check reads the new bounds. "No Runaway size or speed Trait" reads the size Trait and the speed Rating.

### The herding Niche rule (user: from behaviour)

- **A Species is herding when, over the closing stretch the Niches are read over (2 minutes), its Boids keep close together:** the average number of other Boids of their own Species within a fixed range of each of its Boids is at or above a threshold. The harness works it out from Boid positions in snapshots taken through the closing stretch; the core gains nothing for it.
- The range is a harness constant equal to today's `GROUP_RANGE` (25 World units), kept in `NICHE_RULES`, since the core's constant goes.
- **The threshold is set where the values naturally break, on the baseline re-read, before any stage-2 run (user), then frozen in `NICHE_RULES`.** "Herding" means a Species whose Boids visibly clump, whatever its Traits say, not a match for the old cohesion ≥ 2 rule. That rule hardly ever fired (2 of 75 Species after plain starts, 9 of 83 before), so matching it would have switched the label off. The calibration set is every Species with a Niche in both stage-1 sections, re-read (about 158). The builder plots or lists each one's closeness value, puts the threshold in the clearest gap between Species that keep apart and Species that clump, and shows the distribution and the chosen gap in the stage-2 baseline. If there is no clear gap, the builder says so and puts the threshold at the widest gap above the middle of the spread. Either way the threshold is fixed before any stage-2 run. The label may then be commoner than it was in stage 1, which moves the re-read baseline's Niche counts. That is accepted: the re-read is the "before", so stage 2 is compared on one yardstick.
- **The re-read:** both stage-1 sections run again with the new rule cherry-picked: "after plain starts" on the stage-1 merge (f298986), and "before plain starts" on 13318a6 with the kill-attribution fix as well, as stage 1 ran it. Both feed the threshold; only "after plain starts" is the "before" stage 2 is compared with. The simulation is unchanged, so only the herding prefix can move. The re-read goes in the stage-2 baseline document, with the old reading alongside so the change of rule shows.
- Every other Niche rule stays as frozen in stage 1.

### The stage-2 baseline

`docs/superpowers/baselines/YYYY-MM-DD-stage-2.md`, in the shape of the stage-1 one: the re-read stage-1 runs, the stage-2 runs after the retune, and a before-against-after section with the same headline table plus the Power criterion.

## The app

- **The Species Card** shows each Rating on its 0–20 scale and the Species' average Power, with Mass and the other derived quantities as today. The physical quantity behind a Rating (speed in World units per second, Sight's range and cone) is shown too, in the row or its tooltip (the builder's). Sight shape, Herding and the three size bands get rows; the removed Traits go.
- **The renderer** draws Sight from each Boid's range and cone width, now derived from its Sight Rating and Sight shape; the snapshot gives the derived values so the renderer doesn't recompute them.
- The new-Species form is unchanged (Random herbivore / Random carnivore).

## Decisions to record

- **A new ADR (0010), reopening ADR 0003:** physical Traits that are strictly better when free become Ratings priced by a soft Power budget. The reasoning is the design's: the laws through Mass didn't stop "ever smaller and faster"; a soft budget with rising prices limits extremes and power creep directly, while Mass keeps the physical trade-offs. Considered Options include ADR 0003's own rejected "flat per-Trait costs" and why this differs (rising, shared, and soft, with a pull to the middle, rather than flat and per Trait), pricing size in Power, and a hard budget. ADR 0003 gets a note pointing at it.
- **ADR 0001 amended:** the Cue list becomes relative size (through the size bands) and Diet; the Flocking Rules become separation (a law) and Herding (a Trait). Its principle is untouched.
- **The glossary, before code:** new entries for **Rating**, **Power**, **Herding**, **Sight shape** and the size bands (one entry naming the three); entries rewritten for **Trait**, **Attitude**, **Cue**, **Flocking Rule**, **Sight**, **Bite**, **Toughness**, **Upkeep**, **Mutation** (the pull) and **Plain Seed**, and any other entry that names a removed Trait or Cue. Each new term's _Avoid_ list includes the obvious rivals (Power: "stats", "points"; Rating: "stat", "level").

## Retune

One retune task, last, after every rule change (the user's standing preference). It sets the Rating mappings' ends, the price curve, s, the pull's strength, the size bands' widths, the Speciation threshold (Divergence now runs over a reshaped Genome, ADR 0004) and anything else needed, until the gate passes on every Landscape. It records in the stage-2 baseline what it changed and why, and reports the success criteria against the re-read stage-1 baseline. It must not tune towards the success criteria at the cost of the gate, and every tunable stays a design ratio. Carnivores may die out more often than in stage 1; that is reported, not fixed (the design, Constraints).

## Left to the builder

- Each Rating's quantity at 0 and 20 and the mapping's shape (linear or otherwise), as long as 10 gives today's default value.
- The price curve's shape, as long as it rises and every Rating at 10 gives 100.
- How Sight shape maps to a split of the area, and its range.
- The size bands' widths and how they blend.
- Whether Power is computed in the core or the harness, within the averaging note above.
- Which tests survive the reshaping. Tests go through the core's seam (`docs/coding-standards.md`); scenario tests stay coarse.
- The names in code, once the glossary has them.
