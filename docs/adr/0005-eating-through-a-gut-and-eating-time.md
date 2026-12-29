# Eating goes through a Gut and takes time, both through Mass

Long runs after ADR 0003 showed a "fly" niche taking over. Small, fast herbivores reached every Food first, stripped the Food Patches bare, and then took the steady trickle of regrowth too, because whoever arrived first got it. Touching Food was all it took to eat it, so the only thing that won this scramble was speed: being big bought nothing while foraging, and a grazer was never easier to catch for being busy eating. So we added two more general laws through Mass, in the spirit of ADR 0003, that give size a foraging advantage and make grazers catchable.

**Digestion.** Everything a Boid eats (Food, Carcasses and the Boids it kills) goes into its **Gut** first, not straight into Energy. What goes in is already scaled by the Boid's Diet, so the Gut holds Energy the Boid will get.

- Gut capacity is in proportion to Mass.
- **Digestion** moves Energy from the Gut into the Boid's Energy at a rate in proportion to Mass raised to a power below 1 (about 0.75, like living costs). A bigger Boid digests more per tick, but less in proportion to its size.
- A Boid starts a Mouthful only when its Gut has room for a whole one (added in #33). A sated Boid stops eating and is free to flock or flee until Digestion has made room for a whole Mouthful again, and the Food it touches meanwhile is left for others.
- Digestion pauses while Energy is at Energy Capacity. The Gut then stays full, and nothing the Boid eats is wasted. In play this rarely happens, since a Boid reproduces at its Reproduction threshold, below its capacity; what stops a sated Boid grazing is the whole-Mouthful rule above.
- Bites move no Energy (ADR 0006): a biter feeds by eating what it kills, in Mouthfuls that go into its Gut like any other.
- When a Boid dies, what is in its Gut goes into its Carcass, so a full Gut makes a richer meal and nothing eaten vanishes with the Boid.

**Eating Time.** Food and Carcasses are eaten in **Mouthfuls**.

- Each Food and Carcass holds its Energy until it has all been eaten, so one can feed several Mouthfuls, and several Boids.
- A Mouthful is in proportion to Mass, and capped by what is left. It goes into the Gut as it is taken.
- Each Mouthful holds the Boid still for an **Eating Time** that grows with Mass, but more slowly than the Mouthful does. So a big Boid takes in more per tick of eating, but stands still longer each time. A fly takes its small Mouthfuls quickly, fills its small Gut, and leaves the rest. A Mouthful cut short by what is left holds the Boid for that part of its Eating Time, so the last scrap of a Food never holds a Boid as long as a whole Mouthful.
- A Boid eats one thing at a time. A held Boid pays no moving cost.
- Any Bite on an eating Boid interrupts it at once, however little Health it takes, so it can flee. The Mouthful it took is already in its Gut.
- When several Boids take Mouthfuls from the same Food or Carcass in one tick and there is not enough left for all of them, what is left is shared in proportion to their Mouthfuls, so the order Boids are visited in never changes who gets what.

Carcasses follow the same law as Food: Carcass Mouthfuls replace draining a Carcass by Biting it. Otherwise eating a Carcass is unchanged: it needs a chasing Attitude towards Carcasses, its Energy is scaled by the carnivore end of the Diet's curve, and a Boid never eats the Carcass of its own Species. Bites on live Boids are not Mouthfuls and never hold the biter. Only a kill does: ADR 0006 has every Boid that Bit on the killing Tick take a first Mouthful of the dead Boid at once, before what is left becomes its Carcass.

**Food Richness.** The laws above are the body half of the foraging trade-off; the terrain half is that **Food Patches** differ in **Food Richness**, the Energy each of their Food holds. A Patch's regrowth and cap are counted in Energy and set by its area alone, so richness only changes how that Energy is parcelled out: a rich Patch grows a few big Food, a poor one many small ones. In a World of identical Patches, cutting a Patch into fragments only adds travel between them, so speed wins. With richness, a rich Food is a "bush" that a big Boid can stand at, taking in more per tick of eating than a small one, while scattered, poor Patches reward the fast searcher that finds each crumb first. Counting Patches in Energy also means a partly eaten Food holds back only the Energy left in it, so eating part of a bush makes room for regrowth as it is eaten.

**Design quantities.** The coefficients of these laws are not tuned one by one. Picked separately, they cancelled out: a Boid took in exactly what it digested while eating, so its Gut never held more than the Mouthful it was eating, and Digestion ran many times faster than living and moving cost, so the Gut drained as fast as it filled. Instead each is derived from a few named design quantities, measured against a Boid of Mass 1 (the default Seed's size, with no Toughness) and its **Upkeep**, the Energy it spends each tick living and moving:

- **Digestion per Upkeep** (about 3): how many times its Upkeep a Boid digests. It sets how fast a Boid can gain Energy at all.
- **Intake per Digestion** (about 5 to 10): what a Boid takes in per tick while eating, a whole Mouthful over its Eating Time, as a multiple of its Digestion. Well above 1, so a meal fills the Gut and a sated Boid has to stop and digest.
- **Gut capacity in ticks of Digestion** (a few hundred), so a full Gut is a real reserve.
- **Eating Time** of a Mass 1 Boid's Mouthful, in ticks. With intake per Digestion it sets the Mouthful.
- **Food Richness in default Mouthfuls**, so "rich" and "poor" are relative to how Boids eat.
- **Energy Capacity** as a multiple of the Reproduction threshold, above 1 so that a Boid can reach it. A Boid reproduces the tick it reaches the threshold, so the capacity rarely binds in play: a Gut backs up because eating outpaces Digestion, not because Digestion pauses.

The Mass exponents set how each quantity moves away from its default value with Mass. Intake per Digestion falls as Mass^−0.25, so the design value is set high enough that it stays several times Digestion even for the heaviest Boid the Traits allow.

Like ADR 0003, this refines ADR 0001 and configures no roles. The laws apply to every Boid alike, so whether a small, quick eater or a big, slow bulk feeder does better depends on how much Food there is and how many hunters are about.

## Considered Options

- **Eating Time alone**, with eating still going straight into Energy. Rejected: grazers become catchable, but a fly still eats everything it reaches, just in more stops, so it still strips the Patches. And if Eating Time grows with Mass, the fly eats faster than anyone.
- **A Gut alone**, with eating still instant. Rejected: the Gut stops a fly taking more than it can hold, but a grazer is no easier to catch, and a whole Food is either too big for a small Gut, and so uneatable, or wasted. Mouthfuls let a small Boid take part of a Food and leave the rest.
- **A flat cap on intake**, the same most-Energy-per-tick for every Boid. Rejected: one number for everyone, priced on its own, is the flat-cost problem ADR 0003 set out to remove. It gives size no advantage and makes no grazer catchable.
- **A steeper moving cost**, to price the fly out. Rejected: moving already costs Mass × speed². Making speed dearer everywhere punishes hunters and fleeing Prey as much as flies, and does nothing about who reaches Food first.
- **Regrowing a partly eaten Food in place**, so a part-eaten bush grows back rather than a new Food growing elsewhere in its Patch. Rejected for now: counting the Patch's Energy gets the same Energy back as fast, keeps Food fixed once grown, and needs no per-Food regrowth.
- **Topping up a nearly full Gut with part Mouthfuls** (as first built). Dropped in #33: a sated Boid on Food took a Digestion-sized part Mouthful every tick, so it stayed held at the Food, as catchable as a grazer, for as long as the Food lasted, and never left to flock or flee.
- **Taking a Mouthful at the end of its Eating Time.** Rejected: a Bite would then cost the eater a Mouthful it had half eaten, and the Food would need to hold Energy reserved for a Boid that might leave. Taking it at the start keeps the Food and Gut simple, and the hold still makes the grazer catchable.

## Consequences

- Size now pays while foraging: a big Boid empties a Food Patch's regrowth faster once it is there, and a sated one stops grazing and leaves Food for others. Speed still decides who gets there first.
- Hunters gain a new tactic: catching grazers while they are held, so a slow hunter can live off a faster grazer.
- Eating Time on its own favours small Boids, not big ones. A small Boid's Mouthful holds it for less time, so on a shared Food Patch it is free to move to the next Food sooner, and it takes a bigger share than it would with no Eating Time at all (in #39's scenario, small, fast Boids gained 0.35 of what big ones did with Eating Time and 0.24 without). What limits a small Boid is its Gut: it fills after a few Mouthfuls and has to stop and digest, and that alone took the small Boids' share in that scenario from 1.33 of the big ones' before the Gut to 0.36. Eating Time's own part is to make an eating Boid catchable.
- The Bite Trait no longer sets how fast a Carcass is eaten; Mass does. Scavengers no longer need a big Bite.
- Digestion and living costs scale alike with Mass, so how much faster Digestion runs than living costs sets how quickly any Boid can gain Energy at all. Balance is tuned through the design quantities above, with the balance harness, as for ADR 0003. Because Digestion is pinned to a Mass 1 Boid's Upkeep while living costs have a part that doesn't scale with Mass (the costs of Sight and Bite), a very small Boid digests less for its Upkeep than a Mass 1 one. _(Amended in ADR 0010: Sight and Bite are now paid through Power, which scales with Mass, so there is no longer a part of living costs that fails to scale, and this effect on small Boids goes.)_ Living's flat base cost was cut in #33 (ADR 0003) for this reason, so that a size-2 Boid with modest Sight and Bite digests over twice its Upkeep; only the smallest, most far-sighted Boids starve however much they eat.
- A Boid's Energy now lags behind what it eats, so Hunger and Reproduction respond to eating only as fast as Digestion allows.

_Amended in ADR 0011: every Mouthful has a fixed part of Eating Time, the same at any Mass, so crumbs favour small Boids and bushes favour big ones; and the Food Attitude becomes two Food bands, by the Food's Food Richness in the eater's own Mouthfuls._

_Amended in ADR 0011: Power's share of living cost is priced in absolute Energy, the same at any Mass, so the part of living cost that does not scale with Mass, which ADR 0010's amendment above said was gone, is back. It weighs more on a small Boid's Upkeep than on a big one's, which is what ADR 0011 wants: a small Boid no longer buys its Ratings for less._

_Amended in stage 4 ([the Feeding and breeding spec](../superpowers/specs/2026-12-29-feeding-and-breeding-design.md)): one rule says what fits in the Gut. Anything a Boid takes in at once (a Mouthful, a swallowed Boid, a drink) it takes only when its Gut has room for all of it, as taken, before Diet scales it. Sated is simplified to match: no room for a whole Mouthful, whatever the Boid eats, with no kinds of target or shares by Diet. Small meals are eaten on the move: a swallowed Boid and a drink go into the Gut with no Eating Time, while every Mouthful of Food or of a Carcass keeps its Eating Time, with the whole fixed part (ADR 0011). Swallowing is a new way into the Gut, for a Boid much smaller than the swallower. Digestion pausing at Energy Capacity, which the paragraph above says rarely happens, now binds: Gestation holds a well-fed Boid back from reproducing, so it banks Energy up to its capacity (ADR 0013 adds drinking)._
