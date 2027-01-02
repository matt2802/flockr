# Fights favour the hunter, starving takes Health, and size protects

_Amends ADR 0006, its separate pools, its two ways to die and its Health in proportion to Mass among them, and the Bite in full of ADR 0015._

ADR 0006 made fights mutual and equal: any Boid that was Bitten Bit back in full. The [seven ways of life](../superpowers/specs/2027-01-01-seven-ways-of-life-design.md) ask for herds that are tough enough for their Bites back to hurt, and for pack and solo hunters that can still live on them. Equal Bites left the hunters too little.

ADR 0006 also kept Energy and Health apart, so that running out of one never drained the other. One pool had made a well-fed Boid hard to kill and a starving one easy, and it wanted a hungry Boid to be no easier to kill than a fed one. So a Boid died, whole, on the Tick its Energy ran out: a famine gave no sign on the Boids it was killing and nothing to the hunters among them, and the Boid left as much meat as a fed one.

## Decision

### A Bite back is weaker

- A Boid **hunts** the Boid it touches when it is a carnivore, its Attitude towards that Boid is to chase, and it hasn't had enough. A hunting Boid Bites in full.
- One that isn't hunting **Bites back** at nine tenths of its strength (`BITE_BACK_SHARE`). Two Boids hunting each other both Bite in full, and two where neither hunts don't fight, as before.

### A carnivore that has had enough stops hunting

- A carnivore has **had enough** when it is Sated or already holds, in Energy and Gut together, what Reproduction needs. It then chases no Boid and no Carcass and its touch starts no fight, but it Bites back, and eats a Carcass or swallows a Boid it touches when its Gut has room.
- It replaces the Hunger threshold, a Trait that faded every chase. A herbivore has no such limit.

### A Boid hardly hits one far smaller than itself

- A Bite, hunting or back, lands in full while the biter's Mass is up to 2 times its target's, fades smoothly from there, and is nothing from 4 times (`BITE_SIZE_FADE`). Swallowing starts at 5 times, so a far smaller Boid is taken whole or not at all, and one between the two is safe from both.
- A Bite faded to nothing is not made: its target isn't Bitten, no flockmate is alarmed and no Eating Time ends. The smaller Boid's Bite on the larger still lands in full.

### A starving Boid weakens before it dies

- A Boid whose Energy runs out is **Starving**, and no longer dies of it. It pays what its Energy can't of its Upkeep by burning Health, at a set Energy for each Health (`STARVING_ENERGY_PER_HEALTH`), and dies of starvation when its Health reaches 0. So a starving Boid is easier to kill, now on purpose. A hungry Boid that still has Energy is as hard to kill as ever, and a Bite still moves no Energy.
- While it has no Energy it can't sprint and can't heal. Once it eats, it recovers and heals like any other.
- **What it burnt is gone from its Carcass,** or from what it is worth swallowed: exactly the Energy it got. Healing builds that back first, whatever cost it the Health. A Child starts with nothing burnt, and its parent keeps what it has burnt.
- Wounds and starvation stay two causes of Death. Bites are settled before Upkeep, so a Boid they bring to no Health dies of its wounds. One they leave some, and whose Upkeep takes the rest on the same Tick, has starved: it has no killer, as ADR 0015 says.

### Health outgrows Mass

The same spec asks that hunting pays, and that big prey is what a pack is for. ADR 0006 gave a Boid Health in proportion to its Mass, which is also what its meat grows with, so a big kill cost as much Biting for each Energy of meat as a small one.

- A Boid's maximum Health is `HEALTH_PER_MASS` × Mass to a power above 1 (`HEALTH_MASS_EXPONENT`), so **size protects**: a heavier Boid takes more Biting for its size to kill. It is lower at Mass 1 than it was, so small prey dies quickly.
- Meat stays in proportion to Mass, and is richer (`CARCASS_ENERGY_PER_MASS`). Carcasses fade sooner by default.
- Healing's law is unchanged, so a big Boid takes longer still to heal from nothing to whole, and longer to starve.
- Health burnt while Starving grows faster than meat. The meat of a Carcass is floored at nothing, and the tunables keep the heaviest Boid the bounds allow above that floor.

## Considered Options

- **Leaving when to stop to the Hunger threshold.** Replaced by one rule for every carnivore, and one Trait fewer.
- **Stopping only when Sated.** Rejected: it made overhunting worse, so both halves are needed.
- **The same limit on herbivores.** Rejected: in trials it cost darters, which lived in 11 Worlds with it and 17 without.
- **Bites back in full** (ADR 0006). Dropped: in the first trials neither packs nor lone hunters lived on tough herds. With the other numbers as the retune left them, full strength passes the same gates as nine tenths, so this rule now does little, and is the first to take out if the fight is simplified further.
- **Bites back at half strength.** Rejected: lone hunters lived on tough herds then as well as packs, and prey too tough for one is meant to be what a pack lives on. In the retune it also left herds viable in 1 of 25 Worlds.
- **Bites back at three quarters,** the starting number. Moved by the retune: herds were viable in only 8 of 25 Worlds, and carnivores overhunted Archipelago until 3 of 15 Worlds emptied.
- **Dying the Tick its Energy runs out** (ADR 0006). Dropped: ADR 0006 rejected burning Health because it blurs the two ways to die, and a starving Boid would linger. The cause is still told apart, by what took the last of its Health, and the lingering is now the point: it is something to see, and a chance for a hunter or a late meal.
- **A starved Boid leaving a whole Carcass.** Rejected: the Energy it lived on while starving would come from nowhere.
- **Health in proportion to Mass** (ADR 0006). Dropped: size then bought no protection for what it cost.

## Consequences

- Which Boid is hunting now matters: a herd's Bites back still add up, but each lands for less than a hunter's Bite of the same strength.
- A Bite's strength now depends on both Boids: how the biter regards its target, and how much heavier it is, before Toughness cuts it.
- The share and the fade's two ends are tunables, judged by the retune that ended the spec ([its baseline](../superpowers/baselines/2027-01-01-seven-ways-of-life.md)). It raised the share, and ended the fade short of where Swallowing starts, so that prey between the two has a refuge.
- A Boid lives longer without food, by what its whole Health is worth in Upkeep, so a famine kills more slowly and hunters take some of what starvation would have.
- A small Boid dies to fewer Bites than before, and only a big one takes more.
- A Boid's maximum Health is a power of its Mass, so the core keeps it per Boid with the other laws through Mass.
- Each Boid remembers the Energy it has burnt, since its Health alone can't tell Bites from starving.
