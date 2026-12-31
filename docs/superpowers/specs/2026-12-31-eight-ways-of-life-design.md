# Eight ways of life

Meat eaters today are all much the same: they live half on Carcasses and mix in some of everything else. This spec changes how Boids feed on each other and how they starve, so that eight different ways of life can each make a living.

Marked **(user)**: decided by the user. Marked **(Claude's call)**: proposed by Claude, open to correction. Unmarked detail is left to the builder (last section).

## Intent

The user wants a World where these are all viable, "even if they dont show up all the time" (user):

| Way of life     | How it lives                                                               |
| --------------- | -------------------------------------------------------------------------- |
| **Darter**      | grazes, and is too quick to catch                                          |
| **Herd grazer** | grazes close together, where many eyes see danger and many Bites answer it |
| **Tank grazer** | grazes, too big and tough for one hunter                                   |
| **Scavenger**   | eats Carcasses it didn't kill, before they fade                            |
| **Drinker**     | drinks from Boids far bigger than itself                                   |
| **Swallower**   | takes far smaller Boids whole                                              |
| **Pack hunter** | kills with others of its Species, and so can take prey too tough for one   |
| **Solo hunter** | kills alone, small and middling prey                                       |

Two wishes sit behind it (user): Species **specialise, but are never prevented from evolving differently**; and fewer Boids die of starvation.

**Why now.** Labels by largest food source (PR #118) showed only 3 of 74 meat-eating Species at 1× are hunters. The user judged the labels right and the sim wrong: it allows "to much split between drink / swallow / kill".

### What is wrong today

Measured over 5 Landscapes × 5 Random Seeds, 10 minutes, 1× Food regrowth:

- **Meat eaters mix.** Their largest food source gives 54% of their Energy on average. Half comes from Carcasses they didn't kill, 25% from drinks, 18% from their own kills and 7% from Swallows.
- **Starvation is 72% of Deaths,** and each leaves a whole Carcass, so scavenging is always the easy living.
- **Feeding style never reaches an end.** Every meat-eating Species ends between 0.32 and 0.81, since a mixed style keeps 87% of a Bite at the middle.
- **Grazers swallow small Boids.** Swallowing asks only for a Carcass Attitude above 0, which Mutation gives many grazers. They keep almost none of the Energy, but 40 designed drinkers among big grazers died out within 80 seconds. With meat eaters only allowed to swallow, they grew to 350–500 in 80 seconds.

## Goals, non-goals, anti-goals

- **Goals:** all eight ways of life viable, by the measure below; Species that live mainly on one food source; fewer Deaths by starvation; labels that tell the grazers apart (user).
- **Non-goals:** every World holding all eight (user); a trade-off that makes scavengers worse at killing (user); changing Diet's curve (exponent 2 stays); the Boid card, Records and Food Web view, which come after this.
- **Anti-goals:** a way of life written into the model (ADR 0001): roles must follow from laws of size, Health and Energy; locks that stop a lineage changing its ways; one best size for everyone; hunting so safe that hunters empty the World.

## Success

Measured in the balance harness, on all 5 Landscapes × Random Seeds 1–5.

1. **The Balance Bar passes on every Landscape,** with one change: the 3 Species in different Niches must include at least one meat eater (Claude's call), since telling grazers apart would otherwise let a World pass on grazers alone.
2. **Each of the eight is viable** (Claude's measure). A designed Species for one way of life is placed in an ordinary World, beside its usual Line-up. It is viable when, after 10 minutes, its lineage is alive **and one of its Species still has that way's label** in at least 13 of the 25 Worlds. Each is tested alone; five kinds of meat eater placed together compete too hard to read.
3. **No World ends or passes through 0 Boids in 30 minutes,** over Random Seeds 1 and 2 of each Landscape (Claude's call). One trial emptied a World between 10 and 20 minutes, which a 10-minute run would have missed.
4. **Reported, not gated:** how many of each label evolve unaided at 10 and 30 minutes; the share of a meat eater's Energy from its largest food source (today 54%; the aim is above 60%); starvation's share of Deaths (today 72%; the aim is under 50%); pack kills as a share of kills; Mass by label.

If one of the eight can't be made viable, the builder brings the user the choice, with what was tried.

## The design

### 1. Size decides how a Boid feeds on another (user)

What a Boid does to one it touches follows from their Masses. **Feeding style goes,** and with it a Trait.

| The other's Mass, against the feeder's | What happens                                                    |
| -------------------------------------- | --------------------------------------------------------------- |
| up to a fifth                          | it is **swallowed** whole, as today                             |
| between a fifth and 3 times            | they fight: the Bite takes **Health**                           |
| from 3 to 5 times                      | the Bite's wound fades out and its **drink** fades in, smoothly |
| 5 times or more                        | the Bite only drinks                                            |

- **Drinking starts late** (user), so that pack hunters and drinkers stay separate Niches: a pack must be able to wound prey bigger than its members. The 3 and 5 are starting values (Claude's call), and 5 mirrors the Swallow ratio of 0.2.
- The fade is a smooth step on the ratio of Masses, so a lineage can change its way of life by changing size (user: slopes, never locks).
- The wound share and the drink share add up to one whole Bite. Toughness cuts a Bite first, as today.
- **Only a meat eater drinks** (Claude's call), by the same Diet test as Swallowing (§3). A grazer's Bite wounds at any size, so a herd can still hurt a hunter far bigger than its members, and grazers never drain Energy they can't use.
- **Attitudes still decide who hunts whom** (ADR 0001). Size sets only what a touch does once a chase has led to one.
- A drink stays capped by the victim's Energy and the drinker's Gut room, is eaten on the move, and is scaled by the carnivore end of Diet.
- `DRINK_PER_DIGESTION` starts at 12, up from 8.

### 2. Prey Bite back, but not at the tiny (user)

- Fights stay mutual: when either Boid's Attitude is to chase, both Bite.
- **A Boid can hardly hurt one small enough to drink from it** when it only Bites back: its Bite on a much smaller attacker fades out over the same ratios, 3 to 5 times, seen from the other side.
- **A Boid that is itself chasing Bites in full, whatever the size** (Claude's call). Without this, Boids between a fifth and a third of a hunter's Mass could be neither bitten nor swallowed, which would make one safe size for everyone. It also leaves drinkers something to fear. The trials faded both kinds of Bite, so this is untested.
- "Only the chaser Bites" was tried and rejected: it made the best hunters, but emptied whole Worlds.

### 3. Only meat eaters swallow

- A Boid swallows only if its Diet is above `CARNIVORE_DIET_THRESHOLD`, as well as today's conditions.
- This changes stage 4's choice that any Diet may swallow, made so that a grazing whale could evolve. In practice it let grazers wipe out small Boids by accident.

### 4. A starving Boid weakens before it dies (user)

- When its Energy runs out a Boid no longer dies. **It pays its Upkeep from its Health,** at a set Energy for each Health burnt (starts at 0.5), and dies of starvation when its Health reaches 0.
- While it has no Energy it **can't sprint** and can't heal. If it eats, it recovers and heals as today.
- **What it burnt is gone from its Carcass:** exactly the Energy it got from burning Health, so none is made or lost. Healing builds back what was burnt. At the starting values a starved Mass-1 Boid leaves 47.5 of its 55 meat (Claude's call). That is a mild cut on purpose: when starved Carcasses were left nearly empty, every meat eater died out in every trial. Found Carcasses lose their pull through faster fading and more prey taken before they starve.
- **Drunk dry** (Claude's call): a drink that takes the last of a Boid's Energy no longer kills it. If the Boid then starves without having eaten since, it counts as killed by the Species that last drank from it, as today's drunk dry does. Digesting what was already in its Gut doesn't clear this; a Mouthful, Swallow or drink of its own does.
- Death's three causes stay: wounds, starvation, swallowed. A Boid whose last Health goes to a Bite died of its wounds, however starved it was.

### 5. Hunting pays

- **Boids are easier to kill, and big ones less so.** Health grows faster than in proportion to Mass. `HEALTH_PER_MASS` starts at 15, down from 35, and Health grows as Mass^1.6 (Claude's call). A Mass-1 Boid has 15 Health, a Mass-3 Boid 87.
- **Meat is richer:** `CARCASS_ENERGY_PER_MASS` starts at 55, up from 40.
- **Carcasses fade sooner** (user: 90 seconds is too long). The default falls from 5,400 ticks to 2,700, 45 seconds (Claude's call). In trials 30 seconds suited hunters, but designed scavengers did badly.
- Shorter fading replaced a rule that a found Carcass is worth less than a kill: trials gave the same World either way (user's insight), and it is one rule fewer.

### 6. Labels for grazers (user)

| Label           | When                                                             |
| --------------- | ---------------------------------------------------------------- |
| **darter**      | its average sprint Rating is clearly above a plain Boid's        |
| **herd grazer** | its Boids keep close together, by today's herding cut-off        |
| **tank grazer** | its Mass or its Toughness Rating is clearly above a plain Boid's |
| **grazer**      | none of these                                                    |

- When several fit, the strongest names the Species (Claude's call). They are compared on the Species Card's 0–20 bars: Speed for a darter, the higher of Size and Toughness for a tank grazer. How closely a herd grazer's Boids keep together is put on the same scale, with its cut-off level with the bars' cut-off and three times its cut-off at 20. A tie goes to the earlier in the table.
- They hold near a cut-off by the rules labels already hold by.
- "Herding" is dropped from grazers' labels, and the size word from tank grazers, where the role already says it.
- **"hunter" becomes "solo hunter"** (Claude's call), to match the user's list beside "pack hunter".
- The words that remain (size, herding, ambush and endurance) work as today for the other roles.
- **The cut-offs are set once and then frozen** (Claude's call): from the grazers that evolve under today's rules, checked once more when the new rules are in, and not moved in the retune. A way of life that isn't viable is fixed in the sim, never by loosening its label.

### 7. Packs

Packs made only 1–7% of kills in every trial, even against tough prey, so nothing here is yet shown to make packs pay. The retune looks at this first. **In order** (Claude's call):

1. Raise the Health exponent, and Toughness's worth, until a lone hunter can't kill a tank grazer before it is hurt or outrun.
2. Check that a pack stays together on a chase: a Species that herds and chases may be pulled apart by the chase.
3. If neither works, bring the user a choice. No rule may give a bonus just for being in a pack (ADR 0001).

## Approaches

**How meat eaters are made to specialise:**

- **A steeper Feeding style curve.** Tried at an exponent of 2: found Carcasses rose from 46% to 61% of what meat eaters ate (10 runs), and drinkers vanished.
- **A scavenging trade-off,** where killers get less from Carcasses. The user preferred to leave killing alone and make found Carcasses less worthwhile.
- **Feeding by size.** **Picked (user).** The largest food source went from 54% to about 70%, the only change that moved it by more than a few points.

**How starvation falls:**

- **Fewer births,** by raising the Energy to reproduce. Kept in reserve: it slows evolution and does nothing for hunters.
- **Starving Boids weaken.** **Picked (user).** ADR 0006 rejected this because a starving Boid would linger. Lingering is now the point: it is prey.

### What the trials showed

Throwaway builds, 25 runs of 10 minutes at 1×. No single version passed everything; this spec combines the parts that worked.

| Rules                                                    | Starved, % of Deaths | Largest food source | Meat eaters survive | 3+ Niches | Drinkers / hunters |
| -------------------------------------------------------- | -------------------- | ------------------- | ------------------- | --------- | ------------------ |
| Today                                                    | 72%                  | 54%                 | 25                  | 23        | 12 / 3             |
| Starving weakens, easier kills, richer meat              | 54%                  | 51%                 | 23                  | 22        | 1 / 24             |
| + feeding by size (1.25 to 3 times)                      | 37%                  | 69%                 | 24                  | 18        | 0 / 44             |
| + no Bite back at the tiny                               | 50%                  | 54%                 | 25                  | 24        | 15 / 28            |
| Only the chaser Bites                                    | 37%                  | 71%                 | 25                  | 19        | 0 / 54             |
| Drinking from 3 to 5 times, Mass^1.6 Health, 30 s fading | 38%                  | 67%                 | 25                  | 22        | 0 / 46             |

With all eight designed Species placed together, darters and tank grazers lived in 19 to 24 of 25 Worlds, drinkers in none, and the rest in between. Herd grazers, scavengers, drinkers and pack hunters need the most work.

## Constraints

- The core stays pure and deterministic, tested through its seam (ADR 0002). The hot path allocates nothing per tick at about 2,000 Boids. Every number is a tunable.
- **Decisions this reopens,** each with an ADR saying so:
  - ADR 0001 rejected "size decides predation", partly because it rules out pack hunting. It is amended, not overturned: Diet and Attitudes still decide who hunts whom, and a pack can wound prey of up to 3 times its members' Mass in full, fading out by 5.
  - ADR 0013: Feeding style goes; size decides between wounding and drinking.
  - ADR 0006: running out of Energy now drains Health; Health no longer grows in proportion to Mass.
  - ADR 0014: the grazer labels, and "solo hunter".
- ADR 0011 stands: Mouthfuls, Eating Time and Food bands are untouched.
- Removing a Trait changes the distances that split Species (ADR 0012), so the Speciation threshold is part of the retune.
- The same Random Seed gives a different run from before; that is expected.
- Glossary terms first: Drinking, Swallowing, Bite, Health, Death, Carcass, Niche and Energy change; Feeding style goes; darter, herd grazer, tank grazer and solo hunter are added.

## Order of work

1. **Labels** for grazers and solo hunters, and the Balance Bar's change, since the viability test reads them.
2. **Measure:** the viability test, the 30-minute run and the new reports in the harness, run on today's rules.
3. **Rules,** one task each: only meat eaters swallow; feeding by size with no Bite back at the tiny; starving; Health, meat and fading. Then the labels' cut-offs are checked and frozen.
4. **The retune, last and once,** against the three gated measures. Its first targets are packs, drinkers, herd grazers and scavengers.

It goes up as one PR.

## Left to the builder

- The shape of the smooth step and where the per-Boid record of burnt Health lives.
- The designs of the eight Species, at about a plain Boid's Power, kept with the harness and not in the game.
- How many Boids a designed Species starts with, as long as it is the same for every meat eater and the same for every grazer.
- How long runs are split across processes, so the harness finishes in reasonable time.
