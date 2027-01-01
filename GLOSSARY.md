# Flockr

An interactive 2D sandbox of flocking **Boids** whose behaviour evolves on its own while the user watches and meddles. There are no goals, scores or fail states: the point is to be fun to watch and to mess with.

## Language

### The world

**Sandbox**:
The whole interactive experience: a **World** the user can watch, alter and steer, with no objectives.
_Avoid_: Game, level, scenario

**World**:
The bounded 2D space that everything lives in. Its edges are **Walls** by default, or wrap around when wrapping is switched on.
_Avoid_: Map, arena, canvas

**Wall**:
An edge of the **World** that **Boids** cannot pass, and that acts like an **Obstacle**.

**Obstacle**:
A solid shape, placed by the user or laid out by a **Landscape**, that **Boids** steer around and cannot pass through.
_Avoid_: Rock, barrier

**Blob**:
A shape made of one or more overlapping discs that act as one, whose area counts each overlap once. It is the shape of a **Food Patch** and of a **Thicket**, so either can take any shape.
_Avoid_: Disc union

**Ridge**:
A winding chain of overlapping **Obstacles** that a **Landscape** raises from one **Wall** to the opposite one, broken by gaps that Boids pass through. Canyons' Ridges divide the **World** into **Valleys**, each with **Food** down its middle, linked only through the gaps: choke points where carnivores can wait for herbivores moving between Valleys. A Ridge never seals a Valley off.

**Valley**:
The open ground between two neighbouring **Ridges**, or between a Ridge and the **Wall** beyond it. In Canyons each Valley grows one **Food Patch** down its middle, so herbivores grazing from one Valley to the next must pass through a Ridge's gaps.

**River**:
A long, winding chain of **Food Patches** that a **Landscape** lays across the **World**, from near one **Wall** to near the opposite one. Each Patch is a stretch of the River, with open ground between it and the next. Riverlands' River swells and narrows along its length. One stretch, shorter than the rest, grows crumbs and the others grow bushes, so herds move along it from stretch to stretch. **Banks** line it.

**Bank**:
A strip of **Thicket** that lines a **River**, reaching over its edge so that **Food** grows in it. Open ground between Banks lets Boids reach the River without entering Thicket. A Bank never reaches over the River's middle, and it stops at the open ground between stretches.

**Tick**:
One fixed-length step of the **World's** simulation. All time inside the World is counted in Ticks; speeding up or slowing down time changes how many Ticks run per second, never what a Tick does.
_Avoid_: Frame, turn, step

**Phase**:
One named part of a **Tick**: sensing and moving; eating; **Bites** and the kills they make; **Digestion**, spending and starving; and **Reproduction** and **Food** regrowth. Every Tick runs its Phases in that order, and each runs its own mechanics in a fixed order and keeps its own **Tallies**, so a new mechanic joins the Phase whose order it must keep.

**Random Seed**:
The number a **World's** random generator starts from. The same Random Seed and the same user actions replay the same World exactly. It is unrelated to a **Species'** **Seed**.
_Avoid_: Seed (that means a starting **Genome**)

**Landscape**:
A named recipe that lays out a **World** from its **Random Seed**: its **Food Patches**, **Obstacles**, **Thicket** and **Line-up** of starting **Species**, each Species starting with its share of the **Boids** the **Food Budget** feeds. The same Landscape and Random Seed lay out the same World, so the two replay it, layout and all. Classic, the first, lays out the same World whatever the Random Seed, which only scatters its Boids and draws their starting **Spread**.
_Avoid_: Map, scenario, level

**Line-up**:
The **Species** a **Landscape** starts a **World** with: one from each **Plain Seed**, a herbivore and a carnivore. Classic's names are fixed as Skimmer and Quill; every other Landscape draws its two names and colours from a fixed palette by its **Random Seed**, without repeats. Landscapes differ in terrain only. Drawing it never moves the Landscape's layout.
_Avoid_: Roster

**Plain Seed**:
One of the two **Seeds** every **Landscape** starts its **World** from: the plain herbivore, which is the default Seed, and the plain carnivore, the same build living on meat. The herbivore has every **Rating** at 10, so a **Power** of 100, every **Size band** and the **Diet** **Attitude** at ignore, and a **Herding** of 1. The carnivore is that build except for what it needs to hunt: it chases the smaller and about-its-size bands, ignores larger Boids, is a carnivore by **Diet**, and tilts towards **Bite**, paid for by a lower Rating elsewhere so that its Power stays within 95 to 105. Neither leans towards a **Niche**, so every Niche a World ends with has come from evolution and **Speciation**. A **Newcomer's** Seed is drawn near the Plain Seed of its kind.

**Food Budget**:
The **Food** **Energy** that every **Landscape's** **Food Patches** regrow per **Tick** between them at a regrowth rate of 1, within a tenth either way: what Classic's regrow. Landscapes differ in where that Food grows and how rich it is, not in how much, so a regrowth rate feeds about as many **Boids** whichever Landscape laid the World out, and a Landscape's starting **Boids** follow from the share of the budget it regrows.

### Creatures

**Boid**:
A single autonomous creature in the **World**. It belongs to exactly one **Species**.
_Avoid_: Agent, bird, particle, entity

**Species**:
A named, coloured group of **Boids** that recognise one another as their own kind. They recognise no other Species as such, not even one they split from: how Species treat each other emerges from **Cues**. A Species is either **Spawned** from a **Seed** or founded by **Speciation**. A Boid's Species is its parent's, and changes only at a split.
_Avoid_: Type, team, faction, class

**Herbivore** / **Carnivore**:
The two kinds of **Boid**, set by its **Diet** for good. A herbivore eats **Food**, and never chases another Boid, starts a fight or swallows: it flees or ignores other Boids, and Bites back. A carnivore eats **Carcasses**, Bites and swallows, and eats no Food. A **Species** is one or the other by its **Seed**, and so are all its **Boids**. Unlike **Predator** and **Prey**, they are not read from behaviour. The **World** tells the two apart for a **Landscape's** starting counts and **Line-up**, which takes one Species from each **Plain Seed**, and the kind of a **Newcomer**, whose Seed is drawn near the Plain Seed of that kind.

**Predator** / **Prey**:
Descriptive roles for **Species** whose observed behaviour amounts to one hunting the other. They are labels read from behaviour, not kinds of **Boid**, and not stored anywhere.

**Scavenger**:
A descriptive role, like **Predator**, for a **Species** whose **Boids** chase **Carcasses** and get their **Energy** from them: a carnivore **Species** with a positive **Attitude** towards Carcasses. A label read from behaviour, not stored anywhere.

**Sight**:
What a **Boid** can perceive: everything within a range and a forward-facing cone. Anything outside it, including behind the Boid, goes unnoticed. The cone is as wide for every Boid, two thirds of the way round. The Boid's Sight **Rating** sets the area Sight covers, and so its range, which is derived from the Rating and not a **Trait**. **Thicket** halves the range of a Boid inside it.
_Avoid_: Perception, vision, FOV

**Appearance**:
How a **Boid** looks, derived entirely from its **Genome**: herbivores round and friendly, carnivores and scavengers sharp and mean-looking. Every **Cue** another Boid reacts to is visible in its Appearance.
_Avoid_: Skin, sprite, look

**Flocking Rule**:
One of the steering tendencies that make up a **Boid's** behaviour towards its own **Species**: separation, cohesion and alignment. Separation is a law every Boid follows at one fixed weight, so it is not a **Trait**. Cohesion and alignment are both set by one Trait, **Herding**: steering towards the Species' Boids in **Sight** and matching their heading, or, when Herding is negative, steering away from them.
_Avoid_: Force, behaviour

**Food**:
A stationary, non-**Boid** resource that regrows over time in **Food Patches** and is eaten for **Energy**. Each Food grows holding the **Food Richness** of its Patch. A Boid eats the Food it touches in **Mouthfuls** when its **Food bands'** blended Attitude towards that Food is to chase, and all it eats goes into its **Gut**. Only a herbivore eats Food: a carnivore's Attitudes towards it are held at ignore. A Food holds its Energy until it has all been eaten, so it can feed several Mouthfuls and several Boids, who share what is left in proportion to their Mouthfuls.
_Avoid_: Plants, resources, pellets

**Food Patch**:
A region of the **World** where **Food** regrows, at the **Environment's** regrowth rate, up to a cap set by its area. A Patch can be any **Blob**: one or more overlapping discs that act as a single Patch, with one Food Richness. Food grows anywhere inside it, but never inside an **Obstacle**. Both its regrowth and its cap are counted in **Energy**, not Food, so the Energy it regrows per **Tick** depends on its area and the regrowth rate alone, and a partly eaten Food holds back only the Energy left in it. Its **Food Richness** sets how that Energy is parcelled into Food. The user can paint and erase them, choosing the Food Richness of each: the brush paints one disc a dab, and erasing removes every Patch it touches, whole, but never **Fertile Ground**.

**Food Richness**:
The **Energy** each **Food** of a **Food Patch** grows with. A rich Patch grows a few big Food, "bushes" that many **Boids** can take **Mouthfuls** of and a big Boid can stand at; a poor one grows many small Food that a small Boid takes in a **Mouthful** or two, which reward fast searchers when the Patches are scattered. Rich Food is drawn bigger.
_Avoid_: Food value, quality, density

**Thicket**:
Dense ground, laid out by a **Landscape** or painted by the user, of any **Blob** shape, as a **Food Patch** is. It slows the **Boids** inside it more the more **Mass** they have, so a small Boid slips through where a big one bogs down: a heavy Boid loses more than half its speed, the lightest hardly any. It changes only how far a Boid moves; its **Upkeep** and its **Turning Circle** stay those of its full speed. It also halves the **Sight** range of a Boid inside it, though not its cone, so Thicket is a trade-off rather than a refuge: a small Boid can slip away from a big hunter in it but can't see what's coming, and a hunter lurking in it is half-blind too. Boids outside still see a Boid inside it as ever, unlike **Shelter**, which hides them. The Sight a Boid pays for stays its whole range. **Food Patches** may overlap it, and **Food** grows in it as in open ground. It acts only on Boids: the **Player** moves through it unhindered. The brush paints one disc a dab, and erasing removes every Thicket it touches, whole. It is drawn as overgrown grass, tall blades crowding up from tufts in its **Landscape's** **Palette** that its **Random Seed** lays out, darker than the **Turf** it may grow over and beneath the Boids, so they stay in sight.
_Avoid_: Mud, terrain, swamp

**Hazard**:
A user-placed zone that drains **Energy** from **Boids** inside it.
_Avoid_: Danger zone, Repeller, trap

**Shelter**:
A user-placed zone that hides the **Boids** inside it from **Sight**, except at very short range.
_Avoid_: Cover, safe zone

**Carcass**:
The remains a **Boid** leaves on **Death**. A dead Boid is worth **Energy** in proportion to its **Mass** (its meat), plus whatever Energy it had left and what was in its **Gut**, less the Energy it got by burning **Health** while **Starving** and hasn't healed back, which is less than its meat even for the heaviest Boid. Every Death but a Swallow leaves its whole worth as a Carcass: a kill is no longer eaten on the killing **Tick**, and its killers, touching it, eat it from the next Tick like any Carcass. (A Boid that was swallowed leaves none.) A Carcass remembers which Species killed it, if any: the one whose **Bites** took the most **Health** on the killing **Tick**. A Carcass fades over time, at the pace the **Environment** sets (45 seconds at normal speed by default), and the Energy it loses by fading is not lost: once it has faded away, it leaves **Fertile Ground** holding all of that Energy where it lay. It is eaten in **Mouthfuls**, like **Food**, and all that is eaten goes into the eater's **Gut**. Only a carnivore eats Carcasses: a herbivore's Attitude towards them is held at ignore. A Boid never eats the Carcass of its own **Species**.
_Avoid_: Corpse, body

**Fertile Ground**:
A small, temporary **Food Patch** of crumbs that a **Carcass** leaves where it lay once it has faded away, growing **Food** that holds exactly the **Energy** the Carcass lost by fading. What was eaten of the Carcass doesn't come back, so a Carcass eaten before it faded leaves none. It grows that Energy at its own pace, whatever the **Environment's** regrowth rate: as fast as an emptied Patch of its area regrows at the usual rate, its area being what holds it when full, so a bigger Carcass leaves wider ground. It goes once all of it has been grown and eaten. Food that can't grow at a point under an **Obstacle** is tried again elsewhere in it, so no Energy is lost or made, unless an Obstacle covers it all over: then what it has still to grow is lost, as a painted Patch's Food is there, and it goes once the Food it grew is eaten. It is a Patch of its own: it never changes or joins a painted Patch, and erasing Patches leaves it alone. It is drawn as **Turf**, as a painted Patch is, fading as it is used up. Since it recycles Energy rather than adding any, it sits outside the **Food Budget**. How fast Carcasses fade is its only dial.
_Avoid_: Compost, decay

### Evolution

**Energy**:
The store a **Boid** lives on, held up to its **Energy Capacity**. Living, moving and healing **Health** spend it (more for a heavier Boid, and moving far more at speed), **Digestion** of what it has eaten gains it, reaching enough for its **Mass** triggers **Reproduction**, and a Boid that runs out of it is **Starving**. A **Bite** never takes it.
_Avoid_: HP, fitness

**Upkeep**:
The **Energy** a **Boid** spends each **Tick** living and moving, before healing. What its Energy can't pay, a **Starving** Boid pays from its **Health**. Living has two parts: one grows as **Mass** to a power below 1, and the other, a share set by the Boid's **Power**, is the same at any Mass; moving grows with Mass and the square of speed. The foraging rates (**Digestion**, **Mouthfuls**, the **Gut** and **Food Richness**) are set as multiples of the Upkeep of a Boid of Mass 1, the default **Seed's** size with no **Toughness** and a Power of 100, so they stay in step however living and moving costs are tuned.
_Avoid_: Drain, metabolism, burn

**Starving**:
How a **Boid** lives once its **Energy** has run out. It pays its **Upkeep** by burning **Health**, at a set Energy for each unit, and can neither sprint nor heal. It is over as soon as the Boid has Energy again, from **Digestion** of what it eats; if its Health reaches 0 first, it dies of starvation (**Death**). The Energy it got by burning Health is gone from what it is worth when it dies, until healing builds that back.
_Avoid_: Famished

**Energy Capacity**:
The most **Energy** a **Boid** can hold, growing with its **Mass** as **Reproduction**'s Energy does, and always above what Reproduction needs. **Digestion** pauses while a Boid is at it, and what it has eaten waits in its **Gut**. Under **Gestation** a Boid with enough Energy to reproduce must wait, and goes on digesting up to its Energy Capacity, so the Capacity binds and a well-fed Boid banks Energy. A bigger Boid holds more Energy, and a full store lasts it longer: the part of living cost that grows with Mass grows as Reproduction's Energy does, but **Power's** share is the same at any size, so it weighs more on a small Boid's store than on a big one's; a **Sated** Boid stops eating because its Gut has no room for a whole **Mouthful**.
_Avoid_: Max energy, reserve, stomach

**Health**:
How much a **Boid** can lose before it dies, to **Bites** or by **Starving**: a pool of its own, beside **Energy**, up to a maximum that grows with its **Mass** and faster than it, so a big Boid is harder to kill for its size, and it is not a **Trait**. Bites take it, and a Boid with no Energy burns it to pay its **Upkeep**, so a Starving Boid is easier to kill. It heals at a rate that grows with Mass but more slowly than it, so a big Boid takes longer still to heal from nothing to whole, paid for from Energy, so a Boid with no Energy to spare can't heal. The user can see it, but it is not a **Cue**.
_Avoid_: HP, hit points, life

**Health fraction**:
How whole a **Boid** is: its **Health** as a part of its maximum, from 0 (dead) to 1 (unhurt), so Boids of different **Mass** compare.
_Avoid_: Health percent, HP bar

**Gut**:
Where everything a **Boid** takes in (**Food**, **Carcasses** and Boids it swallows) goes before it becomes **Energy**. Nothing is lost on the way in. Its capacity is in proportion to the Boid's **Mass**. One rule says what fits: a Boid takes a **Mouthful** or a **Swallow** only when its Gut has room for all of it, and a Boid with no room for a whole Mouthful is **Sated**.
_Avoid_: Stomach, belly, crop

**Gut fill**:
How full a **Boid's** **Gut** is: what it holds as a part of its capacity, from 0 (empty) to 1 (full), so Boids of different **Mass** compare. A **Sated** Boid's Gut fill is near 1, but not always 1: it is Sated once there is no room for a whole **Mouthful**, about a fifth of the Gut at any **Mass**.
_Avoid_: Fullness, satiety

**Digestion**:
The steady turning of what is in a **Boid's** **Gut** into **Energy**, at a rate that grows with **Mass** but more slowly than it, so a bigger Boid digests more per **Tick** but less for its size. A default **Seed's** Boid digests a few times its **Upkeep**, which caps how fast it can gain Energy. It pauses while the Boid is at its **Energy Capacity**, which happens when **Gestation** holds a well-fed Boid back from reproducing.
_Avoid_: Metabolism, absorption

**Mouthful**:
How much a **Boid** takes in one go of a **Food** or a **Carcass**: in proportion to its **Mass**, and no more than what is left. It follows the Gut's one rule for what fits: a Boid starts a Mouthful only when its **Gut** has room for all of it, so a **Sated** Boid stops eating, free to flock or flee, until **Digestion** has made that room. A Boid eats one thing at a time. A **Bite** on a live Boid is not a Mouthful, nor is a **Swallow**.
_Avoid_: Bite (that wounds a live **Boid**), nibble, portion, chunk

**Sated**:
A **Boid** is Sated when its **Gut** has no room for a whole **Mouthful**, whatever it eats, allowing for rounding: it takes no Mouthful until **Digestion** has made room. It is one test, the same for **Food** and **Carcasses**, and the same test as the Gut's one rule for what fits, so a Boid either takes Mouthfuls or is Sated. It reads the Gut alone, whatever filled it: a Gut that **Swallows** have filled leaves a Boid Sated too, even one whose **Attitudes** let it take no Mouthful.
_Avoid_: Full (a Gut with no room at all), satiated

**Eating Time**:
How long a **Mouthful** holds a **Boid** still: a fixed part, the same at any **Mass**, plus a part that grows with Mass but more slowly than the Mouthful does, so a big Boid takes in more per **Tick** of eating but stands still longer. A Mass-1 Boid's whole Eating Time is unchanged by the fixed part, which is taken out of it. The fixed part gives crumbs to small Boids and bushes to big ones. Every Boid takes in several times its **Digestion** while eating, so a meal fills its **Gut** and a sated Boid must stop and digest. A Mouthful cut short by what is left pays the whole fixed part and its share of the rest. A held Boid pays no Energy for moving, and any **Bite** on it ends its Eating Time at once. A **Swallow** sets none: it is eaten on the move.
_Avoid_: Handling time, feeding delay, cooldown

**Genome**:
The full set of **Traits** a **Boid** inherits from its parent, and its **Diet**, which it inherits unchanged.
_Avoid_: DNA, genes, stats

**Trait**:
One heritable value in a **Genome**. It is behavioural (**Herding**, an **Attitude**, or how strongly a **Drive** affects the **Boid**) or physical: a **Rating** (sprint speed, **Sight**, **Bite**, **Toughness**) or size. Behavioural Traits are free: they set which way a Boid steers, not how strong it is. They are **Herding**, the **Attitudes**, the **Alarm response** and the **Confidence response**. A Rating is paid for through **Power**, and **Toughness** and size also add **Mass**, while the speed a Boid moves at also costs **Energy** through moving. Size is outside Power: it is paid for through Mass alone.
_Avoid_: Stat, attribute, parameter

**Rating**:
A physical **Trait** that is strictly better when free, from 0 to 20, each mapped to a physical quantity: sprint speed, **Sight**, **Bite** and **Toughness**. They are four, and each is a fifth of a plain Boid's Power; the last fifth is charged to every Boid alike, for its **Stamina**. A Rating of 10 is a plain **Boid's**, the default **Seed's** value of its quantity. The Genome stores it as a continuous number, and **Mutation**, **Spread** and **Divergence** treat it like any Trait. A Rating is paid for through **Power**.
_Avoid_: Stat, level

**Sprint speed**:
The speed a **Boid** moves at when it sprints, which the sprint **Rating** buys. It is the fastest a Boid goes, and it costs **Energy** through moving as the square of the speed.
_Avoid_: Top speed, max speed

**Cruise speed**:
The speed a **Boid** moves at when it is not sprinting: a share of its **Sprint speed** set by its **Diet**, so it is no **Trait**. A herbivore cruises at nearly its Sprint speed, to find **Food**; a carnivore at little more than half of its own, saving **Energy** for the chase.
_Avoid_: Walking speed

**Stamina**:
A pool each **Boid** carries, the same size for all, so it is no **Trait**. Sprinting drains the pool and cruising refills it, and a **Starving** Boid can't sprint however full its pool is. A Boid whose pool runs dry cruises, a tired Boid, until the pool is back to a share of full, so it does not flicker between the two. Every Boid pays the same share of **Power** for it.
_Avoid_: Fatigue

**Power**:
The sum of the prices of a **Boid's** four **Ratings**, on a rising curve, so each point of a Rating costs more the higher it already is, and a fixed share that every Boid pays alike for its **Stamina**. It is 100 for a plain Boid. It is a soft budget: it costs **Energy**, a share of living **Upkeep** that is absolute **Energy**, the same at any **Mass**, so a small Boid buys no **Rating** cheaper than a big one, and so a Boid with more Power than a plain one pays more than it did and one with less pays less, and **Mutation** pulls it back towards 100. A **Species** gets better at one thing by getting worse at another. Size, **Herding**, the **Attitudes**, the **Alarm response** and the **Confidence response** are outside it: they set which way a Boid steers, or how heavy it is, not how strong.
_Avoid_: Stats, score

**Herding**:
A behavioural **Trait** on a scale from herd through ignore to avoid. Positive steers a **Boid** towards its own **Species** in **Sight** and aligns it with them (the **Flocking Rules** of cohesion and alignment), more the higher it is; negative steers it away from them, with no alignment. It replaces a weight for each of those rules. A plain Boid's Herding is 1.
_Avoid_: Sociability

**Size bands**:
The three **Attitudes** a **Boid** has towards other Boids by their relative size (the Cue): towards Boids smaller than itself, about its size and larger than it, each from chase through ignore to flee. They blend smoothly as the other's size crosses a band's edge, so the Boid's Attitude never jumps. Together with the **Diet** Attitude they make a Boid's Attitude towards another.
_Avoid_: Size classes

**Food bands**:
The two **Attitudes** a **Boid** has towards **Food**, by the Food's **Food Richness** measured in the Boid's own **Mouthfuls** (the **Cue**): towards small Food, whose Food Richness is below about one of its Mouthfuls, and towards rich Food, whose Food Richness is several of its Mouthfuls or more. They blend smoothly between, so the Boid's Attitude never jumps. The same crumb is a full meal to a small Boid and a scrap to a big one, so a **Species** that grows big keeps the bands' meaning.
_Avoid_: Food preference, taste

**Attitude**:
A **Trait** that says how a **Boid** responds to something it can see, on a scale from chase through ignore to flee. Attitudes towards other **Boids** respond to their **Cues**, never to their **Species**. A Boid's Attitude towards another Boid is its **Size bands'** blend plus, when the other is a carnivore, its **Diet** Attitude. A herbivore never chases a Boid: a sum above ignore counts as ignore, so a pull towards one Cue can only weaken its flight from another. A Boid's Attitude towards a Food is its **Food bands'** blend, by the Food's **Food Richness** in its own **Mouthfuls**. An Attitude a Boid's Diet can't use is held at ignore and never mutates: a herbivore's towards **Carcasses**, and a carnivore's **Food bands**. There are also Attitudes towards **Carcasses**, **Thicket**, **Hazards** and **Shelter**. How a Boid responds to the **Player** is no Attitude: every Boid flees it alike. The Attitude towards Thicket steers a Boid outside it by the nearest Thicket it sees, and a Boid inside it by the nearest open ground it sees: one that chases Thicket heads in and keeps away from its edge, one that flees it keeps out and heads for open ground. Every **Seed** starts it at ignore, so evolution discovers whether to seek Thicket out or keep out of it.
_Avoid_: Relationship, disposition, preference

**Cue**:
A visible property of another **Boid** that **Attitudes** respond to. The Cues are relative size, which the **Size bands** respond to, its **Diet** Cue (whether it is a herbivore or a carnivore), and, for **Food**, its **Food Richness** in the Boid's own **Mouthfuls**, which the **Food bands** respond to. Whether it is approaching or retreating, and the size of its group, are not Cues.
_Avoid_: Signal, feature, tag

**Reproduction**:
A **Boid** with enough **Energy**, and past its **Gestation**, splitting off a **Child** whose **Genome** is a copy of its own with **Mutations**, and sharing its Energy with it evenly, so Energy banked during Gestation goes half to the Child. The Energy needed grows with the Boid's **Mass**, but more slowly than it, so small Boids need less Energy to breed but not proportionally less. After it, the parent and the Child each start a Gestation. It happens continuously, with no generations.
_Avoid_: Breeding, spawning

**Gestation**:
The time after **Reproduction** in which a **Boid** cannot reproduce again, for the parent and for its **Child** alike. It grows with the Boid's **Mass**, but more slowly than it. It is no **Trait**: Mass sets it, and a well-fed Boid has the Energy to reproduce again as its Gestation ends. Meanwhile it goes on digesting up to its **Energy Capacity**, so a well-fed Boid banks Energy. A well-fed carnivore has **had enough** and stops hunting, though it still eats what it touches.
_Avoid_: Cooldown, pregnancy

**Child**:
A **Boid** produced by **Reproduction**, born with a **Gestation** of its own to wait. It always belongs to its parent's **Species**; a **Speciation** split moves Boids that already live, not a newborn.
_Avoid_: Offspring

**Diet**:
What a **Boid** lives on: **herbivore** or **carnivore**, with nothing between. It is part of the **Genome** but not a **Trait**: a **Species** takes it from its **Seed**, every **Child** and every Species founded by **Speciation** has its parent's, and it never mutates (ADR 0016). A herbivore eats **Food**; a carnivore eats other **Boids**, as **Carcasses** and by **Swallowing**. Each keeps all the **Energy** of what it eats. It decides whether a Species can become a **Predator**, and it is visible to other Boids as a **Cue**. Which Boids a carnivore hunts, and how, still evolves. Once every carnivore is **Extinct** none can evolve again, but the user can Spawn more.
_Avoid_: Food type, carnivory

**Swallowing**:
A carnivore whose **Attitude** towards **Carcasses** is to chase taking another **Boid** whole into its **Gut**, by touch: a Boid of another **Species** whose **Mass** is at most a set share of its own goes in, one such taking being a **Swallow**. There is no fight, no **Bite** back and no chase needed, and no **Attitude** towards the smaller Boid is read. The swallowed Boid's whole worth (its meat, its **Energy** and its **Gut**) goes into the swallower's Gut, only if the Gut has room for all of it, and the swallowed Boid dies, leaving no **Carcass**. A Boid in **Eating Time** swallows nothing, and swallows at most one Boid a **Tick**. The heavier swallower gets a Boid two touch. Swallowing is settled before **Bites**, so a swallowed Boid never Bites back, and it sets no **Eating Time**. Flockmates that saw it are alarmed as if it had been Bitten to Death.
_Avoid_: Engulfing, gulping

**Pack kill**:
A kill made with the killer's pack about it, whoever was **Biting**: at least two **Boids** of its **Species**, the killer among them, within 25 World units of the prey when it dies, across a wrapping edge too. A **Swallow** counts by the same rule. Which Species made a kill is decided apart from it. It is what the **Tallies** count and a pack hunter's **Niche** is read from.
_Avoid_: Group kill, shared kill, assist

**Bite**:
The act of touching another **Boid** to wound it. A Bite takes **Health** and moves no **Energy**, and **Toughness** cuts it first. It is also a **Rating**: the Boid's Bite Rating sets how much one Bite does to a Boid with no Toughness, and is paid for through **Power**, not a cost of its own. When two Boids of different **Species** touch and either is hunting the other, both Bite. A Boid hunts one it has an **Attitude** to chase, which only a carnivore can, until it has **had enough**. One that is hunting Bites in full; one that isn't Bites back, at a set share of its strength. Either way a Bite fades as the biter's **Mass** outgrows its target's, to nothing on a Boid far smaller than itself, and a Bite faded to nothing is not made. Bites from several Boids add up, and a Bite on an eating Boid ends its **Eating Time**, however little it takes. A Boid never Bites its own **Species**. A kill is never eaten on the **Tick** it is made: a Boid its Bites kill leaves a **Carcass**, with no sharing of a kill by Bites.
_Avoid_: Attack, damage, hit

**Toughness**:
A **Rating** that reduces the **Health** each **Bite** on a **Boid** takes, every Bite by the same fraction: more Toughness always helps, with diminishing returns, and never makes a Boid immune. So a pack can still kill a tough Boid, if it is big enough for its Health. It is paid for twice: through **Power**, like every Rating, and through **Mass**, since Toughness adds Mass, so it costs agility and **Energy** and raises the Boid's maximum Health too.
_Avoid_: Armour, defence

**Mass**:
How heavy a **Boid** is, derived from its size and increased by its **Toughness**. It is not a **Trait**: it sets the Boid's **Turning Circle** (with the speed it moves at), what moving costs through the square of that speed, what living costs in **Energy** (the part **Power** sets excepted), how much Energy **Reproduction** needs (growing more slowly than Mass), its **Energy Capacity**, the size of its **Gut** and how fast its **Digestion** runs, its **Mouthful** and **Eating Time**, its maximum **Health** (which grows faster than Mass) and how fast it heals, the Energy it is worth when it dies, and its **Gestation**.
_Avoid_: Weight, bulk

**Turning Circle**:
How widely a **Boid** has to turn, widening as the speed it is actually moving at and its **Mass** grow, so a cruising Boid turns tighter than a sprinting one. It is derived, not a **Trait**, so a slow, light Boid can escape a faster, heavier one by turning away.
_Avoid_: Agility, turn rate, turning radius

**Drive**:
A transient value that changes how a **Boid** acts on its **Attitudes**. The Drives are **Hunger**, **Alarm** and **Confidence**, all built. **Alarm** and **Confidence** scale how strongly it steers, and change steering and sprinting only: what a Boid **Bites** or eats when it touches something still follows the sign of its Attitude. How much each of the two acts on a Boid is a behavioural **Trait**: the **Alarm response** and the **Confidence response**. **Hunger** scales nothing and has no Trait: at 0 a carnivore has **had enough**.
_Avoid_: Mood, state, emotion

**Hunger**:
The **Drive** that rises as a **Boid's** **Energy** plus the Energy in its **Gut** falls below what **Reproduction** needs: 0 at that, 1 with none. It scales no pull: at 0 a carnivore has **had enough** and stops hunting, and a herbivore goes on looking for **Food** however little it hungers.

**Had enough**:
A carnivore has had enough when it is **Sated** or its **Hunger** is 0: its **Gut** has no room for a whole **Mouthful**, or its **Energy** and Gut together hold what **Reproduction** needs. It then chases no **Boid** and no **Carcass**, and its touch starts no fight, though it still **Bites** back. It still eats a Carcass or **Swallows** a Boid it touches, when its Gut has room, and it flees, flocks and minds the **Thicket** and the **Player** as before. A herbivore has no such limit.

**Alarm**:
The **Drive** from 0 to 1 that fades by a half-life. It rises to full when a **Boid** sees a Boid of its own **Species** **Bitten**, and to a share of a fleeing flockmate's Alarm, so a stampede spreads through a flock and then dies out instead of feeding itself. A Boid counts as fleeing while a flee **Attitude** towards another Boid makes it sprint, or its Alarm does. The **Alarm response** sets how strongly Alarm acts on it.
_Avoid_: Panic, fear

**Confidence**:
The **Drive** that rises with the number of Boids of its own **Species** in a **Boid's** **Sight**: 0 alone, approaching 1 in a crowd. It no longer falls with the size of the group the Boid faces; that comes through the size bands and **Alarm**. The **Confidence response** sets how it moves a Boid's whole **Attitude** towards Boids about its size or larger, so a lone Boid chases them less and flees them more, and one in a crowd the reverse.
_Avoid_: Courage, morale

**Alarm response**:
A behavioural **Trait**, outside **Power**, from 0 up, saying how much **Alarm** strengthens a **Boid's** flee **Attitudes** towards other Boids, and whether Alarm above a threshold makes it sprint. At 0 it ignores Alarm.

**Confidence response**:
A behavioural **Trait**, outside **Power**, from 0 up, saying how much **Confidence** moves a **Boid's** **Attitude** towards Boids about its size or larger. At 0 it ignores Confidence.

**Lineage Depth**:
The number of **Reproductions** separating a **Boid** from the **Boid** originally **Spawned**, counted across **Speciation**: Boids keep their count when a split moves them into a new **Species**. It is a per-Boid count, not a global generation clock.
_Avoid_: Generation

**Mutation**:
A small random change to a **Trait** during **Reproduction**. It comes with a pull: after the changes, a **Child's** **Ratings** are scaled together so that its **Power** moves a share of the way back towards 100, keeping what the Boid specialises in and changing only its total. The pull scales with the **Environment's** mutation rate, so at a rate of 0 a Child is an exact copy of its parent. It applies to Children only.

**Divergence**:
The distance between the average **Traits** of a **Species'** two groups, each Trait's difference measured against its full range, weighted towards the Traits that set a way of life: size and **Sprint speed**. It runs from 0 to 1. Because it measures the gap between two groups, not a Boid's distance from an average, a Species whose Boids change together stays one Species. **Diet** adds nothing to it, as a Species' Boids all share one, nor do the **Attitudes** their Diet holds at ignore.
_Avoid_: Drift, genetic distance

**Spread**:
How widely one **Trait** varies among a **Species'** living **Boids**: the standard deviation of their values. It is 0 when they all share one **Genome**. **Spawned** Boids start with some Spread around their Seed, the starting Spread, and **Mutation** and selection change it from there, so it shows a Species diverging inside itself.
_Avoid_: Variance, diversity, range

**Speciation**:
A **Species** splitting in two. Every few seconds each Species with enough **Boids** is divided into its two most distinct groups by **Trait**. The smaller group becomes a new Species there and then, its Boids changing Species and colour so the split is seen, when three tests pass: the **Divergence** between the groups is past the **Environment's** Speciation threshold; the gap test, that along the line joining the groups' averages the gap is a multiple of the **Spread** within the groups, so a single wide peak never splits; and the **Founding minimum**. The larger group stays the Species it was. The new Species takes as its **Seed** the **Genome** of its Boid nearest its group's average, a colour related to its parent Species', a name made of a word for the **Trait** that most set its group apart and its **Species Family's** root Species' name (such as "Swift Skimmer"), and a record of which Species it split from. Speciation is skipped while the **World** has its most living Species, and the **Speciation pause** follows a split.
_Avoid_: Fork, branching, subspecies

**Founding minimum**:
The fewest **Boids** a smaller group may hold to found a **Species** at a split: 10 Boids or 5% of the **Species**, whichever is more.

**Speciation pause**:
The while after a split in which neither the new **Species** nor its parent is checked for **Speciation** again, so one split is not followed at once by another while the two groups are still moving apart.
_Avoid_: Cooldown

**Species Family**:
A **Species** that was created rather than founded, its root Species, together with every Species founded from it by **Speciation**, directly or through others. A founded Species is named after its family's root Species, whatever Species it split from, with a word for the **Trait** that most set its founding group apart from the group that stayed, and which way: "Swift Skimmer" sprints faster, "Plodding Skimmer" slower. A name already taken passes to the Trait that differs next most; when every word is taken the first is numbered ("Swift Skimmer II"), and when no Trait with a word differs the family name is ("Skimmer II"). The name is fixed at founding. The Species list nests each Species under the one it split from within its family.
_Avoid_: Clade, lineage (that is **Lineage Depth**), tree

**Death**:
A **Boid** leaving the **World**, in one of three ways. Of its wounds, when **Bites** bring its **Health** to 0. Of starvation, when a **Starving** Boid burns the last of its Health to pay its **Upkeep**. Or swallowed, when a bigger Boid takes it whole (**Swallowing**), leaving no **Carcass**. Wounds and starvation both end at no Health, and whichever took the last of it is the cause: a Boid that starves has no killer, even if it was Bitten on that **Tick**. (A Boid touching the **Player** in **Hunt** dies too.)

**Extinct**:
The state of a **Species** with no living **Boids**. It stays known, keeping its last **Genome** and its **Seed**, and either can be used to **Spawn** it again.
_Avoid_: Deleted, dead

### The user's influence

**Player**:
The user's presence inside the **World**: a creature that follows the pointer, and that every **Boid** flees when it sees it, all equally, so no **Species** can evolve to like it or to avoid it more. It is in one of two modes, **Scare** or **Hunt**. "The user" means the person; "the Player" means this in-world presence.
_Avoid_: Hand, cursor, god

**Scare**:
The **Player** mode (the default) in which **Boids** react to the Player but none die.

**Hunt**:
The **Player** mode in which **Boids** touching the Player die, applying real selection pressure.

**Spawn**:
Bringing new **Boids** of a **Species** into the **World** other than by **Reproduction**: the user placing them with a **Tool**, or a World starting with them, both those scattered at random and those placed at a given point without a Genome. Each Spawned Boid's **Genome** is its Species' **Seed** with a small random change to every **Trait**, kept within the Trait's bounds, as wide as a couple of **Mutations** at the **Environment's** rate. That gives the Species its starting **Spread**, so that selection has variation to work on from the start. With no Mutation, a Spawned Boid is an exact copy of its Seed. A Boid placed with a given Genome, even one giving only some Traits, keeps it exactly.
_Avoid_: Create, add

**Tool**:
What pressing and dragging on the **World** does, of which the user picks one at a time in the Tools **Panel**, or none: pressing the selected Tool again puts it down, and pressing and dragging on the World then does nothing. The Tools are steering the **Player**, **Spawning** one **Boid** or a brushful, removing Boids, drawing and removing **Obstacles**, painting and erasing **Food Patches**, painting at a chosen **Food Richness**, and painting and erasing **Thicket**. A Tool that works as it is dragged is a brush, and shows its reach as an outline around the pointer.
_Avoid_: pointer mode, cursor mode

**Seed**:
The starting **Genome** given to a **Species** when it is created, from which evolution proceeds.
_Avoid_: Starting stats, preset

**Newcomer**:
A **Species** the user creates in a running **World**, and that Species' **Boids**. Its **Seed** is drawn near the **Plain Seed** of the kind the user picks, herbivore or carnivore, with the starting jitter, and then pulled fully to a **Power** of 100, so it has a random shape of **Ratings** and joins as an equal, with no help beyond that (ADR 0009, ADR 0010).

**Species Edit**:
A deliberate user intervention that overwrites a **Trait** across every member of a **Species**.
_Avoid_: Tweak, override

**Species Code**:
A short, copyable text code that carries everything needed to recreate a varied population of a **Species** in another **World**: its name, colour, **Seed**, deepest **Lineage Depth**, and the average and spread of each **Trait**.
_Avoid_: Export, save file, seed string

**Environment**:
The **World**-wide conditions that shape selection without touching any **Genome**, such as **Food** regrowth rate, how quickly **Carcasses** fade, the **Energy** cost of moving, mutation rate, and the threshold for **Speciation**. Users can adjust them at any time.
_Avoid_: Settings, globals

### Watching

**Food Web**:
The measured picture of where each **Species'** **Energy** has recently come from: **Food**, or the **Carcasses**, kills and **Swallows** of each other Species. **Predator** and **Prey** roles, and **Events** about hunting, are read from it. It is read from the **Tallies** over a recent stretch of **Ticks**. A Species hunts another when at least a twentieth of the Energy it gained in that stretch came from the other's live **Boids**, by kills or **Swallowing**: eating its Carcasses isn't hunting it, nor is killing without eating. A living Species' lists of what it hunts and what hunts it leave out **Extinct** Species.
_Avoid_: Relationships, food chain, interaction matrix

**Niche**:
A descriptive label, like **Predator**, for the way of life a **Species** has settled into: its size, whether it herds and its role, such as "small darter" or "large herding scavenger". The role comes first from what it gained the most **Energy** from lately, as its **Food Web** shows: **Food** makes one of the four grazer roles (**Herd grazer**, **Darter**, **Tank grazer** or grazer), kills a pack hunter when at least 45% were **Pack kills** and a **Solo hunter** otherwise, **Carcasses** a scavenger and **Swallowing** a swallower. A tie between food sources goes to the earlier of these, and there is no role for a mixed eater: its largest source names it. A word its role already says is left out: no grazer's label has "herding", and a tank grazer's has no size. Near a cut-off a label holds: it changes only once the Species is clearly past the cut-off, or another food source clearly leads, so it depends a little on what the Species was before. One **Spawned** again after going **Extinct** starts afresh. Niches are read from outside the **World** by the `story` module, by one set of rules for the UI and the balance harness, and never stored in the World. The two take their readings at different ticks, so a Species near a cut-off can occasionally be labelled differently by each. Two Species fill the same Niche when their labels match.
_Avoid_: archetype

**Herd grazer**:
The **Niche** role of a **Species** living on **Food** whose **Boids** keep close together, by the cut-off at which a Species is herding. It is read before **Darter** and **Tank grazer**, so a tough herd is a herd grazer.
_Avoid_: archetype

**Darter**:
The **Niche** role of a **Species** living on **Food**, not a **Herd grazer**, whose speed is a strength on its **Species Card**: a **Standout**, at the same line. One that could also be a **Tank grazer** takes the role of the higher bar, and darter on a tie.
_Avoid_: archetype

**Tank grazer**:
The **Niche** role of a **Species** living on **Food**, not a **Herd grazer**, whose size or **Toughness** is a strength on its **Species Card**: a **Standout**, at the same line. The higher of the two bars counts against a **Darter's** speed. A Species living on Food that is none of the three is a grazer.
_Avoid_: archetype

**Solo hunter**:
The **Niche** role of a **Species** living on its kills, fewer than 45% of which were **Pack kills**. One with more is a pack hunter.
_Avoid_: archetype

**Way of life**:
One of the seven the balance harness tests, each by a designed **Species**: darter, herd grazer, tank grazer, scavenger, swallower, pack hunter and solo hunter. A **Niche** is what a Species' label says it has settled into; a way of life is a target the **World** has to be able to support.
_Avoid_: archetype

**Viable**:
Said of a **Way of life** that holds up: its designed **Species** takes the place of a starting Species of its kind, with its starting count, and in at least 13 of the 25 Worlds (every **Landscape** on 5 **Random Seeds**), or 12 for herd grazers and pack hunters, its lineage is alive after 10 minutes with one of its Species labelled as that way. A tank grazer also has plain grazers added beside it, at half its count.

**Species Card**:
One **Species** at a glance: its name, **Niche**, population and whether that is growing or shrinking; a word for each of its **Standouts**, or "Unspecialised", over the five bars they are read from; the shares of the **Energy** it gained lately from each food source; and the Species it hunts and is hunted by. An **Extinct** Species shows how it was when it last had **Boids**, and one never **Spawned** shows its **Seed's** bars. Its Advanced part, closed until the user opens it, holds the rest: the average and **Spread** of each **Trait** and **Attitude** beside its Seed, its other averages, and which Species it split from, if any. The Species **Panel** shows the Species Card of the selected Species below the Species list, until its × clears the selection.

**Standout**:
A physical **Trait** of a **Species** that is far enough from a plain **Boid's** to be worth a word, such as "Very fast" or "Fragile": a strength above it, a weakness below it. It is read from five bars, speed (the sprint **Rating**), **Bite**, **Sight**, **Toughness** and size, each the average over the Species' Boids from 0 to 20, where 10 is a plain Boid's. Size is not a Rating, so it is put on that scale for display only, logarithmically each side of 10. The `story` module reads standouts from outside the **World**.

**Population Graph**:
A chart of each **Species'** population over time. A Species' line starts when it was created or founded by **Speciation**, and an **Extinct** Species' line stays, faded.

**Tallies**:
Running counts of what has happened in a **World** since it began: **Reproductions**, **Deaths** by wounds, by starvation and by being swallowed, **Mouthfuls** of each kind and the **Energy** they moved, **Swallows** and the Energy they moved, Boids waiting on **Gestation** with Energy to reproduce, **Bites** and the **Health** they took, and how often the **Turning Circle** cut a turn short or **Energy Capacity** held **Digestion** back, and, for each **Species**, the **Energy** it kept from **Food**, from each other Species' kills and **Carcasses**, and from **Swallowing** them, and the kills it took part in, and which of them were **Pack kills**: the counts the **Food Web** is read from. A Species' Mouthfuls of a Carcass its own Bites made count as eating its kill, not as eating a Carcass. Nothing in the World reads them; the balance harness uses them to check that every mechanism is in play.
_Avoid_: Stats, metrics, telemetry

**In Play**:
Said of a mechanism that acts in the default **World**. The balance harness measures each mechanism's activity, from the **Tallies** and from **Boids** it samples, and flags a measure that stays near zero in every run as a mechanism not in play. One that acts in any run counts as in play: which **Random Seeds** it acts in is chance.

**Runaway Trait**:
A **Trait** whose average among a **Species'** living **Boids** heads for one of its bounds over a balance harness run: it moves a good way towards the bound and ends near it, or is on course to. The harness flags it as a sign of something out of balance; nothing in the **World** reads it.

**Balance Bar**:
What every **Landscape** must pass in the balance harness before it ships. It runs 5 **Random Seeds** for 10 minutes, at the default **Environment** and at half and twice its **Food** regrowth. At the default Environment it asks that no seed falls to 0 **Boids**, that carnivores are alive in at least 4 of the seeds, that at least 3 **Species** in different **Niches**, at least one of them a carnivore's (a Niche whose role isn't one of the four grazer roles), are alive in 4 of them, and that no one set of Niches ends more than 3 of the 5. Across the rates it asks for more Boids the faster Food regrows, and mean Boids at the end under 2,000 at every rate. It asks that several Species survive, not that fixed roles do. It is the behaviour model's success criteria as option C: **Power** within 90 to 110 and no **Runaway Trait** in size or sprint speed are reported, and don't gate. The harness also reports which Families survived each seed, the averages each of their surviving Species ended with (**Sprint speed**, **Mass**, **Diet**, **Thicket** **Attitude** and Power among them), and the deepest fall in each World's Boid count, without judging them, since seeds and Landscapes may end differently. It reports three more without judging them: the mean share of a living carnivore Species' **Energy** that came lately from its largest food source, starvation's share of **Deaths**, and **Pack kills** as a share of all kills.

**Long run**:
The balance harness's 30-minute check: every **Landscape** from its ordinary **Line-up** on 2 **Random Seeds**. It passes when no **World** falls to 0 **Boids** at any reading, and reports how many living **Species** had each **Niche** label at 10 and at 30 minutes.

**Event**:
A notable moment in the **World**: one **Species** starting or stopping hunting or fleeing another, a Species going **Extinct** or being re-**Spawned**, a population boom or crash, or a user intervention such as a **Species Edit** or **Environment** change.

**Event Feed**:
The running log of **Events**, so that cause and effect can be read side by side.

**Trails**:
Fading streaks left behind moving **Boids**, which the user can switch on to see where they have been. A way of viewing the **World**, not part of it: switching them changes nothing inside it.
_Avoid_: Tails, motion blur

**Palette**:
The colours a **Landscape's** **World** is drawn in: its **Ground**, **Food Patches**, **Obstacles**, **Thicket** and the rest of its **Decoration**. Each Landscape has its own, in natural colours: warm, earthy Ground as deep as Canyons' dusty clay earth, **Food Patches** a soft, muted green against it, Obstacles of weathered grey stone, warmed a little where it suits, and overgrown, green-gold Thicket, all muted and dark enough that **Boids**, **Food** and **Carcasses** stay the clearest things on screen. A way of viewing the World, not part of it. It is unrelated to the fixed names and colours a **Line-up** draws its **Species** from.

**Ground**:
The floor of the **World**, drawn beneath everything else in an earthy colour of its **Landscape's** **Palette**, with a faint, uneven texture that its **Random Seed** lays out, so the same World always looks the same. A way of viewing the World, not part of it: nothing in the World reacts to it. Outside the World the screen is plain and darker.

**Speck**:
A pebble or grass tuft lying on the **Ground**, drawn in its **Landscape's** **Palette**. Specks gather in loose clumps with bare Ground between, laid out by the **Random Seed** so the same World always has the same ones, and never lie on an **Obstacle**: one put down hides the Specks under it, and one taken away shows them again, while the rest stay where they were. A way of viewing the **World**, not part of it: nothing in the World reacts to them, and **Food Patches** and everything else are drawn over them.
_Avoid_: debris

**Turf**:
The grown-over ground a **Food Patch** is drawn as: mottled growth in its **Landscape's** **Palette**, tinted from a sparse, dry olive for the poorest **Food Richness** to a lush green for the richest, so rich and poor Patches read apart. One grain runs under every Patch, so where Patches overlap no seam shows. **Fertile Ground** is drawn as Turf too, fading into the Ground as it is used up, with a faint, darker rim. It is not the **Ground** it lies on. A way of viewing the **World**, not part of it.
_Avoid_: Food ground

**Decoration**:
Everything the **World** is drawn with that only makes its **Landscape** look its own: the **Ground** and its **Specks**, the **Turf** of **Food Patches**, the shading of **Obstacles** and the shadows they cast, and **Thicket's** overgrown grass. It is drawn in the Landscape's **Palette** and laid out by the World's **Random Seed** alone, so the same World always looks the same, and it lies beneath **Food**, **Carcasses** and **Boids**, so they stay the clearest things on screen. A way of viewing the World, not part of it: nothing in the World reacts to it.

### On screen

**Panel**:
A box of the user interface that sits over the **World**: the **Tools**, the **Environment**, the Species Panel (the Species list, with a form for creating a new **Species**, above the **Species Card** of the selected one) and the **Population Graph**. Each has a slim title bar, made from its heading, that collapses it to just that bar and expands it again, and by which it is dragged. The **Toolbar** is not a Panel.
_Avoid_: window, pane, widget, popup

**Toolbar**:
The strip of buttons fixed at the top left of the page: time speed, the **World's** edges, **Trails**, New World with the **Landscape** it lays out (the one the page's URL named, or Random, until the user picks another; New World never changes it, so Random picks afresh each time), Reset layout, and last the **Frame rate**. It never collapses, and wraps onto more lines when the page is narrow.
_Avoid_: menu bar, control panel

**Frame rate**:
How many display frames the page draws per second, read over about the last second and shown, small, at the end of the **Toolbar**. It tells how smoothly the page runs on the user's machine, not anything about the **World**: the World runs the same **Ticks** a second whatever it reads, running several Ticks between display frames when they come slowly.

**Dock**:
One of two columns of **Panels** that sit over the **World** below the **Toolbar**: the **Left Dock** (by default the **Tools**, then the **Environment**) and the **Right Dock** (by default the **Population Graph**, then the Species Panel). By convention the Left Dock holds the controls the user steers the World with, and the Right Dock what tells them about its **Species**, so a new Panel starts in the Dock its kind belongs to. A Dock's Panels never overlap, and a Dock taller than the page scrolls as a whole. A Panel dragged by its title bar and dropped on a Dock's **Drop area** is Docked there, at the **Drop line**, whichever Dock it came from or if it was **Floating**. Between and beside its Panels the pointer reaches the **World**, so the **Tools** work there.
_Avoid_: sidebar, drawer, tray

**Docked**:
Said of a **Panel** that sits in a **Dock**, in its place in the Dock's order.
_Avoid_: pinned, attached

**Floating**:
Said of a **Panel** taken out of its **Dock**, by dragging its title bar or pressing its float button, that sits wherever the user puts it over the **World**. Floating Panels may overlap each other and **Docked** Panels; which is in front follows the **Stacking order**. A Floating Panel is kept fully on the page, scrolling its content below its title bar when taller than it, and its dock button returns it to the place it last had in a Dock.
_Avoid_: undocked, detached

**Drop area**:
The part of the page over which a dragged **Panel** lands in a **Dock**: the Dock itself, reaching a little past its foot and out from the page's edge, so that a short or empty Dock is still easy to drop on.
_Avoid_: drop zone

**Drop line**:
The line across a **Dock** that shows, while a **Panel** is dragged over its **Drop area**, the spot among the Dock's Panels where the Panel will be **Docked** if dropped. A Panel dropped where no Drop line shows stays **Floating** where it was dropped.
_Avoid_: drop indicator, insertion marker

**Stacking order**:
The order of the **Panels** from back to front, which decides which is drawn in front where they overlap, as a **Floating** Panel may over another or over a **Docked** one. Pressing a Panel, Docked or Floating, brings it to the front.
_Avoid_: z-order

**Layout**:
How the **Panels** are arranged over the **World**: each **Dock's** Panels in order, where each **Floating** Panel sits, the **Stacking order**, and which Panels are collapsed. The browser remembers it between visits; a part it cannot read back falls back to the default Layout, and Reset layout on the **Toolbar** restores the default Layout whole: every Panel **Docked** in its default place, and none collapsed. It is the user interface's alone, never part of the **World**, and unrelated to how a **Landscape** lays out a World.
