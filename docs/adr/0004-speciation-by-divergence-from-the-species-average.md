# Speciation by Divergence from the Species average

_Superseded by ADR 0012: Species split along their two most distinct groups, and Boids change Species at a split._

A lineage that pulls away from the rest of its Species used to stay invisible: it kept the Species' colour, kept flocking with its ancestors, and vanished into the Species' average Traits. So a lineage that has drifted far enough now founds a new Species, which makes divergence visible and lets "red learns to hunt blue" happen inside a single Species that splits.

**Divergence** is a normalised distance between a Boid's Genome and its Species' _current_ average Traits, taken over every Trait. Each Trait's difference is scaled by the width of its bounds, so all Traits count equally whatever their units. The averages are worked out once per tick from the living Boids. Precisely, Divergence is the root mean square of those scaled differences: the square root of their mean square. It runs from 0 (the average itself) to 1, and taking the mean rather than the sum keeps the threshold on that scale if Traits are added. A Species' average is worked out after the tick's Deaths and before its Reproductions, so a Child is measured against the Species it was born into, not one that already includes it.

**Speciation** happens at Reproduction, in two steps: a Child founds a new Species only when both it and its parent exceed the Speciation threshold against the parent Species' current average. The founder alone makes up the new Species at birth, and its parent stays where it was. A parent founds at most one Species: while the Species its earlier Child founded still lives, its later Children that pass the same two-step test join that Species at birth instead of each founding another. The new Species:

- takes the founder's Genome as its Seed, so it can be Spawned again from where it began;
- gets its parent Species' colour with a hue shift drawn from the World's seeded random, kept within a band that stays visibly distinct;
- gets its parent Species' name plus the next unused numeral in that family of Species (for example "Coral II", then "Coral III", whichever Species in the family it splits from);
- records its parent Species and the tick it was founded.

A Boid's Species is fixed at birth and never changes. Flocking and the rule that a Boid never Bites its own Species keep following Species membership, so a new Species neither flocks with its parent Species nor is protected from it. Lineage Depth carries on across the split.

The Speciation threshold is an Environment control, applied from its stamped tick like the others. Speciation is skipped while the World has its maximum number of living Species, a tunable.

## Considered Options

- **Divergence from the Seed.** Rejected despite being simpler and needing no per-tick averages. A Species that evolves as a whole would drift away from its Seed together and then splinter for no visible reason, though nothing inside it had diverged. Measuring against the current average splits off only a lineage that is pulling away from its own Species.
- **A single step** (a Child alone past the threshold founds a Species). Rejected: one large Mutation would found a one-Boid Species that usually dies at once, filling the Species list with noise. Requiring the parent to be past the threshold too means the lineage has been diverging for at least two Reproductions.
- **Clustering the whole Species** and splitting it along the clusters, moving existing Boids into the new Species. Rejected: costly on the hot path, hard to make deterministic and readable, and it would change Boids' Species mid-life.
- **Reassigning Boids to whichever Species they are now closest to.** Rejected: ADR 0001 relies on a Boid recognising its own Species, and that is only well-defined if membership never changes. Boids switching Species would also break up flocks for no visible reason.
- **Only the user splits Species** (a Species Edit or a manual split). Rejected: it would not be emergent (ADR 0001). The user still controls how often Speciation happens through the Environment.
- **A new Species for every divergent Child.** What the rule first said. Dropped during balancing (#33): a divergent parent goes on being divergent, so each of its later Children founded yet another one-Boid Species, most of which died at once, and the Species list filled with noise. Sending them to their sibling's Species keeps one split per diverging lineage and gives the new Species more than one Boid to start from, without changing any Boid's Species after birth.
- **No cap on living Species.** Rejected: an unlucky threshold could splinter the World into dozens of Species, making it unreadable and slow.

## Consequences

- "Own Species" stays the only thing a Boid recognises, so a new Species is treated by everyone else, its parent Species included, purely through its Cues. It slots into the ecosystem straight away, like a Spawned Species.
- The colour shift and the founding decision both draw on the World's seeded random and on tick-stamped Environment changes, so Speciation replays exactly from the same Random Seed and actions.
- Species now come and go during a run, so the Species list, Species Card and Population Graph have to stay readable as Species multiply and go Extinct.
