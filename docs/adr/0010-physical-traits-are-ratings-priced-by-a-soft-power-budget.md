# Physical Traits are Ratings priced by a soft Power budget

ADR 0003 replaced the first playable's flat per-Trait Energy costs with laws through Mass, so that no physical Trait would be good in every niche. It did not stop the arms race: behavioural Traits stayed free, and every law through Mass makes a physical Trait cheaper for a small Boid, so Species drift towards ever smaller and faster, and grow stronger overall. The stage-1 baseline of the behaviour model redesign shows it: size or speed is a Runaway Trait in every Landscape, and plain starts narrowed the endings to fewer distinct sets of Niches. Evolution produced power creep, not specialisation ([the stage-2 spec](../superpowers/specs/2026-12-27-ratings-and-power-design.md)).

So the physical attributes that are strictly better when free become **Ratings**, from 0 to 20 (speed, Sight, Bite and Toughness), and their total, each priced on a rising curve, is a Boid's **Power**: 100 for a plain Boid. Power is a soft budget. It costs living Energy, `LIVING_ENERGY_PER_MASS × Mass^0.75 × ((1 − s) + s × Power / 100)`, where s, Power's share of living cost, is a tunable, and Mutation pulls a Child's Power a share of the way back towards 100 by scaling its Ratings together. The pull scales with the Environment's mutation rate, so at a rate of 0 a Child is still an exact copy. A Species gets better at one thing by getting worse at another, and holding it away from the middle takes selection.

Mass keeps the physical trade-offs, and ADR 0003's laws through Mass stand: Toughness is a Rating and still adds Mass, and moving still costs Mass × speed². Size stays outside Power, so Power never prices it. Attitudes, Diet, Herding and Sight shape stay outside Power too, since they set which way a Boid steers, not how strong it is.

The flat Energy costs of Sight and Bite go. Power's share of living cost takes their place, and the constants are set so that a Mass-1 plain Boid pays exactly the living cost it paid with them.

## Considered Options

- **Flat per-Trait costs** (ADR 0003's rejected option, what the first playable did). Dropped for the reason ADR 0003 gave: each Trait priced on its own, so one worth its price was worth maximising everywhere. This differs in three ways. The prices rise, so each extra point costs more and extremes cost the most; they are shared, so a point spent on one Rating is a point not spent on another, since the budget is the total; and they are soft, with a pull to the middle, so a Boid can sit away from 100 but selection has to keep it there. Retuning flat prices only moves the arms race.
- **Pricing size in Power.** Rejected: size is already paid for through Mass. Pricing it would let small Boids buy speed with the points they save, or reward big ones twice, which is the power creep this removes.
- **A hard budget** (every Boid at exactly 100, Ratings only traded between). Rejected: no Boid could ever be stronger or weaker overall, so Mutation and selection could not explore the edges, and Newcomers, jittered near a Plain Seed, would need rounding onto it. A soft one lets Power vary, at a price in living Energy.
- **No pull to the middle.** Rejected: prices alone would only slow the drift. Mutation moves Power in a random walk, and selection that rewards more would raise it without limit. The pull is what keeps Power near 100 unless selection works to hold it away.

## Consequences

- The speed Rating is paid for twice, through Power and through moving. This is accepted: a small Boid's advantage in moving cost is physics, and Power charges its speed on top.
- Small Boids pay less living cost than before and big ones more. The old flat Sight and Bite costs did not grow with Mass, so they weighed heavily on small Boids and hardly at all on big ones; Power's share grows as Mass^0.75. A Mass-1 plain Boid pays what it paid before, so the foraging rates scaled from its Upkeep do not move. The retune watches whether this tips Species towards small; it may move s or the constant, but not the Mass^0.75 scaling.
- Genomes made before this change do not load: their Traits are not Ratings. No Species Codes had been implemented to carry them.
- A Rating's physical quantity, Power and the living cost it sets are worked out once per Boid, when it is added, never per tick.
- A Newcomer is drawn near its Plain Seed with the starting jitter and then takes the full pull to Power 100, so it joins as an equal (ADR 0009).
- The harness reads a Species' Power from the snapshot's per-Species averages, and the Balance Bar's Power criterion reports it.
