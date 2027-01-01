# Physical Traits trade off through Mass

_Amended in stage 3 ([the Movement and Drives spec](../superpowers/specs/2026-12-29-movement-and-drives-design.md)): the cruise and sprint speeds this ADR deferred are taken up. Cruise is a free behavioural share of sprint speed, and sprint is the speed Rating. Moving costs Mass × speed² at the speed actually moved, and the Turning Circle follows that speed too._

_Note: ADR 0010 reopens this ADR's pricing: physical Traits that are strictly better when free become Ratings priced by a soft Power budget, and the flat Sight and Bite costs below go, absorbed into Power's share of living cost. The laws through Mass stand._

In the first playable each physical Trait had its own flat Energy cost, priced on its own. Whatever was worth its price anywhere was worth maximising everywhere, so speed and size climbed in a runaway arms race, a slower Boid could never escape a faster one, and keeping herbivores and carnivores both alive needed a Mutation rate too low to watch evolution happen. So we replaced the flat costs with a few general, physics-like laws that make physical Traits trade off against each other, so that no Trait is good in every niche.

Every Boid has a **Mass**, derived from its size and increased by its Toughness. Mass is never stored in the Genome: it is worked out from Traits whenever it is needed. From it:

- **Turning Circle**: the most a Boid can turn in a tick shrinks as speed × Mass grows, so heavier and faster Boids turn wider. It replaces the single World-wide turn limit, and applies to avoiding Walls and Obstacles too. A slow, light Boid can escape a fast, heavy hunter by turning away, and a hunter agile enough can still catch it.
- **Moving** costs Energy in proportion to Mass × speed², scaled by the Environment's movement cost. Speed has no other Energy cost, so top speed is expensive and big _and_ fast is very expensive. A movement cost of 0 still makes moving free.
- **Living** costs a term in proportion to Mass raised to a power below 1 (about 0.75), plus the existing Sight and Bite costs. Size and Toughness lose their flat costs and are paid for through Mass instead. (Amended in #33: living first had a flat base cost as well. With Digestion also growing as Mass^0.75 (ADR 0005), the base made a small Boid digest barely more than its Upkeep, so small Boids starved while fed. The trade-off for being small is meant to be being eaten, not starving, so the base was cut: a size-2 Boid with modest Sight and Bite now digests over twice its Upkeep.)
- **Reproduction** needs Energy in proportion to the parent's Mass, still shared between parent and Child. Small Boids breed quickly on little Energy, and a big Boid's Child starts out sturdier.
- **Energy Capacity** is in proportion to Mass, set above the Reproduction threshold, and a Boid never holds more: Digestion pauses at it, and what the Boid has eaten waits in its Gut (ADR 0005). Since the Energy a Boid holds grows with Mass but living costs grow more slowly, a big Boid rides out a famine that kills a small one. (Amended after spec #24: in play the capacity rarely or never binds, because a Boid reproduces, halving its Energy, the tick it reaches the threshold, below its capacity. The famine buffer comes from the Mass-scaled Reproduction threshold, not the capacity. Making the capacity matter, for instance by letting a Boid carry its Energy past the threshold before it reproduces, is left to a later spec. Stage 4's Gestation did that: see its amendment below.)

ADR 0005 adds two more laws through Mass for eating: a **Gut** that everything eaten passes through before **Digestion** turns it into Energy, and **Mouthfuls** that hold a Boid still for an **Eating Time**. ADR 0006 adds **Health**, whose maximum and healing rate both grow with Mass, and makes the Energy a Boid is worth at its Death grow with its Mass too.

Diet becomes curved as well: Food Energy is scaled by (1 − diet)^p and Energy from eating other Boids by diet^p, with p > 1, so a generalist earns less from Food than a herbivore and less from meat than a carnivore. Bite and the Toughness rule were left unchanged here; ADR 0006 later made Bites take Health instead of Energy and changed how Toughness reduces them.

This refines ADR 0001 and does not replace it. The laws apply to every Boid alike, and nothing about roles is configured: the best body depends on the niche, so different lineages are free to settle on different bodies (big, tough, slow-breeding grazers; small "rubbish" Boids that out-breed being eaten; agile Prey; ambush or pursuit hunters).

## Considered Options

- **Flat per-Trait costs** (what the first playable did). Dropped: each Trait was priced on its own, so a Trait worth its price was worth maximising, and nothing tied speed to size or to turning. Retuning the prices only moves the arms race; it does not create trade-offs.
- **A low Mutation rate** to slow the arms race down. Dropped: at 0.01 the World survived, but evolution was barely visible, which defeats the point of the Sandbox.
- **Mass or agility as Traits of their own.** Rejected: more numbers to evolve, each needing its own flat cost, which is the problem we started with. Deriving them from size, Toughness and speed makes the trade-offs come from one law.
- **Living cost in proportion to Mass.** Rejected: with Energy Capacity also in proportion to Mass, a big Boid would starve exactly as fast as a small one, and size would buy no famine buffer. A power below 1 follows real metabolic scaling and gives size a real benefit to set against its costs.
- **A linear Diet.** Dropped: a generalist earned as much from Food as a herbivore did and as much from Bites as a carnivore did, so carnivores evolved into omnivores and won outright.
- **Cruise and sprint** (Boids moving below top speed except when chasing or fleeing, and paying more to sprint). Considered and deferred: it would make speed cheaper to carry and add a second trade-off, but it is a bigger change to steering. We will add it only if the Turning Circle turns out not to be enough to stop speed running away.

## Consequences

- Balance is still the main risk: laws that are too strong just pick a different single winner. The balance harness's per-Species Trait trajectories are the check: Traits should settle inside their bounds and differ between niches.
- Mass and the Turning Circle are derived by anyone who needs them (renderer and panels included) through one shared pure function, so they never need storing and can never drift out of step with the Genome. (Amended in #87: every law through Mass, these and the later ones above, is defined once, in the core's Mass laws module, which also decides which of them the hot path caches per Boid and says why.)
- Mass is seen by other Boids only through size, which is already a Cue. No new Cue is needed.

_Amended in ADR 0011: reproduction Energy grows with Mass^0.75, not in proportion to Mass, so small Boids no longer breed proportionally faster._

_Amended in ADR 0011: with Reproduction Energy at Mass^0.75, the Mass^0.75 part of living cost grows as a Boid's store does, so it no longer gives big Boids a famine buffer. Part of the buffer survives through Power's share of living cost, now the same at any Mass: a big Boid's full store still lasts longer against its living cost than a small one's._

_Amended in stage 4 ([the Feeding and breeding spec](../superpowers/specs/2026-12-29-feeding-and-breeding-design.md)): Gestation, a new law through Mass, and no ADR of its own. After it reproduces, a Boid cannot reproduce again for a gestation time that grows with Mass as `GESTATION_TICKS × Mass^GESTATION_MASS_EXPONENT`, the exponent starting at 0.25. It is one law of the kind this ADR covers, undone by one tunable, and its effect on crashes is measured, not decided. Gestation makes the note on Energy Capacity above untrue: a Boid no longer reproduces the tick it reaches its threshold, so a well-fed one waiting on Gestation banks Energy up to its capacity, where the capacity binds. After the stage 4 retune (Gestation 1.75 times the time to fill from half its Reproduction Energy to its capacity, the capacity 1.3 times its Reproduction Energy), the capacity holds Digestion back in about 1 to 6% of Boid-ticks at 1×, and so the famine buffer comes from banked Energy as well as the Mass-scaled threshold. On crashes, measured: with the rest of stage 4, the median deepest fall at 1× is deeper than stage 3's, not shallower (see ADR 0013's Consequences)._

_Amended in ADR 0016: the Diet curve is gone. Diet is one of two fixed kinds, and each keeps all the Energy of what it eats, so there is no generalist to price. The laws through Mass stand._
