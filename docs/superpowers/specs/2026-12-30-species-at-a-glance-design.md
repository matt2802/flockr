# Species at a glance

The first of three storytelling specs (#111). The others, each with its own spec and PR, are **the Boid card** (click a Boid) and **Records and the Food Web**. Branch `feat/species-at-a-glance`.

Marked **(user)**: decided by the user. Marked **(Claude's call)**: proposed by Claude, open to correction. Unmarked detail is left to the builder (last section).

## Intent

The Species Card is "quite ugly and dry" (user): a table of every Trait that says nothing of what a Species eats or what hunts it. The user wants to understand a Species within a few seconds: its Niche, what it has specialised in, what it eats, and whether anything hunts it. The model is Football Manager: "I can see this species has good speed and bite. This one is big and tough, at a glance" (user).

Niches are read only by the balance harness, at the end of a run. They need to be read live, by the same rules, so that the user can later balance the World on what the UI shows (user).

## Success

- Someone who selects a Species can say within a few seconds what it eats, what it is good and bad at, and what hunts it, without opening Advanced.
- Every Species with Boids always has a label (user).
- The label on screen and the label in the harness come from one set of rules.
- A family's Species can be told apart by name.

## Goals, non-goals, anti-goals

- **Goals:** a `story` module that reads Niches and the rest from snapshots; new label rules; a new Species Card; distinctive names; a trimmed hover overlay.
- **Non-goals:** clicking a Boid; Records; the Food Web diagram; an Event Feed; Species customisation (#110); any change to how Boids behave, or to a balance tunable.
- **Anti-goals:**
  - two sets of label rules that can disagree;
  - a World that knows its own Niches (the Glossary: never stored in the World);
  - a card so full that it has to be studied;
  - labels that rarely happen, or that very different Species share (user).

## Constraints

- The core stays pure and deterministic (ADR 0002), and never imports `story`.
- **The same Random Seed gives the same run as before this work.** Only Species' names change, and choosing one draws nothing from the World's random generator.
- Glossary terms come first. "Stat" is an Avoid word for a Rating.

## Approaches

Where a Species' label is worked out:

- **1. A `story` module that the UI and the harness share. Picked (user).** It reads snapshots from outside the World. It costs a fourth module beside core, renderer and ui.
- **2. Inside the World.** Every snapshot would carry its labels. This breaks "never stored in the World" and adds work to the sim that no Boid uses.
- **3. In the UI only.** The quickest, but the harness would keep its own rules, so the two could disagree.

How the card shows strengths (user, from mockups): **bars around a plain Boid**, with **words** above them. An attribute grid and a radar outline were the other two. The words come from the radar version.

## The design

### 1. The `story` module

- `src/story/`, with one public entry point. It imports only from `core`'s entry point. `ui` and the harness import it; `core` and `renderer` don't. The ESLint module rules and `docs/coding-standards.md` change to match.
- It is pure, as the core is: a function of the snapshots it has been given, with time in ticks.
- It holds a **tracker** for one World. The tracker is given snapshots, takes a reading when one is due, and answers, for any Species: its Niche, food shares, what it hunts, what hunts it, its standouts and its trend.
- **The window** stays at 7,200 ticks, two minutes at normal speed. In a younger World it reaches back to the start.
- **A reading is due every 300 ticks** (Claude's call), five seconds at normal speed, and at once for a living Species that had no Boids at the latest one. At faster speeds the UI may hand snapshots over further apart; the tracker takes the ones it gets.
- **Cost:** a reading must cause no visible hitch at 2,000 Boids. The aim is under 4 ms (Claude's call). `closenessOf` compares every pair of Boids today, so it needs a faster method that gives the same answers.
- `scripts/niches.ts` moves here. The harness feeds the same tracker as it runs, in place of its own window and closeness sums.
- The UI keeps one tracker per World, fed from the snapshots its Panels already refresh from. New World starts a new one.

### 2. Niche labels

- **The food source a Species gained the most Energy from in the window decides its role** (user):

  | Largest source | Role                                                                                               |
  | -------------- | -------------------------------------------------------------------------------------------------- |
  | Food           | grazer                                                                                             |
  | kills          | hunter, or pack hunter when at least half its kills were made with others of its Species, as today |
  | Carcasses      | scavenger                                                                                          |
  | Swallowing     | swallower                                                                                          |
  | Drinking       | drinker                                                                                            |

  Ties go to the earlier row.

- **"Omnivore" goes** (Claude's call): a largest source always exists, and the card's food bar shows a mix. `specialistShare`, `swallowerShare` and `drinkerShare` go with it.
- **Size and herding words stay,** with today's cut-offs.
- **Movement words** apply to hunters, pack hunters, swallowers and drinkers (Claude's call). A drinker could carry one before, as a "drinker hunter". The word "ambusher" becomes "ambush" in a label, so it reads "large ambush hunter".
- **A Species that has eaten nothing in the window:**
  - if it has been read before, it keeps its last Niche;
  - otherwise its label is a guess from its average Diet, "likely grazer" or "likely meat eater" (Claude's call), split where the Glossary splits Herbivore and Carnivore. The harness counts a guess as no Niche, as today.
- **An Extinct Species** keeps the last reading made while it lived.
- **Flicker:** a label holds until its Species is clearly past a cut-off (Claude's call, after measuring: 71 quick flips fell to 1). The harness holds labels by the same rules. It reads at different ticks from the UI, so a Species near a cut-off can occasionally be labelled differently.
  - **Size, herding and movement words** change only when the average is more than 10% past the cut-off.
  - **The role's food source** changes only when another source leads the held one by at least 5 percentage points of all the Energy kept.
  - **Hunter and pack hunter** change into each other only when the pack share is 5 points past its cut-off.
  - **A first reading**, and the first after a Species is Spawned again, is judged at the cut-offs themselves.

### 3. The Species Card

```
 ➤  Swift Skimmer                    84
    Pack hunter               ▲ growing

 Very fast · Strong bite · Fragile
 Speed      ·········|█████····      16
 Bite       ·········|████·····      15
 Sight      ········▒|·········       9
 Stamina    ·······▒▒|·········       8
 Toughness  ·····████|·········       5
 Size       ······███|·········       7

 Eats
 ███████████████▓▓▓▓▓▓▓░░░
 ● Kills 61%  ● Carcasses 27%  ● Drinks 12%
 Hunts      ● Stout Marrow
 Hunted by  Nothing

 ▸ Advanced
```

- **Header:** a Boid shape in the Species' colour, drawn larger for larger Species; name; Niche; population; trend. The close button stays.
- **Trend** (Claude's call): growing or shrinking when the population has moved at least 10% in the last 30 seconds at normal speed, otherwise steady. An Extinct Species says "Extinct" in place of population and trend.
- **Six bars, always in this order:** Speed (the sprint Rating), Bite, Sight, Stamina, Toughness, Size. Each is the average over the Species' Boids on the 0–20 scale, shown as a whole number, growing right or left from a plain Boid's 10.
- **Size is not a Rating, so it is converted for display only** (Claude's call): the smallest size a Boid can have is 0, a plain Boid's is 10 and the largest is 20, on a logarithmic scale each side of 10. Twice the size then looks like the same step wherever it starts.
- **Standouts:** a bar at 12.5 or more is lit as a strength, and at 7.5 or less as a weakness; the rest are dimmed (Claude's call). On the Size bar these fall close to the Niche's "large" and "small" cut-offs. A strength and a weakness must differ by more than colour: the side the bar grows to does this.
- **Words:** up to three, for the standouts furthest from 10, strengths first. With none, it says "Unspecialised". The stronger word is used from 16 up and from 4 down (Claude's call):

  | Bar       | Strength    | Strong         | Weakness      | Strong       |
  | --------- | ----------- | -------------- | ------------- | ------------ |
  | Speed     | Fast        | Very fast      | Slow          | Very slow    |
  | Bite      | Strong bite | Ferocious bite | Weak bite     | Feeble bite  |
  | Sight     | Keen-eyed   | Eagle-eyed     | Short-sighted | Nearly blind |
  | Stamina   | Enduring    | Tireless       | Tires quickly | Always tired |
  | Toughness | Tough       | Very tough     | Fragile       | Very fragile |
  | Size      | Large       | Huge           | Small         | Tiny         |

- **Eats:** one bar of the shares of Energy gained in the window: Food, kills, Carcasses, Swallows, drinks. Each source has one colour everywhere. Before a first meal it says "Nothing yet".
- **Hunts and Hunted by** (Claude's call): a Species hunts another when at least 5% of the Energy it gained in the window came from that Species' live Boids, by kills, Swallowing or Drinking. "Hunted by" is the same test the other way round. Each lists up to three, the most Energy first, then "+2 more". Clicking a name selects that Species.
- **Advanced:** closed by default (user). It holds everything today's card shows and this one doesn't, the Trait table and "Split from" included. Whether it is open is Panel state, kept as the user moves between Species.

### 4. Names

- **A founded Species is named with a word for what set it apart, then its family's name** (user): "Swift Skimmer", "Stout Skimmer". The name is given at the split and never changes (user).
- **The word** comes from the Trait that differs most between the new Species' group and the group that stays, in the weighted Trait coordinates the split check already uses. It says which way the Trait differs (Claude's call for the words):

  | Trait               | Higher    | Lower    |
  | ------------------- | --------- | -------- |
  | sprint              | Swift     | Plodding |
  | size                | Great     | Little   |
  | Sight               | Keen-eyed | Dim-eyed |
  | Sight shape         | Wide-eyed | Far-eyed |
  | Bite                | Fierce    | Gentle   |
  | Toughness           | Stout     | Slight   |
  | Stamina             | Tireless  | Weary    |
  | Cruise speed        | Restless  | Lurking  |
  | Hunger threshold    | Patient   | Greedy   |
  | Alarm response      | Skittish  | Calm     |
  | Confidence response | Bold      | Timid    |
  | herding             | Flocking  | Lone     |
  | Diet                | Ravening  | Meadow   |
  | Feeding style       | Savage    | Sipping  |
  | Thicket Attitude    | Hedge     | Plains   |

  The other Attitudes have no word and are passed over.

- **If the name is taken** by any Species in the World, Extinct ones included, the Trait that differs next most gives the word. If every word is taken, a numeral follows the first choice: "Swift Skimmer II".
- **The family's name** is its root Species' name, so a Species the user names "Bob" founds "Swift Bob".
- **Starting Species get creature names in place of colours** (Claude's call), each still paired with a colour: Coral is now Skimmer, Teal Marrow, Blue Quill, Amber Pipit, Violet Thrum, Lime Tansy, Rose Dapple, Sand Wick. None hints at a build, since any family can evolve any way.

### 5. The hover overlay

- Hovering over a Boid today shows its Health bar, Sight cone and Turning Circle. **The Health bar goes** (user), and so does the Turning Circle (Claude's call).
- **The Sight cone should show only on a clicked Boid** (user). Clicking arrives with the Boid card, the next spec, so until then the cone stays on hover (Claude's call); otherwise there would be no way to see it. The next spec moves it to the click and removes hovering.

## The harness and the Balance Bar

- The gate's conditions don't change, but **its Niche count does, because the labels do**. The PR must say so.
- The sim is unchanged, so old and new labels can be compared on the same runs. The baseline is re-run on all 5 Landscapes, Random Seeds 1–5, at 0.5×, 1× and 2× Food regrowth, and written up in `docs/superpowers/baselines/`. It reports:
  - the gate before and after;
  - how many Species got each role. The aim is at least one swallower and one drinker at 1×;
  - **shared labels:** how many pairs of living Species in one run share a label although one of their six bars is at least 5 points apart. Reported, not gated.
- **If a Landscape fails the gate, the builder stops and brings it to the user** (Claude's call). Neither the sim nor the label rules are adjusted to pass.

## Documents

- **ADR 0014:** Niches are read outside the World, by one module that the UI and the harness share.
- **ADR 0009, amended.** It says Classic's names stay fixed as Coral and Blue. They stay fixed, but become Skimmer and Quill (Claude's call): the names change, not the reason for fixing them.
- **Glossary:** new entry **Standout**. Changed: Niche, Species Card, Speciation, Species Family (names), Food Web (who hunts whom), and any example using a colour name.

## Left to the builder

- The tracker's interface and what it keeps between readings.
- The faster closeness method.
- The card's exact spacing and colours, within the sketch above and today's Panel width. Long names must fit the Species list and card.
- How the harness prints the new reports.
- Which existing tests change with the names and labels.
