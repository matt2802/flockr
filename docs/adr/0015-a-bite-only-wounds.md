# A Bite only wounds

_Supersedes ADR 0013. Restores the rule of ADR 0006 that a Bite moves no Energy._

_ADR 0018 amends it: not every Bite wounds in full, since a Bite back is weaker than a hunting Bite and a Bite fades on a Boid far smaller than the biter._

ADR 0013 split each Bite by a Trait, Feeding style, between taking Health and drinking Energy, so that mosquitoes and whales could evolve. The [seven ways of life](../superpowers/specs/2027-01-01-seven-ways-of-life-design.md) drop the drinker as a way to live: drinkers lasted beside hunters in at most 2 of 25 Worlds, and needed the most special rules of any way of life.

## Decision

- **Drinking and Feeding style are gone.** A Bite takes Health and no Energy, and puts nothing in the biter's Gut. Every Bite wounds in full, once the victim's Toughness has cut it, as a kill-end Bite did.
- **A Boid that starves has no killer.** There is no drinking a Boid dry, so a Death by starvation is no one's kill, its Carcass remembers no Species, and no flockmate is alarmed by it.

## Considered Options

- **Keeping Drinking and retuning it** until drinkers last. Rejected: it cost a Trait, a curve and a drink size to tune, per-Boid records of who drank most, a third way to kill and a role of its own, and the retunes so far had not made drinkers last beside hunters.
- **Keeping the drink as part of every Bite,** with no Trait to choose it. Rejected: it is ADR 0006's old problem again, a carnivore fed by Biting without ever needing to kill.

## Consequences

- A carnivore eats meat only as a Carcass or by Swallowing, and Health and Energy are separate pools that no Bite joins, as in ADR 0006.
- The mosquito has no way to live. The whale's way is left to Swallowing.
- The Food Web, the Tallies and the Niche rules have one food source fewer, and there is no drinker Niche. The amendments to ADRs 0005, 0010 and 0014 that name drinks or Feeding style are history.
- Removing a Trait changes what every later draw of the random generator is spent on, so the same seed no longer makes the same World, and the balance is judged afresh by the retune that ends the spec.
