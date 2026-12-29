# Bites split between drinking and killing by Feeding style

_Reopens ADR 0006._

After stage 3, two ways of living the model's Boids should be able to evolve still can't ([the Feeding and breeding spec](../superpowers/specs/2026-12-29-feeding-and-breeding-design.md)): whales and mosquitoes.

- **A whale can't live.** Every meal of meat needs a kill, and every kill a Mouthful that holds the killer still. A big Boid that would eat the flies it touches, with no chase and no fight, has no way to.
- **A mosquito can't live.** A Boid that feeds by touch without killing, a stinger drifting among its victims, has no way to either: ADR 0006 made Bites move no Energy.

ADR 0006 had a reason. A Bite used to drain Energy straight from its victim, so one pool did three jobs: a Boid's food store, what Bites wore down, and the carnivore's reward. A well-fed Boid was hard to kill, a starving one died to one weak Bite, a carnivore fed by Biting without ever needing to kill, and Toughness never evolved. Reopening ADR 0006 must not bring that back.

## Decision

- **Feeding style is a free behavioural Trait,** from 0 (drink) to 1 (kill), outside Power. A Bite's effect is split on it.
- **Toughness cuts a Bite first,** as before. What gets through is split into a kill part, which takes Health as before, and a drink part, which takes Energy from the victim's Energy, never its Health, into the biter's Gut, scaled by the carnivore end of its Diet.
- **Each end is weak at the other's job.** The two parts follow a curve, as Diet's do, so a mixed style is weaker at each job than a specialist, and its two parts add up to less than one whole Bite. At the drink end a Bite barely wounds, and at the kill end it drinks almost nothing. The curve keeps nearly all of today's wound at the Plain Seeds' starting style (0.95), is weak at both jobs in the middle, and leaves no stretch of the scale useless at both, so selection has a slope to climb from kill towards drink.
- **A drink is small.** At the drink end, a Bite of Bite Rating 10 into a Boid of no Toughness drinks `DRINK_PER_DIGESTION` times a Mass-1 Boid's Digestion per Tick (starting at 1), capped by the victim's Energy. It is taken only when the biter's Gut has room for all of it, by the one rule for what fits (ADR 0005, amended).
- **A Boid drunk dry starves,** like any Boid whose Energy runs out, and leaves its Carcass, which remembers the Species of the drinker that took the most from it that Tick. A Boid whose Health reaches 0 on the same Tick dies of its wounds. So drinking is a third way to kill, beside Bites and Swallowing.
- **A drinking Bite is a Bite.** It flags its victim Bitten, alarms flockmates that see it, and ends the victim's Eating Time. Fights stay mutual, a Boid never Bites its own Species, and Bites from several Boids add up.
- **Drinks are eaten on the move.** They set no Eating Time (ADR 0005, amended), so a stinger keeps moving among its victims. Every Mouthful of Food or of a Carcass keeps the whole fixed part of Eating Time, so size balance (ADR 0011) is untouched.
- **Feeding style is priced by its own curve, not through Power.** See Considered Options.

**Why this keeps Biting without killing in check.** ADR 0006 made Bites move no Energy because carnivores lived by Biting without ever needing to kill, and one pool served as food store, what Bites wore down and reward. Here:

- **Health and Energy stay separate pools,** so being well fed is never Toughness again. A drink takes Energy and never Health, and a wound takes Health and never Energy.
- **Drinking is one end of a Trait that evolution must reach,** and a drinker pays for it at the other end: it can't take a kill's big meal, and its victims live, flee, heal and Bite back.
- **What it drinks comes a trickle at a time,** capped by its Bite, by the victim's Energy and by its Gut room.

## Considered Options

- **Bites that move no Energy** (ADR 0006, what we had). Kept for a stage, and it works for killers, but it leaves the mosquito and the stinger with no way to live, which the user wants back. Rejected: Feeding style puts the drink at one end of a Trait, instead of on every Bite.
- **Feeding style priced through Power.** Rejected: it fails ADR 0010's Rating test. Neither end is better if free, so pricing it would charge for a direction, not a strength. A Bite's strength is already the Bite Rating, priced through Power.
- **A drink end that can't kill at all.** Rejected: a drinker could then never take a victim's life, however dry it drank it, so the third way to kill (and the mosquito's place in the Food Web) would be missing. As it stands, a Boid drunk dry starves and the drinker is named its killer, with wounds still first.

## Consequences

To be filled in by the retune (Task 10).
