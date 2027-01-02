# Bites split between drinking and killing by Feeding style

_Reopens ADR 0006._

_Superseded by ADR 0015._

After stage 3, two ways of living the model's Boids should be able to evolve still can't ([the Feeding and breeding spec](../superpowers/specs/2026-12-29-feeding-and-breeding-design.md)): whales and mosquitoes.

- **A whale can't live.** Every meal of meat needs a kill, and every kill a Mouthful that holds the killer still. A big Boid that would eat the flies it touches, with no chase and no fight, has no way to.
- **A mosquito can't live.** A Boid that feeds by touch without killing, a stinger drifting among its victims, has no way to either: ADR 0006 made Bites move no Energy.

ADR 0006 had a reason. A Bite used to move Energy straight from its victim, so one pool did three jobs: a Boid's food store, what Bites wore down, and the carnivore's reward. A well-fed Boid was hard to kill, a starving one died to one weak Bite, a carnivore fed by Biting without ever needing to kill, and Toughness never evolved. Reopening ADR 0006 must not bring that back.

## Decision

- **Feeding style is a free behavioural Trait,** from 0 (drink) to 1 (kill), outside Power. A Bite's effect is split on it.
- **Toughness cuts a Bite first,** as before. What gets through is split into a kill part, which takes Health as before, and a drink part, which takes Energy from the victim's Energy, never its Health, into the biter's Gut, scaled by the carnivore end of its Diet.
- **Each end is weak at the other's job.** The two parts follow a curve, as Diet's do, so a mixed style is weaker at each job than a specialist, and its two parts add up to less than one whole Bite. At the drink end a Bite barely wounds, and at the kill end it drinks almost nothing. The curve keeps nearly all of today's wound at the Plain Seeds' starting style (0.95), is weak at both jobs in the middle, and leaves no stretch of the scale useless at both, so selection has a slope to climb from kill towards drink.
- **A drink is sized by Digestion.** At the drink end, a Bite of Bite Rating 10 into a Boid of no Toughness drinks `DRINK_PER_DIGESTION` times a Mass-1 Boid's Digestion per Tick (starting at 1; the retune raised it to 8, see Consequences), capped by the victim's Energy. It is taken only when the biter's Gut has room for all of it, by the one rule for what fits (ADR 0005, amended).
- **A Boid drunk dry starves,** like any Boid whose Energy runs out, and leaves its Carcass, which remembers the Species of the drinker that took the most from it that Tick. A Boid whose Health reaches 0 on the same Tick dies of its wounds. So drinking is a third way to kill, beside Bites and Swallowing.
- **A drinking Bite is a Bite.** It flags its victim Bitten, alarms flockmates that see it, and ends the victim's Eating Time. Fights stay mutual, a Boid never Bites its own Species, and Bites from several Boids add up.
- **Drinks are eaten on the move.** They set no Eating Time (ADR 0005, amended), so a stinger keeps moving among its victims. Every Mouthful of Food or of a Carcass keeps the whole fixed part of Eating Time, so size balance (ADR 0011) is untouched.
- **Feeding style is priced by its own curve, not through Power.** See Considered Options.

**Why this keeps Biting without killing in check.** ADR 0006 made Bites move no Energy because carnivores lived by Biting without ever needing to kill, and one pool served as food store, what Bites wore down and reward. Here:

- **Health and Energy stay separate pools,** so being well fed is never Toughness again. A drink takes Energy and never Health, and a wound takes Health and never Energy.
- **Drinking is one end of a Trait that evolution must reach,** and a drinker pays for it at the other end: it can't take a kill's big meal, and its victims live, flee, heal and Bite back.
- **What limits a drinker is contact, not a slow drink.** Since the retune (Consequences), a drink-end Bite takes in per Tick as fast as a Mass-1 Boid eating, and on the move, with no Eating Time. What limits it is that it must stay touching a victim that flees, heals and Bites back; that its Bite wounds less the nearer it is to the drink end; and that each drink is capped by the victim's Energy and by the drinker's Gut room. Whether that keeps a drinker short of one that kills as well as a killer does is for the user to judge (Consequences).

## Considered Options

- **Bites that move no Energy** (ADR 0006, what we had). Kept for a stage, and it works for killers, but it leaves the mosquito and the stinger with no way to live, which the user wants back. Rejected: Feeding style puts the drink at one end of a Trait, instead of on every Bite.
- **Feeding style priced through Power.** Rejected: it fails ADR 0010's Rating test. Neither end is better if free, so pricing it would charge for a direction, not a strength. A Bite's strength is already the Bite Rating, priced through Power.
- **A drink end that can't kill at all.** Rejected: a drinker could then never take a victim's life, however dry it drank it, so the third way to kill (and the mosquito's place in the Food Web) would be missing. As it stands, a Boid drunk dry starves and the drinker is named its killer, with wounds still first.

## Consequences

From the stage 4 retune, measured on all five Landscapes, 5 Random Seeds at 0.5×, 1× and 2× Food regrowth ([the stage 4 baseline](../superpowers/baselines/2026-12-29-feeding-and-breeding.md), section "After the retune").

- **Drinking needed a bigger drink and a gentler curve to pay.** At the starting values, a drink of 1 × Digestion and a curve exponent of 1.5, Drinking was under 1% of the meat Boids kept and no Species drank a quarter of what it kept. The retune set `DRINK_PER_DIGESTION` to 8, the same as a Mass-1 Boid's intake while eating, and `FEEDING_STYLE_CURVE_EXPONENT` to 1.2, which keeps 94% of the wound at the herbivore Seed's 0.95 and makes a mixed style's two parts add to 0.87 at the middle. So a drink is no longer small: per Tick, a drink-end Bite takes in as fast as eating, on the move, and only the victim's Energy and the drinker's Gut room cap it.
- **The Plain carnivore Seed starts between the ends, at Feeding style 0.6,** not near the kill end with the herbivore. Started at 0.95, carnivores stayed near killing even with the bigger drink. At 0.6 a Bite keeps 54% of its wound and drinks a third of a drink-end Bite, and evolution takes carnivore Species either way. This bends the spec's call that the Plain Seeds start near the kill end, as stage 3's carnivore Cruise speed bent its own.
- **Drinking is in play, and drinkers are a Niche.** At 1× Drinking is 23% to 27% of the meat kept on every Landscape, and 38 drinker Species end across 18 of the 25 seeds, on every Landscape. Their drunk shares reach 40% to 62%. The drinker word makes many of the Niches the Balance Bar counts: "drinker hunter" and "drinker scavenger" beside plain hunters and scavengers.
- **Drinking kills about as often as wounds do, a watch point against the anti-goal.** At 1× a run has 563 to 713 Deaths by wounds and 403 to 493 Boids drunk dry, 8% to 11% of Deaths. A probe in the final branch review (Classic and Archipelago, seeds 1 to 3 at 1×) found drinks kept at 0.86 to 0.92 of the Energy they take, so the drinking is done by Boids that eat meat, not by herbivores Biting back. No drinker lives by drinking alone: the highest drunk share is 62% at 1× (66% at 2×), and every drinker Species also kills or scavenges. Whether this is "a drinker that kills as well as a killer does" is for the user to judge in the app.
- **No swallower.** Swallowing is large on Archipelago (40% of meat kept at 1×), but no Species reached the swallower share of 95%; the highest was 85%. A Swallowing ratio of 0.25 made no swallower either and deepened the falls, so the ratio stays at 0.2. The label shares did not move: the gate passed without them.
- **The deepest fall is deeper than stage 3's.** The median over the 25 seeds at 1× is 35%, against stage 3's 29% and 36% before the retune. Its worst is 54%, against 65% and 75%. Longer Gestation lowered the falls when Drinking was out of play (a median of 23% in one probe) but cost Niches, and with Drinking at a quarter of meat the falls stayed near 35% however long Gestation was: drinkers keep more carnivores alive through a lean spell.
- **Energy Capacity binds.** With Gestation 1.75 times the fill time and the capacity at 1.3 times the Reproduction Energy, the capacity holds Digestion back in 1.3% to 5.6% of Boid-ticks at 1×. The retune also found that the tally of Digestion paused at capacity could not count in play, since Upkeep is spent after Digestion and a banked Boid starts each Tick just under its capacity. It now counts the Ticks the capacity cuts Digestion back; read that way, the build before the retune reads 0.1% to 1.1%.
- **The Speciation threshold fell from 0.08 to 0.06** (ADRs 0010 and 0012, amended), so more Species end in different Niches. The gate now passes on all five Landscapes, with 3 Niches in 4 or 5 of 5 seeds on each.
- **The kill test counts only kills.** A carnivore Seed that drinks gains from its first drink, so the test's helper no longer counts Energy drunk from Boids left alive: only from its kills' Carcasses (Bitten to Death or drunk dry) and its Swallows. The Seed gains from a kill in 50 of Random Seeds 1 to 100 (47 on x64), and in 20 of seeds 1 to 40 (18 on x64) against the test's bar of 14. Stage 3's 49 isn't like for like: its kills were eaten on the killing Tick.
