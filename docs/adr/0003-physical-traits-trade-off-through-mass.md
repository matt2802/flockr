# Physical Traits trade off through Mass

In the first playable each physical Trait had its own flat Energy cost, priced on its own. Whatever was worth its price anywhere was worth maximising everywhere, so speed and size climbed in a runaway arms race, a slower Boid could never escape a faster one, and keeping herbivores and carnivores both alive needed a Mutation rate too low to watch evolution happen. So we replaced the flat costs with a few general, physics-like laws that make physical Traits trade off against each other, so that no Trait is good in every niche.

Every Boid has a **Mass**, derived from its size and increased by its Toughness. Mass is never stored in the Genome: it is worked out from Traits whenever it is needed. From it:

- **Turning Circle**: the most a Boid can turn in a tick shrinks as speed × Mass grows, so heavier and faster Boids turn wider. It replaces the single World-wide turn limit, and applies to avoiding Walls and Obstacles too. A slow, light Boid can escape a fast, heavy hunter by turning away, and a hunter agile enough can still catch it.
- **Moving** costs Energy in proportion to Mass × speed², scaled by the Environment's movement cost. Speed has no other Energy cost, so top speed is expensive and big _and_ fast is very expensive. A movement cost of 0 still makes moving free.
- **Living** costs a base amount plus a term in proportion to Mass raised to a power below 1 (about 0.75), plus the existing Sight and Bite costs. Size and Toughness lose their flat costs and are paid for through Mass instead.
- **Reproduction** needs Energy in proportion to the parent's Mass, still shared between parent and Child. Small Boids breed quickly on little Energy, and a big Boid's Child starts out sturdier.
- **Energy Capacity** is in proportion to Mass, set above the Reproduction threshold. Energy gained beyond it is lost. Since capacity grows with Mass but living costs grow more slowly, a big Boid rides out a famine that kills a small one.

Diet becomes curved as well: Food Energy is scaled by (1 − diet)^p and Bite Energy by diet^p, with p > 1, so a generalist earns less from Food than a herbivore and less from Bites than a carnivore. Bite and the Toughness rule are unchanged.

This refines ADR 0001 and does not replace it. The laws apply to every Boid alike, and nothing about roles is configured: the best body depends on the niche, so different lineages are free to settle on different bodies (big, tough, slow-breeding grazers; small "rubbish" Boids that out-breed being eaten; agile Prey; ambush or pursuit hunters).

## Considered Options

- **Flat per-Trait costs** (what the first playable did). Dropped: each Trait was priced on its own, so a Trait worth its price was worth maximising, and nothing tied speed to size or to turning. Retuning the prices only moves the arms race; it does not create trade-offs.
- **A low Mutation rate** to slow the arms race down. Dropped: at 0.01 the World survived, but evolution was barely visible, which defeats the point of the Sandbox.
- **Mass or agility as Traits of their own.** Rejected: more numbers to evolve, each needing its own flat cost, which is the problem we started with. Deriving them from size, Toughness and speed makes the trade-offs come from one law.
- **Living cost in proportion to Mass.** Rejected: with Energy Capacity also in proportion to Mass, a big Boid would starve exactly as fast as a small one, and size would buy no famine buffer. A power below 1 follows real metabolic scaling and gives size a real benefit to set against its costs.
- **A linear Diet.** Dropped: a generalist earned as much from Food as a herbivore did and as much from Bites as a carnivore did, so carnivores drifted to omnivore and won outright.
- **Cruise and sprint** (Boids moving below top speed except when chasing or fleeing, and paying more to sprint). Considered and deferred: it would make speed cheaper to carry and add a second trade-off, but it is a bigger change to steering. We will add it only if the Turning Circle turns out not to be enough to stop speed running away.

## Consequences

- Balance is still the main risk: laws that are too strong just pick a different single winner. The balance harness's per-Species Trait trajectories are the check: Traits should settle inside their bounds and differ between niches.
- Size pays its way only when Food comes as feast and famine. Balancing the default World at Mutation 0.05 (#33) showed that while each Food was small beside a Boid's Energy Capacity, the smallest Boids bred most per Food and cost least to keep, so every herbivore line shrank to the smallest size and, now that speed cost almost nothing at that Mass, raced to its top speed. Few, rich Food, each more than a default Boid can hold, and an Energy Capacity only a little above the Reproduction threshold, let a big Boid fill up as well as a small one and outlast it between meals. The default World is tuned that way; a World painted with much richer Food favours smaller Boids again.
- Mass and the Turning Circle are derived by anyone who needs them (renderer and panels included) through one shared pure function, so they never need storing and can never drift out of step with the Genome.
- Mass is seen by other Boids only through size, which is already a Cue. No new Cue is needed.
