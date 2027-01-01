# Species split along their two most distinct groups

_Supersedes ADR 0004._

ADR 0004 founded a Species at birth: a Child, and its parent, past the Speciation threshold against the Species' average. In use it makes "a continual stream of singleton Species that go extinct" (the user), while on screen two kinds of Boid, flies and grazers say, plainly live in one Species. A Species spread across two kinds has an average that sits between them, so measuring each Boid against it finds nobody far enough, until one lineage drifts far on its own. Stage 2b found the same from the other side: Divergence weighs every Trait equally, so size counts for little, and splits along size are rare ([the size-balance baseline](../superpowers/baselines/2026-12-28-size-balance.md)). Stage 3 adds five Traits, which would make size count for even less ([the stage-3 spec](../superpowers/specs/2026-12-29-movement-and-drives-design.md)).

## Decision

- **The check.** Every `SPECIATION_CHECK_TICKS` (300, five seconds at normal speed), each Species with enough Boids is divided into its two most distinct groups by Trait, by a fixed number of passes of two-means grouping. The starting points need no random draws: the Boid furthest from the Species' average, then the Boid furthest from that one. So the check is deterministic and draws nothing from the World's seeded random.
- **Divergence becomes the distance between the two groups' average Traits.** As before, each Trait's difference is measured against its bounds, and a root mean square keeps it from 0 to 1. It weighs the Traits that set a way of life more: size, Diet, sprint speed and cruise speed, with weights that are design ratios, normalised so the scale stays 0 to 1.
- **A real gap, not just a wide spread.** Two-means always finds two groups, and a single-peaked Species spread wide by Mutation has group averages well apart. So a split also needs the groups to be distinct: along the line joining their averages, the gap must be a design-ratio multiple of the spread within the groups, set so that a single-peaked spread of any width never passes.
- **The split.** If the Divergence passes the Environment's Speciation threshold, the groups are distinct, and the smaller group holds at least the founding minimum (10 Boids or 5% of the Species, whichever is more), the smaller group becomes a new Species. Its Boids change Species there and then and take its colour, so the split is a visible event. The larger group stays the Species it was: same name, colour and Seed.
- **The new Species** takes as its Seed the Genome of its Boid nearest its group's average (a real Genome, not an average no Boid has), gets a colour and a name from its parent Species and Family as before, and records its parent Species and the tick it was founded. Lineage Depth carries on.
- **A Speciation pause.** Neither the new Species nor its parent is checked again for `SPECIATION_PAUSE_TICKS` (one minute at normal speed), so one split isn't followed by another while the groups are still moving apart.
- **Unchanged:** Speciation is skipped while the World has its most living Species; the Speciation threshold stays an Environment control, stamped by tick, now meaning how far apart two groups must be. Flocking, Herding, Alarm, Confidence and the rule that a Boid never Bites its own Species follow a Boid's current Species.
- **Removed:** the two-part birth test, and the rule that a divergent parent's later Children join its first founded Species (`foundedSpeciesId`). A Child always belongs to its parent's Species.
- **Food Web and history.** What a Species ate stays with that Species. A new Species' Tallies and population history start at its founding, with its group's size.

**Why ADR 0004's objections no longer hold.** Clustering was "costly on the hot path": it runs every few seconds over at most about 2,000 Boids and allocates nothing between checks. It was "hard to make deterministic": the starting points need no random draws. It "would change Boids' Species mid-life": it does, but only at a split, a visible event. The two groups already move apart, and the colour change shows it. Reassigning Boids to whichever Species they are nearest, at any time, stays rejected: Boids would change Species for no visible reason, and ADR 0001's recognition of own Species would stop being well-defined.

## Considered Options

- **Bring the closer members along at founding.** Keep ADR 0004's birth rule; when a Child founds a Species, every member nearer the founder than its Species' average moves with it. Smallest change, but still waits for one Boid to pass the threshold, and still measures against an average that sits between the two kinds.
- **Split on what you can see.** Chosen: check each Species for two groups every few seconds, and split off the smaller if they are far apart enough. It replaces the birth rule and measures the real gap between the groups.
- **The same, plus merging back** Species of a Family that grow alike. Tidier, but colours and names would vanish without warning. Left out.
- **Reassigning Boids to the nearest Species at any time.** Still rejected, as above.
- **Equal weights in Divergence.** Rejected: stage 2b measured splits along size at about 6% of seeds, and five more Traits would dilute size further. Weighing the Traits that set a way of life keeps what a split means close to what the user can see.

## Consequences

Measured over 5 Landscapes × 5 Random Seeds at 1×, after the stage 3 retune ([the stage 3 baseline](../superpowers/baselines/2026-12-29-movement-and-drives.md)):

- **Species are founded as groups.** The founding groups' median is 23.5 Boids and none is under the founding minimum. 74% of founded Species are alive 2 minutes later, against stage 2b's stream of one- and two-Boid Species that died within seconds. In the balance harness, then, the user's complaint is answered: founded Species survive, and fewer are founded a run (below). Whether it is answered on screen, a split recolouring a group and the Species Cards showing it, is still for the user to check in the running app.
- **Churn fell.** Classic founds 8.6 Species a run at 1×, against stage 2b's 18.8. Across the Landscapes it is 3.2 to 9.6, against 13.4 to 35.0.
- **Splits along size became common.** 12 of 25 seeds end with herbivores split by size, on Classic, Oasis and Riverlands, against stage 2b's 3, all on Riverlands. Weighing size, Diet, sprint speed and cruise speed did what equal weights couldn't. Medium endings fell from stage 2b's 16 to 4. Canyons, which split in 3 seeds before the retune, split in none after it: its herbivores end 1.9× to 2.3× apart in Mass, under the split rule's 2.5×.
- **Archipelago still never splits.** Its herbivores all end small (Mass 0.29 to 0.40), and it founds the fewest Species (3.2 a run). The Species it founds part along other Traits, not size.
- **The Speciation threshold is 0.08**, and the retune left it there. With 22 Traits two-means finds false gaps in small single-peaked Species, so the threshold, not the gap test, protects them: plain Species of 30 Boids split falsely in 2 of 10 seeds at 0.02, and in none of 10 at 0.08, at every size from 20 to 200 Boids. The founding minimum and the gap multiple also stayed at 10 Boids or 5% and 4.
- **The Power criterion still fails** on Archipelago, Canyons and Oasis, now on established Species rather than short-lived ones.
- **Boids change Species mid-life** only at a split, as decided. The visible check (a split recolouring a group in the running app) wasn't made in the retune, as it had no screen to look at.

_Amended in stage 4's retune ([the Feeding and breeding spec](../superpowers/specs/2026-12-29-feeding-and-breeding-design.md), ADR 0013's Consequences): the Speciation threshold is lowered from 0.08 to 0.06, so groups apart in Feeding style or Diet as well as size can split. At 0.08 too few seeds ended with three Species in different Niches for the Balance Bar on every Landscape. Foundings at 1× rose to 8.4 to 10.4 a run, and 65% to 85% of judged foundings are alive two minutes later. That says nothing about the false gaps of small single-peaked Species that the threshold guarded against (above): the guard was measured at 0.08, with 22 Traits, and was not re-measured at 0.06 or with Feeding style as a 23rd Trait._

_Amended in ADR 0016: Diet is no longer a Trait, so it is out of the Divergence and its weights. Size, sprint speed and cruise speed keep theirs._

_Amended in ADR 0017: Cruise speed is no longer a Trait, so it is out of the Divergence and its weights. Size and sprint speed keep theirs._
