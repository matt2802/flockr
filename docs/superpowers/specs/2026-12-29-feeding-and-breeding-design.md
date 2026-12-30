# Stage 4: Feeding and breeding

Stage 4 of the behaviour model redesign (`docs/superpowers/specs/2026-12-27-behaviour-model-design.md`), the last, after stage 3 (Movement and Drives, PR #116). Branch `feat/feeding-and-breeding`.

Marked **(user)**: decided by the user. Marked **(Claude's call)**: proposed by Claude, open to correction. Unmarked detail is left to the builder (last section).

## Intent

Three things stand between stage 3's World and the sprint's success:

- **Whales and mosquitoes can't evolve.** Every meal of meat needs a kill, and every kill a Mouthful that holds the killer still (the sprint design's third cause). Big Boids that eat the flies they touch, and small ones that feed by touch without killing, have no way to live.
- **Boom and bust.** A Boid reproduces the Tick it has enough Energy, so a good spell turns at once into half-fed Children, and a Species meets lean times with extra mouths, not banked Energy. Energy Capacity never binds: stage 3 flags Digestion paused at capacity as not In Play on every Landscape.
- **The feeding model is complicated** (user): Sated, the whole-Mouthful check and two sharing rules, each with its own special cases.

So stage 4 brings in (user): **Gestation**, **Swallowing** (the user's whales), **Feeding style** from drink to kill (the user's mosquitoes and stingers), **small meals on the move**, and **a trim** of the fiddly feeding rules. The success criteria become the gate.

## Success (this stage)

Measured in the balance harness on all 5 Landscapes × 5 seeds, at 0.5×, 1× and 2× Food regrowth.

- **The gate (user, option C, 2026-12-29), on every Landscape:**
  - no seed falls to 0 Boids;
  - more Boids the faster Food regrows;
  - crowding: mean Boids at the end under 2,000 at every rate;
  - carnivores survive in at least 4 of 5 seeds;
  - at least 3 Species in different Niches alive in 4 of 5 seeds;
  - no one set of Niches ends more than 3 of the 5 seeds.
- **This changes the sprint design**, which said "stage 4 makes the full success criteria the gate". Power within 90–110 and no Runaway size or sprint speed Trait are **reported, not gated** (user). Each gets its own follow-up if it still fails.
- **Rates (Claude's call):** collapse, carnivores, Niches and endings are judged at 1×, as the Balance Bar and the success criteria judge them today; the dial and crowding across the rates. Carnivores and Niches at 0.5× and 2× are reported. The gate's "2 Species alive" condition goes, since 3 Species in different Niches implies it.
- **Where stage 3 stands against it:** this gate would fail today on Archipelago and Canyons, with 3 Niches in only 3 of 5 seeds each. Every other condition passes on all five.
- **Reported, the point of the stage** (aimed at in the retune, reported plainly if missed; Claude's call):
  - **Crashes get shallower than stage 3.** The measure is the **deepest fall**: per seed, the largest fall in the World's Boid count from a checkpoint to any later one, as a share of the earlier count. It is reported as the median and the worst over the 25 seeds at each rate. Stage 3's build is measured the same way, on `main` before any change. The aim is a lower median at 1×.
  - **The new ways of feeding appear:** at least one swallower and one drinker (labels below) across the 25 seeds at 1×.
  - **The kill rate** is reported against stage 3. Over Random Seeds 1 to 100, stage 3's lone carnivore Seed gains from a kill within the bounded time in 49 (arm64), against about 60% before stage 3 (the `defaultWorld.test.ts` check, af79625).
  - **Energy Capacity binds:** Digestion paused at capacity is In Play.
  - The rest (Power, Runaway Traits, size endings, foundings, ambushers and endurance hunters) are reported against stage 3.

## Goals, non-goals, anti-goals

- **Goals:** Gestation, Swallowing, Feeding style, small meals on the move and the trim; the success criteria as the gate.
- **Non-goals:** the storytelling UI; fixing Power or Runaway Traits (their own follow-up, user); changing the Niche rules other than adding labels; Feeding style as a Cue (Claude's call: ADR 0001's Cues stay as stage 2 left them); #105.
- **Anti-goals:** drinking as a free lunch, a drinker that kills as well as a killer does; whales that run down agile prey; any Mouthful losing the fixed part of Eating Time, which undoes size balance; roles written into the model (ADR 0001); a feeding model with more special cases at the end of the stage than at its start (Claude's call).

## Constraints

- The sprint's constraints hold: the pure, deterministic core tested through its seam (ADR 0002); the hot path allocates nothing per tick, at about 2,000 Boids; every number is a design ratio in `tunables.ts`; laws through Mass; Glossary terms first.
- **Size balance (ADR 0011):** every Mouthful of Food or of a Carcass keeps the whole fixed part of Eating Time. Only swallowed Boids and drinks are eaten on the move.
- **A plain Seed behaves as close to today as the new rules allow** (Claude's call, as in stage 3). Both Plain Seeds start near the kill end of Feeding style. A plain Mass-1 Boid's Upkeep, Digestion, Reproduction Energy, Mouthful and Eating Time are unchanged.
- One retune, last, after every rule change.

## Approaches

**The gate.** The user picked C:

- **A.** The full success criteria, as the sprint design said.
- **B.** Stages 1–3's gate, with the criteria reported.
- **C.** The criteria, but Power and Runaway Traits reported, not gated. **Picked.** Both have failed since stage 2, and neither is about feeding: Power fails on 3 Landscapes after stage 3, and there are 28 Runaway Traits.

**Pricing Feeding style** (Claude's call: free):

- **Through Power.** It fails ADR 0010's Rating test: neither end is better if free, so pricing it would charge for a direction, not a strength. A Bite's strength is already the Bite Rating, priced through Power.
- **Free, a behavioural Trait like Diet,** priced by its own curve, so a mixed style is weak at both jobs. **Picked.**

**Eating a kill** (Claude's call):

- **Today:** the killers eat on the killing Tick, sharing by their Bites.
- **A kill leaves a whole Carcass,** which its killers, touching it, eat from the next Tick by the Carcass rule. **Picked:** with three ways to kill, one of them shouldn't keep eating rules of its own (§5).

## The design

### 1. Gestation (Claude's call)

- After it reproduces, a Boid can't reproduce again for its **gestation time**. This grows with Mass as `GESTATION_TICKS × Mass^GESTATION_MASS_EXPONENT`. No new Trait: Mass sets it.
- **The exponent starts at 0.25**, about the gestation law of real animals, so a Mass-0.33 Boid waits about 0.76 as long as a plain one, and a Mass-2.25 Boid about 1.22 times as long.
- **`GESTATION_TICKS` is a design ratio:** the ticks a Mass-1 Boid digesting flat out at cruise takes to go from the Energy a parent keeps to its Energy Capacity. It starts at that, so a well-fed Boid reaches its capacity about as gestation ends, while one feeding at under half that rate never waits on it.
- **The parent and the Child both start a gestation time** (Claude's call). Reproduction splits one Boid into two, and a Child of a parent that banked Energy is born near the threshold: if the Child didn't wait too, it would reproduce at once and undo the brake.
- **Reproduction still shares Energy evenly** (Claude's call), so banked Energy goes half to the Child, and a Species enters lean times with better-fed Boids, not more of them.
- **Meanwhile the Boid goes on digesting up to its Energy Capacity, so it banks Energy.** Hunger is 0 once Energy plus Gut reaches Reproduction Energy, so a waiting Boid stops looking for Food but eats what it touches (Hunger changes steering only). Energy Capacity binds at last, and Digestion pauses at it, with the Gut waiting full.
- **Size:** the Energy to reproduce and the Digestion that earns it both grow as Mass^0.75, so a Boid's time to earn Reproduction Energy is flat in Mass. Gestation adds a mild edge to small Boids only where Food is plentiful enough for it to bind. Size endings are watched in the retune.
- **Delays in Reproduction can deepen cycles in theory, so the harness must show that crashes get shallower; this is not assumed.** **Mechanism check first** (Claude's call, as stage 2b did): the plan's first task builds Gestation alone and measures the deepest fall on Classic and Archipelago against stage 3. If crashes get deeper, the builder reports what was tried before the other tasks go ahead.

### 2. Swallowing (Claude's call)

- **Who swallows:** a Boid that eats meat (`CARCASS_EATING.mayChase`, the same check that decides whether a killer eats its kill: a chasing Attitude towards Carcasses, whatever its Diet).
- **What it swallows:** a Boid of another Species that it touches, whose Mass is at most `SWALLOW_MASS_RATIO` of its own. The ratio is a design ratio and starts at 0.2. It goes by Mass (Claude's call), so Toughness, which adds Mass, guards against Swallowing too.
- **There is no fight, no Bite back and no chase needed.** No Attitude towards the smaller Boid is read, so a middling-Diet whale drawn to Food, the route the old whales took, can evolve.
- **What goes into the Gut:** the swallowed Boid's whole worth (`worthAtDeathOf`: its meat, its Energy and its Gut), scaled by the carnivore end of the swallower's Diet. There is no Diet cut-off.
- **Only if the Gut has room** for all of the swallowed Boid's worth, as taken (§5's one rule). With no room, nothing is swallowed (Claude's call): the two Boids meet as today, fighting if either's Attitude is to chase. So nothing is wasted, and the Gut stays the limit on Swallowing.
- **The swallowed Boid dies, a third way to die** (Death cause `swallowed`). It leaves no Carcass.
- **Alarm** (Claude's call): a swallowed Boid counts as Bitten to Death (`recordBittenToDeath`), so flockmates that saw it are alarmed and scatter. That presses flies not to pack tightly while whales are about.
- **Limits** (Claude's call): a Boid in Eating Time doesn't swallow, since it eats one thing at a time, and a Boid swallows at most one Boid a Tick. Swallowing is settled before Bites, from the same contact search, so a swallowed Boid never Bites back. It is tallied in the Food Web as Energy kept from Swallowing, and as a lone kill, by the Species swallowed.
- **Nothing else limits whales.** The Turning Circle keeps them in check: a whale can't run down one agile fly, so it thrives only where small Boids pack together.

### 3. Feeding style, drink to kill (reopens ADR 0006; Claude's call)

- **Feeding style** is a behavioural Trait from 0 (drink) to 1 (kill), on which a Bite's effect is split. It is free, outside Power (Approaches).
- **Toughness cuts a Bite first,** as today (`woundOf`). What gets through is then split:
  - its **kill part** takes Health, as today;
  - its **drink part** takes Energy from the victim's Energy, never its Health, into the biter's Gut, scaled by the carnivore end of its Diet.
- **Each end is weak at the other's job.** The two parts follow a curve, as Diet's do, so a mixed style is weaker at each job than a specialist, and its two parts add up to less than one whole Bite. At the drink end a Bite barely wounds; at the kill end it drinks almost nothing.
- **The curve's shape is left to the builder,** within three limits:
  - the Plain Seeds' starting style (0.95) keeps nearly all of today's wound;
  - a mixed style is weak at both jobs;
  - no stretch of the scale is useless at both, so selection has a slope to climb from kill towards drink.
- **A drink is small** (§4): at the drink end, a Bite of Bite Rating 10 into a Boid of no Toughness drinks `DRINK_PER_DIGESTION` times a Mass-1 Boid's Digestion per tick. This starts at 1 (Claude's call) and is capped by the victim's Energy. It is taken only when the biter's Gut has room for all of it (§5).
- **A Boid drunk dry dies of starvation,** as any Boid whose Energy runs out, and leaves its Carcass, which remembers the drinker's Species as its killer. So drinking is the third way to kill.
- **Every other Biting rule is unchanged:**
  - fights stay mutual, so a drinker pays in the victim's Bite back;
  - a Boid never Bites its own Species;
  - Bites from several Boids add up.
- **A drinking Bite is a Bite** (Claude's call): it flags its victim Bitten, so it alarms flockmates that see it, and it ends the victim's Eating Time. One rule for every Bite; a stinger that takes little Energy still breaks up a grazing herd.
- **Why this keeps Biting without killing in check (for ADR 0013):** ADR 0006 made Bites move no Energy because carnivores lived by Biting without killing, and one pool served as food store, what Bites wore down and reward. Here:
  - Health and Energy stay separate pools, so being well fed is never Toughness again;
  - drinking is one end of a Trait that evolution must reach, and a drinker pays for it at the other end: it can't take a kill's big meal, and its victims live, flee, heal and Bite back;
  - what it drinks comes a trickle at a time, capped by its Bite and its Gut room.

### 4. Small meals on the move (amends ADR 0005)

- Only swallowed Boids and drinks are eaten on the move (Claude's call): they go into the Gut without Eating Time, so a whale keeps moving through a swarm and a stinger keeps moving among its victims.
- **Every Mouthful of Food or of a Carcass keeps its Eating Time, with the whole fixed part,** so crumbs still favour small Boids and bushes big ones (ADR 0011). A kill is now a Carcass (§5), so it keeps Eating Time too.

### 5. The trim (amends ADR 0005 and ADR 0006; Claude's call)

Each rule in `eating.ts`, `bites.ts` and `death.ts` today, and what becomes of it:

- **The whole-Mouthful check** (`hasRoomForMouthful`: room for a whole Mouthful's share by Diet): **stays, as one rule for every meal.**
  - Without it, a near-full Boid would take a top-up and pay the whole fixed part of Eating Time for it: #33's failure, made worse.
  - It becomes: **anything a Boid takes into its Gut at once (a Mouthful, a swallowed Boid, a drink), it takes only when its Gut has room for all of it, as taken, before Diet scales it.**
- **A Boid that keeps none of a Mouthful needs only some room:** **dropped**, folded into the one rule.
- **Sated** (`isSated`, per kind of target, by Diet share): **stays as a reading, simpler.**
  - It becomes: no room for a whole Mouthful. That is one test, with no sources or shares, and the same test as the one rule, so a Boid either takes Mouthfuls or is Sated.
  - It costs a generalist a little: it stops with about a fifth of its Gut unused (a Mouthful is a fifth of a Gut at any Mass). Specialists are unchanged.
- **Sharing a target in proportion to the Mouthfuls asked** (`settleMouthfuls`): **stays.** It keeps eating independent of the order Boids are visited in.
- **Killers eat on the killing Tick** (`eatKill`), **sharing by their Bites** (`settleKill`): **dropped.**
  - A kill leaves its whole worth as a Carcass. Its killers, touching it, eat from the next Tick by the Carcass rule, and it counts as their kill as today, since the Carcass remembers its killers.
  - That is one rule for every dead Boid, and the Mouthful ledger loses its `bite` column.
  - To watch: the kill rate and kill Energy kept, given a one-Tick gap in which scavengers share the first Mouthfuls.
- **A Mouthful cut short pays the whole fixed part; one thing at a time; a Bite ends Eating Time:** **stay**, for size balance and catchable grazers.
- **Digestion pauses at Energy Capacity:** **stays.** Gestation makes it bind; it is what banking means.

- The private `swallow` in `eating.ts` (taking a Mouthful) is renamed, so that the word means only Swallowing.
- **If the harness shows the Gut itself is the problem, the retune may strip further** (user-approved): for instance drop Sated's reading, or the whole-Mouthful check for Carcasses. The builder says what was stripped and why.

## The harness

- **Food Web and Tallies:** per Species, Energy kept from Swallowing and from drinking, by the Species eaten, with each Swallow counted as a lone kill; Deaths by `swallowed`; drinks and the Energy they move; Boids waiting on Gestation with enough Energy to reproduce. New In Play measures follow from these.
- **Niche rules:** swallowed and drunk Energy count as meat from live Boids, beside kills, so a Species that does neither reads exactly as before. **New labels** (the stage-1 rules allow labels for what didn't exist): a **swallower** or a **drinker** is a Species for which swallowed or drunk Energy is at least a share of all it kept. The word joins its label as the movement words do ("large swallower omnivore"). The shares are fixed against the stage's first baseline run, before the retune, as stage 3 fixed its cut-offs.
- **The Balance Bar** judges the gate above; Power and Runaway Traits stay reported.
- **Reports:** the deepest fall per seed (median and worst); Swallows, drinks and Deaths by cause a run; the kill rate over Random Seeds 1 to 100, against stage 3's 49.

## The app

- The Species Card shows Feeding style (drink to kill) with a tooltip.
- Deaths by Swallowing show wherever Deaths by cause do.
- Species Codes from before this stage stop parsing (the Genome changes shape), as in every stage of the sprint.

## The retune

One retune, last, aimed at the gate, then at the reported criteria. It may move Gestation's ratio and exponent, Energy Capacity's multiple (so that banking has room), the Swallowing ratio, the drink rate, Feeding style's curve and the Plain Seeds' starting style, the Speciation threshold and anything else needed, and may strip the Gut's rules further if the harness shows the Gut is the problem (§5). It may not move the Niche rules (beyond fixing the new labels' shares before it) or the Mass-1 anchors. If the gate can't be reached, the builder reports back to the user rather than easing it (Claude's call). It records `docs/superpowers/baselines/<date>-feeding-and-breeding.md` against stage 3's.

## ADRs touched

| ADR                                | Effect                                                                                                                                                                                                                                                          |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0003 Traits trade off through Mass | Amended: Gestation, a new law through Mass. No ADR of its own (Claude's call): it is one law of the kind 0003 covers, undone by one tunable, and its effect on crashes is measured, not decided.                                                                |
| 0005 Gut and Eating Time           | Amended: one rule for what fits in the Gut; Sated simplified; small meals on the move (swallowed Boids, drinks); Swallowing; Digestion pausing at capacity now binds.                                                                                           |
| 0006 Bites take Health             | Reopened by 0013 (Feeding style). Amended by the trim: a kill leaves a whole Carcass, and no sharing by Bites.                                                                                                                                                  |
| 0010 Ratings and Power             | Amended: Feeding style is a free Trait by the Rating test.                                                                                                                                                                                                      |
| 0011 Size balance                  | Unchanged: every Mouthful keeps the fixed part; swallowed Boids and drinks are not Mouthfuls.                                                                                                                                                                   |
| **0013 (new)**                     | Bites split between drinking and killing by Feeding style. Why a free Trait with a curve keeps Biting without killing in check (§3). Considered options: Bites moving no Energy (0006), Feeding style priced through Power, a drink end that can't kill at all. |

## Glossary changes

- **New:** **Gestation** (Avoid: cooldown, pregnancy); **Swallowing** (Avoid: engulfing, gulping); **Drinking**, which also defines a drink (Avoid: draining, leeching, parasitism); **Feeding style** (Avoid: attack type).
- **Rewritten:** **Bite** (split by Feeding style; may take Energy); **Death** (a third way, swallowed; drunk dry is starvation); **Eating Time** (not for swallowed Boids or drinks); **Mouthful** (one rule for what fits); **Sated** (no room for a whole Mouthful); **Energy Capacity** (binds under Gestation); **Reproduction** (Gestation, for parent and Child); **Balance Bar** (the gate). Also **Energy** (drinking Bites take it), **Gut**, **Carcass** (a kill leaves it whole), **Diet**, **Food Web**, **Tallies**, **Niche** (swallower, drinker) and **Trait** (Feeding style among the free Traits).

## Settled after the builder check (Claude's call)

- **The mechanism check's stop rule.**
  - **What is measured:** Gestation alone is run on Classic and Archipelago, at 1×, over 5 seeds.
  - **When it trips:** only if the median deepest fall is deeper than stage 3's by more than 10 percentage points on both Landscapes.
  - **What the builder may try first:** `GESTATION_TICKS` at half and at double, and the Mass exponent at 0, 0.25 and 0.5.
  - **If it still trips:** the builder reports what was tried, and the other tasks go ahead (this is a recorded finding, not a halt). Crashes getting shallower stays a reported aim.
  - **The retune's "can't reach the gate":** this means after the retune has moved the stage's own tunables, the plain Seeds' new Traits and the swallower and drinker label rules. Only then does the builder report back.
- **Floors for the swallower and drinker labels.**
  - **Swallower:** a Species is a swallower only if at least a quarter of the Energy it kept over the Niche window came from Swallowing.
  - **Drinker:** the same rule, a quarter of its kept Energy, from Drinking.
  - **Raised against the first baseline:** each floor is raised, if needed, to just above the highest share any baseline Species reached. So no baseline Species carries the word, as stage 3 did with its movement words.
  - **Why a floor:** the new words make new Niches. A real swallower or drinker is a different Niche, and the floor keeps trivial Swallowing or Drinking from counting as one.
- **Drunk dry.**
  - **Which death counts:** a Boid that starves on a Tick in which it was drunk from counts as killed by the Boids that drank from it that Tick. Its Carcass's killer is the Species of the drinker that took the most.
  - **Where it is settled:** starvation is settled where it is today. The drinks of the Tick are recorded so the death can name its killer.
  - **Wounds come first:** a Boid whose Health reaches 0 on the same Tick dies of wounds, as today.
  - **What it feeds:** drunk-dry deaths count in the kill tallies, the pack reading and the drinker label.
- **The kill test keeps its meaning.** A lone carnivore "gains from a kill" when its Energy rises from Energy it took from Boids it Bit, drank from or swallowed. With a kill now eaten as a Carcass from the next Tick, that includes meat it keeps from a Carcass of a Boid it Bit. The stage-3 figure (49 of 100) used the old eating rule, so the stage-4 figure is reported beside it with a note that the two aren't like for like.

## Left to the builder

- Feeding style's curve, within §3's limits.
- Who gets a Boid two swallowers touch in one Tick: deterministic, never by visit order. A Boid swallowed this Tick swallows nothing.
- How Swallowing shares `biteBoids`' contact search within the hot-path rules.
- Whether Boids placed at World creation or by Spawn start with any gestation left.
- Whether Feeding style counts more in Divergence, with the Traits that set a way of life. It starts counting as any other Trait does; counting it more would amend ADR 0012.
- The new labels' shares, fixed against the first baseline run.
- How the deepest fall handles a World's opening minutes, kept the same for stage 3's measure.
- Which tests survive the Genome's reshaping; scenario tests stay coarse.
