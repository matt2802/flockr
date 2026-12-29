# Stage 3: Movement and Drives, and Species that split along what you can see

Stage 3 of the behaviour model redesign (`docs/superpowers/specs/2026-12-27-behaviour-model-design.md`), after stage 2b (size balance, PR #115). Branch `feat/movement-and-drives`.

Marked **(user)**: decided by the user. Marked **(Claude's call)**: proposed by Claude, open to correction. Unmarked detail is left to the builder (last section).

## Intent

Every Boid moves at its top speed all the time, and acts on its Attitudes just as hard whether it is starving or full, alone or in a crowd. So a fed hunter runs flies down until it dies, a herd never panics as one, a hunter can't wait for its pack, and nothing can lie in wait. Stage 3 gives Boids two speeds and a Stamina pool, and builds the three Drives the Glossary has always named: **Hunger**, **Alarm** and **Confidence**. The aim, from the sprint design: ambushers, endurance hunters, stampedes and packs, from laws applied to every Boid alike.

The user also wants **Speciation to be more fun**. Today it is "a continual stream of singleton Species that go extinct" (user), while on screen you can see two kinds of Boid, flies and grazers say, that stay one Species. The user asked that when a Species emerges, the rest of its members be put in the right Species. Stage 2b also found that splits are rare because Divergence weighs every Trait equally, and this stage adds five Traits, which would make size count for even less. So stage 3 also changes **how Species split** (user: fold it into this stage).

## Success (this stage)

Measured in the balance harness on all 5 Landscapes × 5 seeds at 1× (numbers are Claude's call):

- **Gate:** the sprint's stage gate (no seed falls to 0 Boids; more Boids the faster Food regrows; at least 2 Species alive in 4 of 5 seeds), plus stage 2b's crowding condition (mean Boids under 2,000 at every rate).
- **Reported, the point of the stage** (aimed at in the retune, reported plainly if missed):
  - **Species are founded as groups:** no Species is founded with fewer Boids than the founding minimum (by construction), and at least half of the Species founded in a run are still alive 2 minutes after founding (stage 2b: most died within seconds).
  - **Splits along size happen on more than one Landscape:** at least 3 of 25 seeds split by size (stage 2b's size-endings rule), on at least 2 Landscapes. This lifts stage 2b's anti-goal miss.
  - **New ways of moving appear:** at least one ambusher or endurance hunter (labels below) in the 25 seeds.
  - **Hunters stop dying of the chase:** carnivores alive in at least as many seeds as stage 2b (24 of 25).
  - The existing success criteria (Niches, distinct endings, Power, Runaway Traits, size endings, crowding) are reported against stage 2b, as every stage does.

## Goals, non-goals, anti-goals

- **Goals:** cruise, sprint and Stamina; Hunger, Alarm and Confidence; Species that split as groups, along the Traits that set a way of life.
- **Non-goals:** gestation, swallowing, drinking and small meals on the move (stage 4); merging Species back together (user picked the split without merging); showing Drives in the app (storytelling, the next project); changing the stage-1 Niche rules other than adding labels for what didn't exist before.
- **Anti-goals:** roles written into the model (ADR 0001); a Drive that only one kind of Boid can use; a Species list that churns faster than stage 2b; Boids changing Species at any moment other than a split you can see.

## Constraints

- The sprint's constraints hold: the pure deterministic core tested through its seam (ADR 0002); the hot path allocates nothing per tick, about 2,000 Boids at 60 ticks a second; every number is a design ratio in `tunables.ts`; laws through Mass; Glossary terms first.
- **A plain Seed behaves as close to today as the new rules allow** (Claude's call), so the retune starts from where stage 2b ended: a cruise speed share of 1 would be today's Boid exactly, a Hunger threshold of 0 never stops a chase, and a response of 0 to Alarm or Confidence ignores that Drive. Plain Seeds start near those values, not on them, so every mechanism is In Play (the user's standing preference) and evolution can move them.
- Drives and Stamina are per-Boid state in the core's buffers. Hunger is read from Energy, so it needs no buffer of its own.
- One retune, last, after every rule change (the user's standing preference).

## Approaches

**Where the Speciation fix goes:** in this stage, with one retune (user), rather than its own stage before or after.

**How Species split** (user picked 2):

1. **Bring the closer members along at founding.** Keep today's birth rule; when a Child founds a Species, every member nearer the founder than its Species' average moves with it, and no Species is founded below a minimum. Smallest change, but still waits for one Boid to pass the threshold, and still measures against an average that sits between flies and grazers.
2. **Split on what you can see.** Every few seconds, check each Species for two groups; if they are far enough apart and the smaller is big enough, it becomes a new Species. Replaces the birth rule; measures the actual gap between the groups. **Picked.**
3. **2, plus merging back** Species of a Family that grow alike. Tidier, but colours and names would vanish without warning. Left out.

**Cruise speed** (user approved Claude's proposal): a free behavioural Trait, a share of sprint speed, rather than a Rating. Cruising slower isn't strictly better when free: it saves Energy (moving costs Mass × speed²) but finds less, so it fails the Rating test (ADR 0010).

## The design

### 1. Two speeds and Stamina (takes up ADR 0003's deferred cruise and sprint)

- **The speed Rating becomes the sprint Rating**: the speed a Boid moves at when it sprints, priced through Power as today.
- **Cruise speed** is a behavioural Trait outside Power, from 0 to 1: the share of its sprint speed a Boid moves at when it isn't sprinting. A cruise speed near 0 lets a Boid stand almost still.
- **Stamina** is a new Rating, priced through Power like the others: the size of a pool that sprinting drains and cruising refills. A Stamina Rating of 10 is a plain Boid's pool. The pool's size and refill rate are design ratios in ticks of sprinting (Claude's call: the refill takes a fixed multiple of the time a full pool lasts, so a deeper pool is slower to fill but never worse).
- With five Ratings, a plain Boid's Power stays 100, each Rating priced at a fifth of it.
- **When a Boid sprints** (Claude's call): while it has Stamina, when a chase or flee Attitude towards another Boid pulls on it, or when its Alarm is high. Chasing Food, Carcasses or Thicket never makes it sprint. A Boid whose pool runs dry cruises until the pool is back to a share of full (a design ratio), so it doesn't flicker between the two, and so a tired hunter gives up the chase.
- **Moving costs Energy at the speed actually moved** (Mass × speed², as today), so sprinting is dear and cruising cheap. **The Turning Circle follows the speed actually moved**, so a cruising Boid turns tighter than a sprinting one. Thicket slows whichever speed a Boid is moving at.

### 2. Hunger

- **Hunger** rises as a Boid's Energy falls, counting the Energy still in its Gut (Claude's call, after the builder check): 0 when Energy plus the Energy its Gut holds reaches the Energy it needs to reproduce, 1 when both are empty. Counting the Gut matters because a kill or a bush goes into the Gut first and becomes Energy slowly (ADR 0005): a hunter that has just filled its Gut is fed, and stops looking for prey it has no room to eat. A Boid that has just reproduced, with its Energy halved, is half hungry.
- A behavioural Trait, the **Hunger threshold** (0 to 1), sets how hungry a Boid must be before its chase Attitudes, towards Food, Carcasses and other Boids, steer it. Their pull fades in smoothly around the threshold, never jumps. Flee Attitudes are never scaled by Hunger.
- **Hunger changes steering only** (sprint design): whether a Boid eats what it touches, or fights what it touches, still follows the sign of its Attitude. A fed grazer standing on Food keeps eating; a fed hunter that bumps into Prey still fights it. It just doesn't go looking.

### 3. Alarm

- **Alarm** is a per-Boid value from 0 to 1 that fades by a half-life (a design ratio).
- It rises when a Boid sees a Boid of its own Species Bitten (to full), or sees one that is fleeing (to a share of that Boid's own Alarm, Claude's call). A Boid counts as fleeing while a flee Attitude towards another Boid makes it sprint, or while its Alarm makes it sprint. Each flockmate it passes through passes on less, so a stampede spreads and then dies out instead of feeding itself.
- A behavioural Trait, the **Alarm response** (0 and up, bounds a design ratio), sets how much Alarm strengthens the Boid's flee Attitudes towards other Boids, and whether Alarm above a threshold makes it sprint. With a response of 0 it ignores Alarm, as today.

### 4. Confidence

- **Confidence** rises with the number of Boids of its own Species close around it (within its Sight; from 0 alone, approaching 1 in a crowd, by a design-ratio half-count, Claude's call). It needs no buffer: it is read from the neighbours steering already visits.
- A behavioural Trait, the **Confidence response** (0 and up), sets how much Confidence moves the Boid's whole Attitude towards Boids about its size or larger, Size bands and Diet Attitude together, in proportion to how far the other Boid falls in the similar and larger bands (Claude's call, after the builder check: a herd's fear of a carnivore mostly sits in its Diet Attitude, so scaling the Size bands alone would never let a herd stand its ground): a lone Boid with a high response chases them less than today and flees them more; one in a crowd chases them more and flees them less. So a pack hunter goes after big prey only in numbers, and a herd holds its ground. With a response of 0 it ignores Confidence, as today.
- This narrows the Glossary's Confidence, which also fell with the size of the group a Boid faces (Claude's call: the facing group's size comes through the Size bands and Alarm already, and counting it is a second neighbour count per Boid).

### 5. Species split along what you can see (user; supersedes ADR 0004)

- **The check:** every few seconds (a design ratio in ticks; Claude's call 300, five seconds at normal speed), each Species with enough Boids is divided into its two most distinct groups by Trait, by a fixed number of passes of two-means grouping. The starting points are found without random draws (Claude's call): the Boid furthest from the Species' average, then the Boid furthest from that one. So the check is deterministic and leaves the World's seeded random untouched.
- **Divergence** becomes the distance between the two groups' average Traits: as today, each Trait's difference measured against its bounds, and a root mean square so it runs from 0 to 1. **It weighs the Traits that set a way of life more than the rest** (user): size, Diet, sprint speed and cruise speed (Claude's call on the list, weights design ratios, normalised so the scale stays 0 to 1).
- **A real gap, not just a wide spread** (Claude's call, after the builder check): two-means always finds two groups, and a single-peaked Species spread wide by Mutation has group averages well apart. So a split also needs the groups to be distinct: along the line joining the two groups' averages, the gap between them must be a design-ratio multiple of the spread within the groups, set so that a single-peaked spread of any width never passes (a test pins this with one wide single-peaked Species and one with two peaks).
- **The split:** if the Divergence between the groups passes the Environment's Speciation threshold, the groups are distinct, and the smaller group holds at least the founding minimum (Claude's call: 10 Boids and 5% of the Species, whichever is more), the smaller group becomes a new Species. Its Boids change Species there and then and take its colour, so you watch the split happen. The larger group stays the Species it was: same name, colour and Seed.
- **The new Species:** takes as its Seed the Genome of its Boid nearest its group's average (Claude's call: a real Genome, not an average no Boid has); gets a colour and a name from its parent Species and Family as today; records its parent Species and the tick it was founded. Lineage Depth carries on.
- **A pause after a split** (Claude's call): neither the new Species nor its parent is checked again for a while (a design ratio; Claude's call one minute at normal speed), so one split isn't followed by another five seconds later while the groups are still moving apart.
- **Unchanged:** Speciation is skipped while the World has its most living Species; the Speciation threshold stays an Environment control, stamped by tick, but now means how far apart two groups must be. Flocking, Herding, Alarm, Confidence and the rule that a Boid never Bites its own Species follow a Boid's current Species.
- **Removed:** the two-part birth test, and the rule that a divergent parent's later Children join its first founded Species (`foundedSpeciesId`).
- **Food Web and history:** what a Species ate stays with that Species; a new Species' Tallies and population history start at its founding, with its group's size.

**Why ADR 0004's objections no longer hold:** clustering was "costly on the hot path" (it runs every few seconds over at most about 2,000 Boids, allocating nothing); "hard to make deterministic" (no random draws); "it would change Boids' Species mid-life" (it does, but only at a split, which is a visible event: the two groups already move apart, and the colour change shows it). Reassigning to the nearest Species at any time stays rejected: Boids would change Species for no visible reason.

## The harness

- **New labels** (Claude's call; the stage-1 rules allow labels for what didn't exist): an **ambusher** is a hunter or pack hunter whose average cruise speed is low and whose Stamina is below a plain Boid's; an **endurance hunter** is a hunter or pack hunter whose Stamina is well above a plain Boid's. The cut-offs are fixed against this stage's first baseline run, before the retune, as the herding rule was.
- **Reports:** Speciations a run, the founding group size, and the share of founded Species alive 2 minutes later. Size endings and crowding as in stage 2b.

## The app

- The Species Card shows the new Traits: sprint speed (renamed from speed), cruise speed, Stamina, Hunger threshold, Alarm response and Confidence response, with tooltips.
- The Environment's Speciation threshold control keeps its place, with its tooltip reworded.
- The Species list and Population Graph already handle Species appearing; a split now adds a Species with many Boids at once.
- Species Codes from before this stage stop parsing (the Genome changes shape), as in every stage of the sprint.

## The retune

One retune, last: plain Seeds' new Traits, the Stamina pool and refill, the Drives' strengths and fades, the founding minimum, the gap multiple, the pause after a split, the weights in Divergence and the Speciation threshold, to the gate, then aimed at the reported criteria.

## ADRs touched

| ADR                                | Effect                                                                                                            |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 0001 Emergent behaviour            | Amended: the Drives are built; responding to Cues, never Species, is unchanged.                                   |
| 0003 Traits trade off through Mass | Amended: cruise and sprint taken up (cruise as a free share, sprint as the Rating).                               |
| 0004 Speciation by Divergence      | Superseded by a new ADR: Species split along their two most distinct groups, and Boids change Species at a split. |
| 0010 Ratings and Power             | Amended: the Ratings are sprint speed, Stamina, Sight, Bite and Toughness.                                        |

## Glossary changes

New: **Stamina**, **Cruise speed**, **Sprint speed**, **Hunger threshold**, **Alarm response**, **Confidence response**, the **founding minimum**, the pause after a split if it needs a name. Rewritten: **Drive**, **Hunger** (counts the Gut), **Alarm**, **Confidence**, **Rating**, **Trait**, **Turning Circle**, **Species** (a Boid's Species changes only at a split), **Divergence** (between a Species' two groups, weighted), **Speciation** (the new rule), **Speciation threshold** if it has an entry.

## Left to the builder

- Each Drive's exact formula and how it scales the Attitudes, within the shapes above; the Stamina pool's size and refill as design ratios.
- How sprinting and fleeing are flagged per Boid for Alarm to read, within the hot-path rules.
- The exact gap statistic along the line joining the groups' averages, within the rule above; the number of two-means passes; which Species are big enough to check; how the check's buffers are kept.
- The Divergence weights and their normalisation.
- The new labels' cut-offs, fixed against the first baseline run.
- Which tests survive the Genome's reshaping; scenario tests stay coarse.
