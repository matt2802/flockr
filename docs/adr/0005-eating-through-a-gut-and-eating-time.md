# Eating goes through a Gut and takes time, both through Mass

Long runs after ADR 0003 showed a "fly" niche taking over. Small, fast herbivores reached every Food first, stripped the Food Patches bare, and then took the steady trickle of regrowth too, because whoever arrived first got it. Touching Food was all it took to eat it, so the only thing that won this scramble was speed: being big bought nothing while foraging, and a grazer was never easier to catch for being busy eating. So we added two more general laws through Mass, in the spirit of ADR 0003, that give size a foraging advantage and make grazers catchable.

**Digestion.** Everything a Boid eats (Food, Carcasses and the Boids it kills) goes into its **Gut** first, not straight into Energy. What goes in is already scaled by the Boid's Diet, so the Gut holds Energy the Boid will get.

- Gut capacity is in proportion to Mass.
- **Digestion** moves Energy from the Gut into the Boid's Energy at a rate in proportion to Mass raised to a power below 1 (about 0.75, like living costs). A bigger Boid digests more per tick, but less in proportion to its size.
- A Boid with a full Gut can't eat: the Food it touches is left for others.
- Digestion pauses while Energy is at Energy Capacity. The Gut then stays full, so a sated Boid stops grazing and nothing it eats is wasted.
- Bites move no Energy (ADR 0006): a biter feeds by eating what it kills, in Mouthfuls that go into its Gut like any other.
- When a Boid dies, what is in its Gut goes into its Carcass, so a full belly makes a richer meal and nothing eaten vanishes with the Boid.

**Eating Time.** Food and Carcasses are eaten in **Mouthfuls**.

- Each Food and Carcass holds its Energy until it has all been eaten, so one can feed several Mouthfuls, and several Boids.
- A Mouthful is in proportion to Mass, and capped by the room in the Gut and by what is left. It goes into the Gut as it is taken.
- Each Mouthful holds the Boid still for an **Eating Time** that grows with Mass, but more slowly than the Mouthful does. So a big Boid takes in more per tick of eating, but stands still longer each time. A fly nibbles quickly, fills its small Gut, and leaves the rest. A Mouthful cut short by the room in the Gut or by what is left holds the Boid for that part of its Eating Time, so the last scrap of a Food, or a nibble into a nearly full Gut, never holds a Boid as long as a whole Mouthful.
- A Boid eats one thing at a time. A held Boid pays no moving cost.
- Any Bite on an eating Boid interrupts it at once, however little Health it takes, so it can flee. The Mouthful it took is already in its Gut.
- When several Boids take Mouthfuls from the same Food or Carcass in one tick and there is not enough left for all of them, what is left is shared in proportion to their Mouthfuls, so the order Boids are visited in never changes who gets what.

Carcasses follow the same law as Food: Carcass Mouthfuls replace draining a Carcass by Biting it. Otherwise eating a Carcass is unchanged: it needs a chasing Attitude towards Carcasses, its Energy is scaled by the carnivore end of the Diet's curve, and a Boid never eats the Carcass of its own Species. Bites on live Boids are not Mouthfuls and never hold the biter. Only a kill does: ADR 0006 has every Boid that Bit on the killing Tick take a first Mouthful of the dead Boid at once, before what is left becomes its Carcass.

**Food Richness.** The laws above are the body half of the foraging trade-off; the terrain half is that **Food Patches** differ in **Food Richness**, the Energy each of their Food holds. A Patch's regrowth and cap are counted in Energy and set by its area alone, so richness only changes how that Energy is parcelled out: a rich Patch grows a few big Food, a poor one many small ones. In a World of identical Patches, cutting a Patch into fragments only adds travel between them, so speed wins. With richness, a rich Food is a "bush" that a big Boid can stand at, taking in more per tick of eating than a small one, while scattered, poor Patches reward the fast searcher that finds each crumb first. Counting Patches in Energy also means a partly eaten Food holds back only the Energy left in it, so nibbling a bush makes room for regrowth as it is eaten.

Like ADR 0003, this refines ADR 0001 and configures no roles. The laws apply to every Boid alike, so whether a small, quick nibbler or a big, slow bulk feeder does better depends on how much Food there is and how many hunters are about.

## Considered Options

- **Eating Time alone**, with eating still going straight into Energy. Rejected: grazers become catchable, but a fly still eats everything it reaches, just in more stops, so it still strips the Patches. And if Eating Time grows with Mass, the fly eats faster than anyone.
- **A Gut alone**, with eating still instant. Rejected: the Gut stops a fly taking more than it can hold, but a grazer is no easier to catch, and a whole Food is either too big for a small Gut, and so uneatable, or wasted. Mouthfuls let a small Boid take part of a Food and leave the rest.
- **A flat cap on intake**, the same most-Energy-per-tick for every Boid. Rejected: one number for everyone, priced on its own, is the flat-cost problem ADR 0003 set out to remove. It gives size no advantage and makes no grazer catchable.
- **A steeper moving cost**, to price the fly out. Rejected: moving already costs Mass × speed². Making speed dearer everywhere punishes hunters and fleeing Prey as much as flies, and does nothing about who reaches Food first.
- **Regrowing a partly eaten Food in place**, so a nibbled bush grows back rather than a new Food growing elsewhere in its Patch. Rejected for now: counting the Patch's Energy gets the same Energy back as fast, keeps Food fixed once grown, and needs no per-Food regrowth.
- **Taking a Mouthful at the end of its Eating Time.** Rejected: a Bite would then cost the eater a Mouthful it had half eaten, and the Food would need to hold Energy reserved for a Boid that might leave. Taking it at the start keeps the Food and Gut simple, and the hold still makes the grazer catchable.

## Consequences

- Size now pays while foraging: a big Boid empties a Food Patch's regrowth faster once it is there, and a sated one stops grazing and leaves Food for others. Speed still decides who gets there first.
- Hunters gain a new tactic: catching grazers while they are held, so a slow hunter can live off a faster grazer.
- The Bite Trait no longer sets how fast a Carcass is eaten; Mass does. Scavengers no longer need a big Bite.
- Digestion and living costs scale alike with Mass, so how much faster Digestion runs than living costs sets how quickly any Boid can gain Energy at all. Balance (Gut capacity, the Digestion coefficient, the Mouthful and Eating Time coefficients) is tuned with the balance harness, as for ADR 0003.
- A Boid's Energy now lags behind what it eats, so Hunger and Reproduction respond to eating only as fast as Digestion allows.
