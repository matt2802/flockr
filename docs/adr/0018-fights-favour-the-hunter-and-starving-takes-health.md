# Fights favour the hunter, and starving takes Health

_Amends ADR 0006, and the Bite in full of ADR 0015. The parts on starving are added as they are built._

ADR 0006 made fights mutual and equal: any Boid that was Bitten Bit back in full. The [seven ways of life](../superpowers/specs/2027-01-01-seven-ways-of-life-design.md) ask for herds that are tough enough for their Bites back to hurt, and for pack and solo hunters that can still live on them. Equal Bites left the hunters too little.

## Decision

### A Bite back is weaker

- A Boid **hunts** the Boid it touches when it is a carnivore, its Attitude towards that Boid is to chase, and it hasn't had enough. A hunting Boid Bites in full.
- One that isn't hunting **Bites back** at three quarters of its strength (`BITE_BACK_SHARE`). Two Boids hunting each other both Bite in full, and two where neither hunts don't fight, as before.

### A carnivore that has had enough stops hunting

- A carnivore has **had enough** when it is Sated or already holds, in Energy and Gut together, what Reproduction needs. It then chases no Boid and no Carcass and its touch starts no fight, but it Bites back, and eats a Carcass or swallows a Boid it touches when its Gut has room.
- It replaces the Hunger threshold, a Trait that faded every chase. A herbivore has no such limit.

### A Boid hardly hits one far smaller than itself

- A Bite, hunting or back, lands in full while the biter's Mass is up to 3 times its target's, fades smoothly from there, and is nothing from 5 times (`BITE_SIZE_FADE`), where Swallowing starts. A far smaller Boid is taken whole or not at all.
- A Bite faded to nothing is not made: its target isn't Bitten, no flockmate is alarmed and no Eating Time ends. The smaller Boid's Bite on the larger still lands in full.

## Considered Options

- **Leaving when to stop to the Hunger threshold.** Replaced by one rule for every carnivore, and one Trait fewer.
- **Stopping only when Sated.** Rejected: it made overhunting worse, so both halves are needed.
- **The same limit on herbivores.** Rejected: in trials it cost darters, which lived in 11 Worlds with it and 17 without.
- **Bites back in full** (ADR 0006). Dropped: neither packs nor lone hunters lived on tough herds.
- **Bites back at half strength.** Rejected: lone hunters lived on tough herds then as well as packs, and prey too tough for one is meant to be what a pack lives on. At three quarters, in trials, packs lived in 14 of 25 Worlds and lone hunters in 4.

## Consequences

- Which Boid is hunting now matters: a herd's Bites back still add up, but each lands for less than a hunter's Bite of the same strength.
- A Bite's strength now depends on both Boids: how the biter regards its target, and how much heavier it is, before Toughness cuts it.
- The share and the fade's two ends are tunables, judged by the retune that ends the spec.
