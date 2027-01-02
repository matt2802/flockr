# Seven ways of life

Meat eaters today are all much the same: they live half on Carcasses and mix in some of everything else. This spec makes room for seven different ways of life, mostly by taking rules and Traits away.

It replaces the unapproved "Eight ways of life" draft of 2026-12-31, which is in this file's git history.

Marked **(user)**: decided by the user. Marked **(Claude's call)**: proposed by Claude, open to correction. Unmarked detail is left to the builder (last section).

## Intent

The user wants a World where these are all viable, "even if they dont show up all the time" (user):

| Way of life     | How it lives                                                            |
| --------------- | ----------------------------------------------------------------------- |
| **Darter**      | grazes, and is too quick to catch                                       |
| **Herd grazer** | grazes close together, and is tough enough for its Bites back to hurt   |
| **Tank grazer** | grazes, too big and tough for one hunter                                |
| **Scavenger**   | eats Carcasses it didn't kill, before they fade                         |
| **Swallower**   | takes far smaller Boids whole                                           |
| **Pack hunter** | kills with its pack about it, and so can live on prey too tough for one |
| **Solo hunter** | kills alone                                                             |

Three wishes sit behind it (user):

- Species **specialise, but are not completely prevented from evolving differently**.
- Fewer Boids die of starvation.
- "None of the systems are sacred": the result should be "the most elegant simple set of attributes in the end, not attributes that aren't doing much".

**Why now.** Labels by largest food source (PR #118) showed only 3 of 74 meat-eating Species at 1× are hunters. The user judged the labels right and the sim wrong: it allows "to much split between drink / swallow / kill".

### What is wrong today

Measured over 5 Landscapes × 5 Random Seeds, 10 minutes, 1× Food regrowth:

- **Meat eaters mix.** Their largest food source gives 54% of their Energy on average.
- **Starvation is 72% of Deaths,** and each leaves a whole Carcass, so scavenging is always the easy living.
- **Grazers swallow small Boids.** Swallowing asks only for a Carcass Attitude above 0, which Mutation gives many grazers.
- **Hunters overhunt.** Nothing stops a full hunter chasing and Biting, and some designed hunters killed nearly everything and then starved.
- **Many Traits do little.** Several move no further in 10 minutes than the Player Attitude, which drifts by chance when no Player is there.

## Goals, non-goals, anti-goals

- **Goals:** all seven ways of life viable, by the measure below; Species that live mainly on one food source; fewer Deaths by starvation; 16 evolving Traits in place of 23; labels that tell the grazers apart (user).
- **Non-goals:** every World holding all seven (user); **drinking, which is dropped** (user) and may return as its own work; omnivores; the Boid card, Records and Food Web view, which come after this.
- **Anti-goals:** a bonus written in for being in a pack or a herd; one best size for everyone; hunters that empty the World.

## Success

Measured in the balance harness, on all 5 Landscapes × Random Seeds 1–5.

1. **The Balance Bar passes on every Landscape,** with one change: the 3 Species in different Niches must include at least one meat eater (Claude's call), since telling grazers apart would otherwise let a World pass on grazers alone.
2. **Each of the seven is viable.** A designed Species for one way of life **takes the place of a starting Species of its kind**, with its starting count. It is viable when, after 10 minutes, its lineage is alive and one of its Species has that way's label, in at least **13 of 25 Worlds**, or **12 for herd grazers** (user) **and pack hunters** (Claude's call, to match). A tank grazer also has ordinary grazers added beside it, at half its count (300 tanks and 150 grazers on Classic): with only tanks to eat, hunters starve.
3. **No World ends or passes through 0 Boids in 30 minutes,** from its ordinary Line-up, over Random Seeds 1 and 2 of each Landscape (Claude's call).
4. **Reported, not gated:** Worlds that fall below 20 Boids or empty in the viability runs; how many of each label evolve unaided at 10 and 30 minutes; the share of a meat eater's Energy from its largest food source (today 54%); starvation's share of Deaths (today 72%); pack kills as a share of kills.

**Confirm on fresh Random Seeds.** A count out of 25 moves by 4 or more by chance: herds scored 12 on Random Seeds 1–5 and 8 on 6–10 under the same rules. So once the retune passes on 1–5, the viability test runs once on 6–10 and both are reported (Claude's call).

If one of the seven can't be made viable, the builder brings the user the choice, with what was tried.

## The design

### 1. Plant eater or meat eater, for life (user)

- A Species is one **kind**, plant eater or meat eater, and every Child has its parent's. Diet is no longer a Trait: it doesn't mutate, and nothing lies between. In trials it barely moved anyway: none of 132 Species crossed over in 10 minutes.
- **A plant eater never chases a Boid.** It flees or ignores, and Bites back. It doesn't swallow. Its Attitudes to Boids add up as today, and a sum above 0 counts as 0, as in the trials. So a pull towards one Cue can weaken its fear of another, but never make it chase.
- **A meat eater** eats Carcasses, Bites and swallows. It doesn't eat Food.
- **The curve that scales Energy by Diet goes:** each kind keeps all the Energy of what it eats.
- **The kind is still a Cue.** The Diet Attitude stays, as the Attitude towards meat eaters.
- **Each kind holds at 0 the Attitudes it can't use** (user): a plant eater its Carcass Attitude, a meat eater its two Food Attitudes. They don't mutate, or count towards splitting a Species.
- Which Boids a meat eater hunts, and how, still evolves.
- Once every meat eater is Extinct, none can evolve again; the user can Spawn more.

### 2. One way to fight

When two Boids touch and a meat eater is hunting, both Bite. A Bite takes Health, cut by the target's Toughness as today.

- **A Bite back lands at three quarters strength** (`BITE_BACK_SHARE`, 0.75). At full strength neither packs nor lone hunters lived on tough herds; at half, both did. At 0.75 packs lived in 14 of 25 Worlds and lone hunters in 4. _(2027-01-02, user: the retune ended with this rule deleted, so a Bite back lands as hard as a hunting Bite. See ADR 0018.)_
- **A Boid hardly hits one far smaller than itself,** hunting or Biting back: in full up to 3 times the target's Mass, fading smoothly to nothing at 5 times, where Swallowing starts (a fifth). _(2027-01-02: the retune moved the fade to 2 and 4 times, so a target between a quarter and a fifth of a carnivore's Mass is safe from both its Bite and its Swallow.)_
- **Feeding style and drinking go** (user), with drunk dry, the drink part of a Bite, and the drinker role.

### 3. Enough is enough (user, replacing a Trait)

- **A meat eater stops hunting when it is Sated, or already has the Energy to reproduce.** It then chases no Boid and no Carcass, and its touch starts no fight. It still Bites back at a meat eater that is hunting it.
- **It may still eat what it touches** (Claude's call, as in the trials): a Carcass Mouthful or a Swallow, when its Gut has room. Only seeking and fighting stop.
- This replaces the Hunger threshold. Plant eaters have no such limit: applying it to them cut darters from 17 to 11.
- Stopping only when Sated made overhunting worse, so both halves are needed.

### 4. Swallowing

- Only a meat eater swallows. The other conditions stay as today: the prey is at most a fifth of its Mass, its Gut has room for all of it, it isn't held by Eating Time, and its Carcass Attitude is above 0.

### 5. A starving Boid weakens before it dies (user)

- When its Energy runs out a Boid no longer dies. **It pays its Upkeep from its Health,** at a set Energy for each Health burnt (starts at 0.5), and dies of starvation when its Health reaches 0.
- While it has no Energy it can't sprint and can't heal. If it eats, it recovers and heals as today.
- **What it burnt is gone from its Carcass:** exactly the Energy it got from burning Health. Healing builds that back.
- Death's three causes stay: wounds, starvation, swallowed.

### 6. Hunting pays

- **Health:** `HEALTH_PER_MASS` starts at 15, down from 35, and Health grows as Mass^1.6, so big Boids are harder to kill.
- **Meat is richer:** `CARCASS_ENERGY_PER_MASS` starts at 55, up from 40.
- **Carcasses fade sooner** (user): the default falls from 5,400 ticks to 2,700, 45 seconds.

### 7. Sixteen Traits

| Kept                                                               | Gone                                                                          |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Size; Sprint, Sight, Bite and Toughness Ratings                    | Diet (now a kind), Feeding style, Hunger threshold                            |
| Herding, Alarm response, Confidence response                       | **Sight shape:** every Boid sees a plain Boid's 240°                          |
| Attitudes to smaller, similar and larger Boids, and to meat eaters | **Cruise speed:** 0.9 of sprint for plant eaters, 0.6 for meat eaters         |
| Attitudes to small Food, rich Food, Carcasses and Thicket          | **Stamina Rating:** every Boid has a plain Boid's 90 ticks                    |
|                                                                    | **Player Attitude:** every Boid is wary of the Player, as a plain Boid is now |

- The last four were agreed on 2027-01-01 (user). The Alarm and Confidence responses stay, because packs fell from 22 to 18 of 50 Worlds when they went with the two others in their group.
- **A plain Boid's Power stays 100.** The Stamina Rating's share of it is charged to every Boid, so the other four Ratings trade off as they do now.
- What a user loses: Species can't evolve to like, or learn to avoid, the Player, even in Hunt mode.
- Species names that came from a removed Trait ("Tireless", "Lurking", "Sipping" and the like) go.

### 8. Labels

Read in this order; the first that fits names a grazer.

| Label           | When                                                                 |
| --------------- | -------------------------------------------------------------------- |
| **herd grazer** | a grazer whose Boids keep close together, by today's herding cut-off |
| **darter**      | a grazer the Species Card calls Fast                                 |
| **tank grazer** | a grazer the Species Card calls Large or Tough                       |
| **grazer**      | none of these                                                        |
| **pack hunter** | a hunter, at least 45% of whose kills are pack kills                 |
| **solo hunter** | any other hunter (Claude's call, to match the list)                  |

- **A pack kill** (user) is one made with the hunter's pack about it, whoever was Biting: at least two of the Species, the killer included, within 25 units of the prey when it dies. **Swallows count by the same rule.** Over whole runs, 23 of 25 pack Species passed 45%, against 2 of 25 plain hunters.
- **Darter and tank need no cut-offs of their own** (Claude's call): they use the line at which a bar already earns its word on the card, 12.5 on the 0–20 scale, where a plain Boid is 10. So the label and the card always agree. A Species that is both takes the one whose bar is higher, and darter on a tie.
- **Herding comes first** (Claude's call), because evolution works against it, so a grazer that keeps it has settled into it. A tough herd is then a herd grazer and not a tank.
- "Herding" is dropped from grazers' labels, and the size word from tank grazers, where the role already says it. **"Ambush" and "endurance" go,** since they were read from Cruise speed and Stamina.
- Labels hold near a cut-off as they do today.
- **The label rules don't move in the retune** (Claude's call). A way of life that isn't viable is fixed in the sim, never by loosening its label.

## Approaches

- **Add rules that reward each way of life.** Tried at length, and mostly rejected by the trials below.
- **Feed by size, with drinking** (the earlier draft). Drinkers never lasted beside hunters in more than 2 of 25 Worlds, and needed the most special rules.
- **Fewer, simpler rules.** **Picked (user).** Fix each Boid's kind, give prey a slightly weaker Bite back, stop hunters that have had enough, and take out what does little.

### What the trials showed

Throwaway builds, 10 minutes at 1×. "Still that way" is the viability measure. **No single run tested this whole spec together:** the four Trait cuts in §7 were tried in two groups, and the last column adds only the first three.

| Way of life | Still that way, of 25, before the four cuts | Of 50, with Sight shape, Cruise speed and Stamina cut |
| ----------- | ------------------------------------------- | ----------------------------------------------------- |
| Swallower   | 23                                          | not tested                                            |
| Solo hunter | 22                                          | not tested                                            |
| Tank grazer | 21                                          | not tested                                            |
| Scavenger   | 19                                          | not tested                                            |
| Darter      | 16                                          | not tested                                            |
| Pack hunter | 12, then 10 on new Random Seeds             | 29                                                    |
| Herd grazer | 12, then 8 on new Random Seeds              | 17                                                    |

In ordinary Worlds, those three cuts took Worlds with meat eaters alive from 50 of 50 to 45, and Worlds with three or more kinds of Species from 44 to 40. So trimming has a small cost, which the retune must win back.

**Herds are the weakest.** Crowding costs a grazer eating time (8.5% of its time spent eating with three or more flockmates near, 14% alone) and made it no safer. Herding falls wherever it is left to evolve. Only tough herds last.

**Tried and dropped:**

| Idea                                              | Why                                                              |
| ------------------------------------------------- | ---------------------------------------------------------------- |
| Slipstream; sharing a kill out                    | no more packs or herds                                           |
| Hunters pick one target; herds bunch when alarmed | no more packs; no lasting herds                                  |
| Bites 4 and 10 times weaker                       | no packs, and Herding still fell                                 |
| Nearer Boids pull harder                          | longer Sight became no more worthwhile                           |
| Hungry grazers put Food before the flock          | Herding still fell in 8 of 10 Worlds                             |
| One Bite shared among all it Bites                | no gain for packs or herds over 25 Worlds                        |
| Flockmates Bite back for each other               | herds passed only where the hunters died out, in 15 of 25 Worlds |
| Nearly empty starved Carcasses                    | every meat eater died out                                        |
| Only the chaser Bites                             | emptied whole Worlds                                             |

## Risks

- **Overhunting is reduced, not solved.** Three extreme designed hunters emptied 2 of 75 Worlds, down from 6, and a few other designed Worlds emptied too. No ordinary World did in 10 minutes.
- **These rules haven't been run for 30 minutes.** Earlier versions lost hunters over longer runs.
- **Fewer Traits may mean fewer splits,** since Species split when their Traits drift apart (ADR 0012). The Speciation threshold is part of the retune.

## Constraints

- The core stays pure and deterministic, tested through its seam (ADR 0002). The hot path allocates nothing per tick at about 2,000 Boids. Every number is a tunable.
- **Decisions this reopens,** each with an ADR saying so:
  - **ADR 0001** rejected fixed roles, so that Boids could _learn_ to hunt. A Boid's kind is now fixed, because Diet hardly evolved and the fixed kind replaces several exceptions. Whom it hunts, and every role, still emerges.
  - **ADR 0003:** the Diet curve goes.
  - **ADR 0006:** running out of Energy now drains Health; Health no longer grows in proportion to Mass; a Bite back is weaker than a Bite (deleted in the end, see §2).
  - **ADR 0010:** four Ratings in place of five.
  - **ADR 0013** is superseded: no Feeding style, no drinking.
  - **ADR 0014:** the new labels, and no drinker role.
- ADR 0011 stands: Mouthfuls, Eating Time and Food bands are untouched.
- The same Random Seed gives a different run from before; that is expected.
- **Glossary first.** Gone: Feeding style, Drinking, Hunger threshold, Sight shape, Cruise speed as a Trait, the Stamina Rating. Changed: Diet, Herbivore / Carnivore, Bite, Swallowing, Health, Death, Carcass, Power, Player, Niche, Hunger. Added: pack kill, darter, herd grazer, tank grazer, solo hunter. "Plant eater" and "meat eater" in this spec are the Glossary's herbivore and carnivore.

## Order of work

1. **Measure:** the viability test, the 30-minute run and the new reports in the harness. They read today's labels at first.
2. **Take away,** one task each: drinking and Feeding style; Diet as a Trait; Sight shape, Cruise speed, Stamina and the Player Attitude.
3. **Rules,** one task each: the Bite back and the size fade; enough is enough, with the Hunger threshold going; starving; Health, meat and fading.
4. **Labels:** pack kills, the grazer labels, solo hunter, and the Balance Bar's change.
5. **The retune, last and once,** against the three gated measures. Its first targets are herd grazers, packs in Archipelago (0 of 5: they turn into swallowers), and meat eaters' survival after the Trait cuts.

**What the retune may move** (Claude's call):

- **Freely:** the numbers in §5 and §6, the Bite back share (between 0.5 and 1), the ratios of the size fade, the fixed Cruise speeds, Food's amounts and the Speciation threshold.
- **Within 30 to 60 seconds:** the Carcass fading default, which the user asked to shorten.
- **Not at all:** the kinds, the list of Traits, the label rules, the pack kill rule, the Swallow ratio and the viability targets. If these look wrong, bring the user the choice.

It goes up as one PR.

## Left to the builder

- The shape of the smooth step, and where the per-Boid record of burnt Health lives.
- The designs of the seven Species, at about a plain Boid's Power, kept with the harness and not in the game. The herd grazer is the tough one: a little bigger than a plain grazer, with more Toughness and Bite.
- How the Species Card, its bars and the Species Edit show a fixed kind and the Traits that are left.
- How long runs are split across processes, so the harness finishes in reasonable time.
