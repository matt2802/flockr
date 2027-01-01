# Physical Traits are Ratings priced by a soft Power budget

ADR 0003 replaced the first playable's flat per-Trait Energy costs with laws through Mass, so that no physical Trait would be good in every niche. It did not stop the arms race: behavioural Traits stayed free, and every law through Mass makes a physical Trait cheaper for a small Boid, so Species drift towards ever smaller and faster, and grow stronger overall. The stage-1 baseline of the behaviour model redesign shows it: size or speed is a Runaway Trait in every Landscape, and plain starts narrowed the endings to fewer distinct sets of Niches. Evolution produced power creep, not specialisation ([the stage-2 spec](../superpowers/specs/2026-12-27-ratings-and-power-design.md)).

_Amended in stage 3 ([the Movement and Drives spec](../superpowers/specs/2026-12-29-movement-and-drives-design.md)): the Ratings are sprint speed, Stamina, Sight, Bite and Toughness, each a fifth of a plain Boid's Power of 100. Speed is now the sprint Rating, and the cruise speed is a free behavioural Trait outside Power._

So the physical attributes that are strictly better when free become **Ratings**, from 0 to 20 (speed, Sight, Bite and Toughness), and their total, each priced on a rising curve, is a Boid's **Power**: 100 for a plain Boid. Power is a soft budget. It costs living Energy, `LIVING_ENERGY_PER_MASS × Mass^0.75 × ((1 − s) + s × Power / 100)`, where s, Power's share of living cost, is a tunable, and Mutation pulls a Child's Power a share of the way back towards 100 by scaling its Ratings together. The pull scales with the Environment's mutation rate, so at a rate of 0 a Child is still an exact copy. A Species gets better at one thing by getting worse at another, and holding it away from the middle takes selection.

Mass keeps the physical trade-offs, and ADR 0003's laws through Mass stand: Toughness is a Rating and still adds Mass, and moving still costs Mass × speed². Size stays outside Power, so Power never prices it. Attitudes, Diet, Herding and Sight shape stay outside Power too, since they set which way a Boid steers, not how strong it is.

The flat Energy costs of Sight and Bite go. Power's share of living cost takes their place, and the constants are set so that a Mass-1 plain Boid pays exactly the living cost it paid with them.

## Considered Options

- **Flat per-Trait costs** (ADR 0003's rejected option, what the first playable did). Dropped for the reason ADR 0003 gave: each Trait priced on its own, so one worth its price was worth maximising everywhere. This differs in three ways. The prices rise, so each extra point costs more and extremes cost the most; they are shared, so a point spent on one Rating is a point not spent on another, since the budget is the total; and they are soft, with a pull to the middle, so a Boid can sit away from 100 but selection has to keep it there. Retuning flat prices only moves the arms race.
- **Pricing size in Power.** Rejected: size is already paid for through Mass. Pricing it would let small Boids buy speed with the points they save, or reward big ones twice, which is the power creep this removes.
- **A hard budget** (every Boid at exactly 100, Ratings only traded between). Rejected: no Boid could ever be stronger or weaker overall, so Mutation and selection could not explore the edges. A soft one lets Power vary, at a price in living Energy.
- **No pull to the middle.** Rejected: prices alone would only slow the drift. Mutation moves Power in a random walk, and selection that rewards more would raise it without limit. The pull is what keeps Power near 100 unless selection works to hold it away.

## Consequences

- The speed Rating is paid for twice, through Power and through moving. This is accepted: a small Boid's advantage in moving cost is physics, and Power charges its speed on top.
- Small Boids pay less living cost than before and big ones more. The old flat Sight and Bite costs did not grow with Mass, so they weighed heavily on small Boids and hardly at all on big ones; Power's share grows as Mass^0.75. A Mass-1 plain Boid pays what it paid before, so the foraging rates scaled from its Upkeep do not move. The retune watches whether this tips Species towards small; it may move s or the constant, but not the Mass^0.75 scaling.
- Genomes made before this change do not load: their Traits are not Ratings. No Species Codes had been implemented to carry them.
- A Rating's physical quantity, Power and the living cost it sets are worked out once per Boid, when it is added, never per tick.
- A Newcomer is drawn near its Plain Seed with the starting jitter and then takes the full pull to Power 100, so it joins as an equal (ADR 0009).
- The harness reads a Species' Power from the snapshot's per-Species averages, and the Balance Bar's Power criterion reports it.

What stage 2's retune found ([the stage-2 baseline](../superpowers/baselines/2026-12-27-stage-2.md)):

- **Power holds near 100 without a stronger pull.** At the pull's starting strength (0.1 of the way at the default Mutation rate) and the starting price curve (exponent 1.5), the 59 Species alive at the end of the seeds at the default Food regrowth have average Powers from 88 to 110, 56 of them from 95 to 110, and the Power criterion passes in four Landscapes of five. Neither was retuned. Carnivores mostly sit a little above 100 and herbivores close to it.
- **Nothing but predation holds a Species back from small.** Power's share grows with Mass^0.75, as Digestion does, and a Rating's quantity doesn't depend on size, so a small Boid gets the same speed and Sight for less Energy. As Tasks 1 to 9 left it, carnivores died out in 20 of 25 seeds and herbivores shrank to near the least size (Mass about 0.2), so that each Landscape fed three to six times as many Boids as in stage 1. With carnivores kept alive, herbivores end at Mass 0.1 to 0.8, smaller than in stage 1 in every Landscape. Runaway size Traits rose (33 to 46 across the Landscapes), and speed stayed about flat (4 to 5). The retune left s, the living constant and the Mass^0.75 scaling alone: s sets what Power costs, not how living cost grows with Mass, and the constant moves every foraging rate with it. Power checks overall strength, but not the drift towards "ever smaller". Stage 3 or 4 may need to revisit this.
- **The plain carnivore pays for its Bite with Sight, not Toughness.** With the Toughness it gave up, the herds' Bites back killed it in the opening minutes of most seeds. It also chases at 0.3, not 1: at full strength it dived into herds that all Bite back and died out in most Archipelago seeds.
- **The Speciation threshold rose from 0.145 to 0.19.** Divergence over the reshaped Genome runs higher, and at 0.145 a World split hundreds of times in ten minutes, nearly always into one-Boid Species.
- **Where carnivores die out, herbivores swell in number.** Carnivores survive 24 of 25 seeds at the default Food regrowth, but in Archipelago at 2× they die out in 4 of 5 seeds, and with no predators the herbivores shrink until Archipelago holds about 5,400 Boids, well over the 2,000 or so the hot path is built for. The stage gate doesn't judge carnivores, and the design accepts more carnivore die-outs mid-sprint, so this is reported, not tuned.

_Amended in ADR 0011: Power's share of living cost is priced in absolute Energy (Mass^0, tunable), not Mass^0.75, because the Mass^0.75 price let small Boids buy Ratings cheaply and drove herbivores small._

_Amended in ADR 0011: the Speciation threshold is lowered back from 0.19 to 0.145, reversing the Consequence above. With Boids no longer drifting small, 0.19 all but stopped Speciation, so no second herbivore Species could form; at 0.145 Classic founds about 19 Species a run at 1×, not hundreds._

_Amended in ADR 0012: the Speciation threshold now measures how far apart a Species' two most distinct groups are, with size, Diet, sprint speed and cruise speed weighted more, not how far one Boid is from the average. On that scale it is 0.08, and the stage 3 retune kept it there: Classic founds 8.6 Species a run at 1×._

_Amended in ADR 0013: Feeding style is a free Trait by the Rating test above. Neither end of it, drink or kill, is better if free, so it is not a Rating and Power does not price it: it sets which job a Bite does, while the Bite Rating, priced through Power, sets how strong the Bite is._

_Amended in stage 4's retune ([the Feeding and breeding spec](../superpowers/specs/2026-12-29-feeding-and-breeding-design.md), ADR 0013's Consequences): the Speciation threshold is lowered from 0.08 to 0.06, so groups apart in Feeding style or Diet as well as size can split. At 0.08 too few seeds ended with three Species in different Niches for the Balance Bar on every Landscape. Foundings at 1× rose to 8.4 to 10.4 a run, and 65% to 85% of judged foundings are alive two minutes later. That says nothing about the false gaps of small single-peaked Species that ADR 0012's threshold guarded against: the guard was measured at 0.08, with 22 Traits, and was not re-measured at 0.06 or with Feeding style as a 23rd Trait._

_Amended in ADR 0017: the Ratings are four. Stamina is no longer one, and its fifth of a plain Boid's Power is charged to every Boid alike, so that Power is still 100. Sight shape and Cruise speed are no longer Traits._
