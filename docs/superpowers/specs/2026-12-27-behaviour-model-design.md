# Behaviour model redesign

The design for the next sprint: a rebuilt behaviour model, built in four stages, each its own spec, branch and PR. This document is the whole picture. Each stage's spec is carved from it when the stage starts, and may refine it with what the earlier stages taught.

Marked **(user)**: decided by the user. Marked **(Claude's call)**: proposed by Claude, open to correction. Unmarked detail is left to the builder (see the last section).

## Intent

Flockr's point is diverse outcomes. Simple starting Species should evolve into Species that each fill a specific niche: herds, fly-like swarms, tank grazers, pack hunters, alpha hunters, scavengers, mosquitoes, hunting nano swarms, ambush hunters and filter feeders ("whales" that hoover up small Boids). Today's model tends to end in the same few: flies, large grazers and scavengers. Behind that are three causes:

1. **Boid-to-Boid interaction is too simple.** A Boid's reaction to another Boid is one fixed, linear sum of four Cues (relative size, approach, Diet, the other's group size), with no internal state. The Drives (Hunger, Alarm, Confidence) are in the glossary but were never built. So a fed hunter chases as hard as a starving one and runs tiny flies down until it dies, a herd never panics as one, and a hunter can't wait for its pack. Every Boid always moves at top speed, so nothing can lie in wait.
2. **Evolution produces power creep, not specialisation.** Behavioural Traits (Flocking Rule weights, Attitudes) cost nothing, and the laws through Mass make every physical Trait cheaper for a small Boid, so Species drift towards "ever smaller and faster" and get stronger overall. The user wants roughly zero-sum evolution: a Species becomes better at one thing by becoming worse at others.
3. **The feeding model took away behaviours as well as adding them.** "Whales" used to evolve often: big Boids drawn to Food that drifted through Food Patches eating the flies they touched, without chasing. They stopped appearing once Bites had to kill before anything was eaten (ADR 0006) and every kill held the killer for a Mouthful (ADR 0005).

Storytelling (seeing on screen that "this Species hunts that one") is the third project of the sprint plan and is **not** part of this design, except for the measurement it needs underneath (the Food Web data, stage 1).

## Success (user)

Start a World with basic Boids. After 10 minutes, clear niches have formed, in an ecosystem that balances itself most of the time. Crashes and failure are possible but not common. Outcomes differ between runs: not the same endpoint each time.

Measured in the balance harness as (numbers are Claude's call):

- no seed falls to 0 Boids;
- at least 3 Species in different Niches alive in 4 of 5 seeds;
- carnivores survive in at least 4 of 5 seeds (the hunter-survival check dropped from `defaultWorld.test.ts` in PR #104, restored as a goal);
- the sets of Niches differ across the 5 seeds: no one set of Niches ends more than 3 of the 5 seeds on any Landscape (Claude's call);
- the average Power of most Species stays within 90–110, and neither size nor speed is a Runaway Trait.

## Goals, non-goals, anti-goals

**Goals:** the success criteria above; a behaviour model as simple as it can be while supporting the archetypes listed in Intent, and room for surprises; every mechanism In Play.

**Non-goals:**

- The storytelling UI (Food Web view, Event Feed, niche labels on the Species Card): the next project.
- User-customised Species (user): future work.
- Discrete perks such as "waits in ambush" (Claude's call): ambush should emerge from ratings and Drives. Revisit only if a Niche won't appear.
- Loading Species Codes made before this work (Claude's call): the Genome changes shape, so old codes stop parsing. No converter.
- Fixing #105 (core not deterministic across arm64/x64).

**Anti-goals** (failures even if the code works):

- A new single winner: one body or one Niche that every seed ends in.
- Roles written into the model (ADR 0001): every Niche must come from laws applied to every Boid alike and from evolved Traits.
- A model so complicated that a behaviour seen on screen can't be explained from the Traits and Drives behind it.

## Constraints

- The core stays pure and deterministic (ADR 0002); all new state (Drives, Stamina, gestation) lives in the core's per-Boid buffers.
- The hot path: about 2,000 Boids at 60 ticks a second. New per-tick work must allocate nothing and use indexed loops.
- Glossary first: every new concept gets a `GLOSSARY.md` entry before it gets a name in code (list below).
- Laws through Mass and tunables as design ratios against a Mass-1 Boid's Upkeep (the user's standing preferences). Every number lives in `tunables.ts`.
- **The merge gate for stages 1–3 (user):** the existing Balance Bar counts Species Families, and with one plain herbivore and one plain carnivore a World starts with exactly 2 Families, which Speciation never adds to. So for stages 1–3 the gate on every Landscape is: no seed falls to 0 Boids; more Boids the faster Food regrows, as today; and at least 2 **Species** (not Families) alive in 4 of 5 seeds. Carnivore survival and the rest of the success criteria are reported, not required, and each stage's PR compares them with the stage before. Stage 4 makes the success criteria the gate, as option C: Power within 90–110 and no Runaway size or sprint speed Trait are reported, not gated (user, 2026-12-29). Carnivores may die out more often in the app mid-sprint; that is accepted rather than tuning a model that is about to be replaced.

## Approaches

- **A. One big change, retuned once at the end.** One coherent model and one retune, but a huge PR, weeks with nothing to watch, and no way to tell which change made niches appear or not.
- **B. Four stages, each its own spec and PR, each retuned to pass the bar.** Each stage is measured against the last and can be watched; costs four retunes, and the stages interact (Hunger and gestation both act on boom and bust).
- **C. A throwaway spike of the whole model first, then B.** Tests cheaply whether the model produces diversity at all, but an untuned spike's flat result can't tell a bad model from bad tuning.

**Picked: B (user).** Stage 1 makes every later stage measurable, and it is the only route that shows which change does what.

## The model

### Starting Species and Newcomers (user)

- **Templates go entirely**, along with Landscape line-ups that favour Templates.
- **Every Landscape starts from plain Seeds** (Claude's call on the exact line-up): one plain herbivore Species and one plain carnivore Species, every rating near the middle so that Power is near 100, starting Spread as today. Everything else must come from evolution and Speciation. Landscapes keep their layouts and differ in terrain only.
- **A Newcomer is a soft random Species**: ratings drawn near the middle so its Power lands near 100, and mild random Attitudes. The new-Species form keeps a choice of herbivore or carnivore (Claude's call), and drops the Template picker.
- **Acclimatisation goes** (Claude's call). It existed because residents outgrew any newcomer; under a Power budget a Newcomer joins as an equal. This supersedes ADR 0008 and needs a new ADR.

### Ratings and Power (user, with Claude's details)

- Each **physical attribute that is strictly better when free** is a **rating** from 0 to 20: cruise speed, sprint speed, Stamina, Sight, Bite and Toughness (the list is Claude's call). Ratings map to physical quantities through tunables; the Genome may store them continuously, and the 0–20 scale is how they are bounded and shown.
- **Power** is the total of a Boid's ratings, each rating priced on a rising curve so that each point costs more the higher the rating already is. A Boid at the middle of every rating has a Power of 100.
- **Power is a soft budget (user):** part of a Boid's living cost scales with its Power, so spending points has some impact but doesn't decide everything. **That part also grows with Mass, as Mass^0.75 like the rest of living cost** (Claude's call, after the builder check). Digestion grows the same way, so a point of Power costs the same share of what a Boid can take in, whatever its size. That keeps Power neutral on size, which matches keeping size outside Power. A flat cost per point would weigh heavily on small Boids and hardly at all on big ones, pricing size indirectly and pushing towards ever bigger. The small Boid's advantage in moving cost (Mass × speed²) is physics and stays; Power charges its speed and Sight ratings on top. Cheap Species (low Power, low Upkeep, fast breeding) and expensive ones (high Power, high Upkeep) are both viable niches.
- **A pull to the middle (user):** at Reproduction, Mutation nudges a Child's Power towards 100, so that most Boids sit within about 90–110 and selection must actively hold a Species away from the middle.
- **Size stays outside Power (Claude's call, after the user asked).** The test for a rating is "if it were free, would more always be better?" Size fails it: it widens the Turning Circle, slows breeding, raises Upkeep and bogs a Boid down in Thicket, as well as adding Health, Gut and the power to swallow. It stays paid for through Mass. Pricing size in points would let small Boids buy speed with the points they save; giving big Boids a bigger budget would reward size twice.
- **Attitudes and other behavioural Traits stay outside Power** (Claude's call): they set which way a Boid steers, not how strong it is.
- The flat Energy costs of Sight and Bite fold into Power's share of the living cost. Moving still costs Mass × speed² at the speed actually moved, so sprinting is dear and cruising cheap. Toughness still adds Mass (Claude's call): a tank grazer is heavy.

This reopens ADR 0003, which priced Traits only through physical laws and rejected flat per-Trait prices. It needs a new ADR. The reason: the laws through Mass did not stop "ever smaller and faster", and a soft budget with rising prices limits extremes and power creep directly, while Mass keeps the physical trade-offs (turning, moving, breeding).

### Reacting to other Boids

- **Size bands (user):** a Boid has an Attitude towards Boids **smaller** than it, **about its size**, and **larger** than it, each from chase through ignore to flee. They replace the single size Attitude, which could not say "chase smaller, ignore similar, flee larger". How the bands blend at their edges is left to the builder (smooth, so the hot path has no sudden jumps).
- **The Diet Attitude stays** (Claude's call): wariness of, or attraction to, Boids that look carnivorous.
- **The approach and group-size Cues are dropped** (Claude's call): Alarm and Confidence take over what they were for. ADR 0001's Cue list changes accordingly; its principle (respond to Cues, never to Species) is untouched.
- Attitudes towards Food, Carcasses, Thicket and the Player stay.

### Flocking (user)

- One **herding** Trait on a scale from herd (cohere and align with its own Species) through ignore to avoid (keep away from its own Species). It replaces the cohesion and alignment weights.
- **Separation becomes a fixed law** every Boid follows, not a Trait.

### Drives (Claude's proposal, building the glossary's Drives)

A Drive is per-Boid state in the core, changing tick to tick, that scales how strongly a Boid acts on its Attitudes. How strongly each Drive acts is set by an evolved, behavioural Trait.

- **Hunger** rises as Energy falls. A Boid's chase Attitudes (towards Food, Carcasses and other Boids) steer it only once it is hungry enough, and a Trait sets how hungry that is. A fed hunter stops chasing and leaves Prey to recover. Flee Attitudes are not scaled by Hunger. **Hunger changes steering only** (Claude's call, after the builder check): whether a Boid eats what it touches, or fights what it touches, still follows the sign of its Attitude as today. So a fed grazer standing on Food keeps eating until its Gut is the limit, banking Energy towards its Energy Capacity as gestation intends, and a fed hunter that bumps into Prey still fights it. It just doesn't go looking.
- **Alarm** spikes when a Boid sees a Boid of its own Species Bitten or fleeing, and decays over time. It strengthens fleeing and makes a Boid sprint, so it spreads through a flock as a stampede.
- **Confidence** rises with the number of its own Species close around it. It strengthens chasing, especially towards similar and larger Boids, so pack hunters go after big prey only in numbers and herds hold their ground.

### Movement (user: stamina animals and speed animals)

- A Boid moves at its **cruise speed** when nothing pulls it to chase or flee, and at its **sprint speed** when it chases or flees a Boid, or is alarmed, while it has **Stamina** left.
- **Stamina** is a pool that sprinting drains and cruising refills; its size comes from the Stamina rating. A tired Boid drops to cruise and gives up the chase. With Hunger, this ends the "hunter runs flies down until it dies" failure.
- A cruise speed near 0 lets a Boid stand still until prey comes close: an ambusher has a low cruise speed, a big sprint and little Stamina. An endurance hunter has a modest sprint and a deep pool.
- The Turning Circle follows the speed actually moved, so a cruising Boid turns tighter than a sprinting one.
- This takes up ADR 0003's deferred "cruise and sprint" option; ADR 0003 gets an amendment.

### Feeding (user: keep what worked, bring back whales and mosquitoes)

- **The Gut and Digestion stay** (Claude's call). The Gut is what stopped flies stripping Patches bare, and with gestation it becomes a real store.
- **Small meals are eaten on the move** (Claude's call). Only a meal that is big for the eater holds it for Eating Time: a bush, a Carcass, a big kill. A morsel (a crumb, a swallowed fly) doesn't. Grazers at bushes stay catchable. Amends ADR 0005.
  - **Size balance note:** stage 4's spec must keep the fixed part of Eating Time for every Mouthful, or replace small Boids' edge on crumbs with another, or the size-balance stage is undone (size-balance spec).
- **Swallowing (user's whale; Claude's law):** a Boid that eats meat, touching a Boid much smaller than itself, swallows it whole: no fight, no Bite back, no chase needed. "Eats meat" is the same check that decides whether a killer eats its kill today (`CARCASS_EATING` in `eating.ts`): a chasing Attitude towards Carcasses, whatever the Diet. The Diet only scales how much of the swallowed Boid's Energy goes into the Gut, by the carnivore end of its curve. There is no Diet cut-off (Claude's call, after the builder check), so a middling-Diet whale drawn to Food, the route the old whales took, can still evolve. The swallowed Boid dies and goes into the swallower's Gut. The Turning Circle keeps it in check: a whale can't run down one agile fly, so it thrives only where small Boids pack together, which pressures flies not to swarm tightly while whales are about.
- **Feeding style, drink to kill (user: mosquitoes and drifting stingers that feed by touch):** a behavioural Trait on which a Bite's effect is split. At the drink end, a Bite takes a little Energy from its victim straight into the biter's Gut (scaled by the carnivore end of its Diet) and barely wounds; at the kill end it takes Health as today, and the biter eats what it kills. Each end is weak at the other's job, so drinking is a niche, not a free lunch. A drifting stinger is a low-cruise Boid near the drink end. This reopens ADR 0006, which made Bites move no Energy because carnivores lived by draining without killing; it needs a new ADR explaining why a Trait-priced split keeps that in check.
- **Trim the fiddly rules (user: the feeding model is complicated):** the stage-4 spec reviews Sated, the whole-Mouthful check and the Mouthful-sharing rules, and folds or drops what the changes above make redundant. If the harness shows the Gut itself is the problem, strip further.

So there are three ways to kill: **Bites** wearing Health down (hunters, packs, swarms), **drinking** (mosquitoes, stingers) and **swallowing** (whales).

### Breeding (user raised boom and bust; Claude's design)

- **Gestation:** after reproducing, a Boid cannot reproduce again for a gestation time that grows with Mass (a design ratio). Meanwhile it goes on digesting up to its Energy Capacity, so a well-fed Boid banks Energy instead of turning every surplus straight into half-fed Children, and its Species goes into lean times with reserves rather than extra mouths. Energy Capacity finally binds.
- Hunger works on boom and bust from the other side (fed hunters stop killing). Delays in breeding can also deepen cycles in theory, so the harness must show that crashes get shallower; it is not assumed.
- No new Trait: Mass sets gestation (Claude's call).

## Measurement (stage 1)

- **The Food Web, in the core:** per Species, where its Energy has recently come from: Food, kills (by the Species killed, and how many biters each kill had), drinking, swallowing and Carcasses (by the Species eaten). It is what the glossary already defines as the Food Web; stage 1 builds the data only, as Tallies or a snapshot field, whichever grows the core's interface least.
- **Niche reading, in the harness only:** a rough Niche label for each surviving Species from its Food Web and its body (size, cruise and sprint, Stamina, herding): for instance grazer, grazer herd, swarm, hunter, pack hunter, scavenger, and later swallower, drinker, ambusher. The harness prints them per seed and judges the success criteria. **The labelling rules are fixed in stage 1, against the baseline** (Claude's call), so that later retunes can't move the goalposts. Later stages may only add labels for what didn't exist before (swallower, drinker, ambusher). Any other change to the rules is called out in that stage's PR, with the baseline run again under the new rules.
- **The Balance Bar changes** to the stage gate (Species rather than Families) and gains the success criteria as reports from stage 1; they become the gate at stage 4, as option C, with Power and Runaway Traits reported (user, 2026-12-29).

## Stages

Each stage is its own spec (`docs/superpowers/specs/`), branch (`feat/<topic>`) and PR, ends with one retune, passes the stage gate (see Constraints) on every Landscape, and reports the success criteria against the stage before.

1. **The measuring stick.** Food Web data in the core; Niche reading and the new criteria in the harness; plain starting Seeds on every Landscape; soft random Newcomers; Templates and Acclimatisation removed (new ADR superseding 0008). Run first against today's model, unchanged, to give a baseline.
2. **Ratings and Power.** The Genome reshaped: ratings 0–20 with the soft Power budget and the pull to the middle (new ADR reopening 0003); size bands; herding scale and fixed separation; approach and group-size Cues dropped. Movement is still a single speed here (the cruise and sprint ratings arrive in stage 3).
   - **2b. Size balance.** Ratings priced in absolute Energy, a smaller edge in Reproduction, a fixed part of Eating Time, Food bands and Landscapes that lean a size, so small, medium and big Boids are all viable (`docs/superpowers/specs/2026-12-28-size-balance-design.md`, ADR 0011).
3. **Movement and Drives.** Cruise, sprint and Stamina; Hunger, Alarm and Confidence; and Species that split along what you can see (`docs/superpowers/specs/2026-12-29-movement-and-drives-design.md`).
4. **Feeding and breeding.** Gestation; swallowing; feeding style from drink to kill (new ADR reopening 0006); small meals on the move and the feeding trim. The new criteria become the gate, as option C, with Power and Runaway Traits reported (user, 2026-12-29). Spec: `docs/superpowers/specs/2026-12-29-feeding-and-breeding-design.md`.

## ADRs touched

| ADR                                | Effect                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------- |
| 0001 Emergent behaviour            | Refined: Cue list changes; Drives built. Principle kept.                        |
| 0003 Traits trade off through Mass | Reopened by a new ADR (Power budget); amended (cruise and sprint taken up).     |
| 0004 Speciation                    | Unchanged in principle; Divergence runs over the new Genome; threshold retuned. |
| 0005 Gut and Eating Time           | Amended: small meals on the move; swallowing; trim.                             |
| 0006 Bites take Health             | Reopened by a new ADR (feeding style, drinking).                                |
| 0007 Landscapes                    | Amended: line-ups become plain Seeds; no Template weighting.                    |
| 0008 Newcomers acclimatised        | Superseded by a new ADR (soft random Newcomers, no Acclimatisation).            |

## Glossary changes

New terms needed (names are proposals; settle each in `GLOSSARY.md` before code): **Rating**, **Power**, **Stamina**, cruise speed and sprint speed (Traits), **Herding**, the size bands, **Hunger/Alarm/Confidence** (built at last, entries rewritten), **Gestation**, **Swallowing**, **Drinking**, **Feeding style**, **Niche**, and a name for a soft random Species. Entries to rewrite or remove: Template, Acclimatisation, Newcomer, Line-up, Cue, Flocking Rule, Trait, Attitude, Sight (Sight's range and cone trade-off under a rating), Bite, Death (a third way: swallowed), Eating Time, Mouthful, Sated, Energy Capacity, Reproduction, Balance Bar.

## Left to the builder

- How each rating maps to its physical quantity, the shape of the rising price curve, Power's share of living cost, and the strength of the pull to the middle: as design ratios, tuned in each stage's retune.
- How Sight's range and cone split a single Sight rating (today they trade off under a capped area).
- How the size bands blend; the band widths.
- Each Drive's formula, decay and Trait; when exactly a Boid switches to sprint.
- The size ratio for swallowing; what happens when the swallower's Gut has no room.
- The morsel threshold for eating on the move.
- How the Food Web is windowed ("recently") and the rules the harness uses to label Niches.
- Which tests survive each reshaping of the Genome; scenario tests stay coarse.
