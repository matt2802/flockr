# A Boid's Diet is fixed for life

_Reopens two decisions: ADR 0001's rejection of fixed roles, in part, and ADR 0003's Diet curve. Amends ADR 0005, whose Gut took in what Diet had scaled._

Diet was a Trait from 0, herbivore, to 1, carnivore, that mutated like any other. ADR 0001 made it one so that hunting could evolve from grazing, and ADR 0003 curved it so that a Boid between the two earned less than either.

In play it did not do that job. In the trials for the [seven ways of life](../superpowers/specs/2027-01-01-seven-ways-of-life-design.md), none of 132 Species crossed from one side to the other in 10 minutes. What the spectrum did bring was special cases: a curve and its exponent, a threshold to say which side a Boid was on, and a share to scale every Mouthful and Swallow by.

## Decision

- **A Boid is a herbivore or a carnivore, for good.** Its Species' Seed says which. Every Child has its parent's Diet, and so does a Species founded by Speciation. It is part of the Genome but not a Trait: it never mutates, and nothing lies between the two.
- **A herbivore eats Food and never chases a Boid.** It flees or ignores, and Bites back. Its Attitudes towards other Boids add up as before, and a sum above 0 counts as 0, so a pull towards one Cue can weaken its flight from another but never turn it into a chase. It swallows nothing.
- **A carnivore eats Carcasses, Bites and swallows,** and eats no Food.
- **Each keeps all the Energy of what it eats.**
- **Each holds at 0 the Attitudes it can't use:** a herbivore its Carcass Attitude, a carnivore its two Food Attitudes. No Seed, jitter or Mutation moves them, so they never drift unseen or count towards splitting a Species.
- **Diet is still a Cue.** The Diet Attitude stays, as the Attitude towards carnivores.

What ADR 0001 was written to protect stands. Whom a carnivore hunts, and how, still evolves, and is still answered by Cues and never by Species. Predator, Prey, pack hunter and solo hunter are still labels for what we observe.

## Considered Options

- **Keeping Diet as a Trait, with the curve.** Rejected: it cost the curve, the threshold and the shares above, for a crossing that no Species made.
- **A steeper curve,** so that few Boids sit between. Rejected: it makes the spectrum two kinds in all but name, and keeps every special case.
- **A rare Mutation from one Diet to the other.** Rejected: a Species would hold two kinds of Boid, so its averages and its Niche would describe neither, and the Child would be born with Attitudes and Ratings shaped for the other way to live.
- **Letting a herbivore chase Boids, and gain nothing by it.** Rejected: it keeps one of the special cases, a hunter that can't eat its kill, and makes a herbivore's behaviour hard to read.

## Consequences

- **Once every carnivore is Extinct, none can evolve again.** The user can Spawn more, of an Extinct Species or as a Newcomer. Whether carnivores last is for the balance to answer, and the Balance Bar already asks it.
- A placed Boid whose Diet differs from its Species' is an error, since a Species has one Diet.
- The Divergence has one Trait fewer to weigh. Its scale still counts every Trait, the held Attitudes among them, so that one Speciation threshold serves both Diets. A held Attitude adds no gap, so a Species can only split on what its Diet uses.
- A Species' two groups can no longer be told apart by Diet, so a split is always within one Diet.
- Removing a Trait changes what every later draw of the random generator is spent on, so the same Random Seed no longer makes the same World. The balance is judged afresh by the retune that ends the spec.
