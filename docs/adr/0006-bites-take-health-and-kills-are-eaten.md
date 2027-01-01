# Bites take Health, and a kill is eaten

_Reopened by ADR 0013, which let Bites take Energy, by Feeding style. ADR 0015 supersedes it: a Bite only wounds, as here. ADR 0018 amends it: a Bite back is weaker than a hunting Bite, a Bite fades on a Boid far smaller than the biter, and a Boid whose Energy runs out no longer dies at once but burns its Health, which this ADR rejected. It also makes maximum Health grow faster than Mass, not in proportion to it._

A Bite used to drain Energy straight from its victim, so one pool did three jobs at once: it was a Boid's food store, what Bites wore down, and the carnivore's reward. A well-fed Boid was hard to kill and a starving one died to one weak Bite, and a carnivore fed by Biting without ever needing to kill. Toughness came off the total of all the Bites on a Boid in a tick, so a pack, or one big enough Bite, always got past it, and the first units of Toughness bought little. In long runs Blue's Bite climbed to about 7.7 while Coral's Toughness stayed near 1. So Bites now take **Health**, a pool of their own, and a carnivore feeds by killing and then eating what it killed. This refines ADR 0001 (how a kill succeeds) and ADR 0005 (what goes into the Gut), in the same spirit of general laws through Mass as ADR 0003.

**Bites.** A Bite takes Health from its victim, not Energy, and moves no Energy at all. The rest of Biting is unchanged: fights stay mutual (any Boid can Bite what Bites it), a Boid never Bites its own Species, and any Bite on an eating Boid ends its Eating Time. Bite keeps its own per-tick Energy cost. _(Amended in ADR 0010: Bite is paid through Power, not a flat per-tick cost, and the rejection of Bite adding Mass below no longer rests on that cost.)_

**Health.**

- Every Boid has Health, up to a maximum in proportion to its Mass _(amended in ADR 0018: it grows faster than Mass)_. It is derived, so it is not a Trait, and a bigger or tougher Boid takes more Bites to kill.
- A Boid heals at a rate in proportion to Mass raised to a power below 1 (about 0.75, like living costs and Digestion), so a big Boid heals more per Tick but more slowly for its size. Healing is paid for from Energy, so a Boid with no Energy to spare can't heal.
- A Boid dies when its Health reaches 0 (wounds) or when its Energy reaches 0 (starvation). These are two separate ways to die: running out of one never drains the other.
- Wounds don't slow a Boid or change what it does. A wounded Boid moves, turns and eats like a whole one.
- A Child is born at full Health, and so is a Spawned Boid. Reproduction leaves the parent's Health untouched.
- Health is visible to the user, but it is not a Cue: no Boid can see how wounded another is, so hunters can't evolve to pick out the wounded, and the Cues of ADR 0001 stay as they are.

**Toughness** reduces each Bite separately: a Bite of strength Bite takes Bite × K / (K + Toughness) Health, where K is a tunable. Toughness always helps, with diminishing returns, and never makes a Boid immune to any Bite. Bites from several Boids still add up, so a pack can kill what no lone biter can, but the pack has to be big enough for the Health of the Boid it hunts. Toughness stays paid for through Mass (ADR 0003), which also raises the Boid's maximum Health.

**Starting values.** Toughness only evolves if its first units already count. So Seeds and Templates start with some Toughness, and K sits near the starting Bites, where one unit of Toughness takes a clear share off every Bite. The default Seed, which a Species created without one starts from, has Toughness 1, like the default World's herbivores. _(Amended: Templates are gone; both Plain Seeds start with some Toughness (ADR 0009).)_

**Kill, then eat.** A dead Boid is worth Energy in proportion to its Mass (its meat), plus the Energy it had left and what was in its Gut. This holds for every Death, wounds or starvation, and replaces a value set by size. When Bites kill a Boid:

- every Boid that Bit it on that Tick, is still alive and eats kills takes one Mouthful of it at once, by the law of ADR 0005: in proportion to its own Mass, taken only when its Gut has room for a whole Mouthful (a killer without that room takes nothing, and is not held), and scaled into the Gut by the carnivore end of its Diet. A killer eats its kill when its Attitude towards Carcasses is to chase, the same gate as for eating any Carcass, and it isn't already in the Eating Time of another Mouthful (a Boid eats one thing at a time). Any other killer, such as a herbivore that kills in self-defence, moves on.
- if together they ask for more than the dead Boid holds, each takes no more than its share by its Bite on that Tick (the Health it took), so the Boids that did most of the killing eat most, and the order Boids are visited in never changes who gets what. The shares of killers that don't eat, or whose Gut has no room for a whole Mouthful, stay in the dead Boid.
- each killer that eats is then held for its Eating Time, as for any Mouthful.
- whatever the killers don't take becomes the Carcass, which anyone, the killers included, goes on eating in Mouthfuls under the Carcass rules of ADR 0005. What the killers take and what the Carcass holds add up to exactly what the dead Boid was worth.

(Amended in #43: at first every killer took its Mouthful with no Attitude towards Carcasses needed, so a herbivore that killed by Biting back was held for a Mouthful it kept little of. That left the grazer standing beside a hunter's pack for nothing, so only killers that chase Carcasses eat their kills.)

A Boid that dies with no killers, of starvation say, leaves all of itself as its Carcass.

## Considered Options

- **Bites still moving Energy** (what we had). Dropped: one pool as food store, what Bites wore down, and reward meant being well fed doubled as Toughness, starving Boids were trivially killed, and carnivores lived by draining without killing, so a kill was rarely what fed them.
- **Toughness subtracted from each Bite.** Rejected: a Boid would be immune to any lone Bite no bigger than its Toughness, and to a whole pack of such Bites, so Toughness and Bite would race each other past every threshold.
- **Toughness subtracted from the sum of the Bites** (the old rule). Dropped: a pack or a big Bite always got past it, and its first units bought little, so it never evolved (Coral's Toughness stayed near 1 while Blue's Bite reached about 7.7).
- **Permanent wounds**, with no healing. Rejected: every Bite a Boid ever survived would shorten its life, so a herbivore that once got away from a hunter would still be doomed, and Biting back would never pay.
- **Free healing.** Rejected: a Boid that slipped away from a hunter would be whole again at no cost, and nothing would trade healing off against growth or Reproduction. Paying from Energy ties wounds to food.
- **Energy at 0 draining Health** rather than killing. Rejected: it blurs the two ways to die into one again, and a starving Boid would linger instead of dying. Kept separate, starvation and wounds are each readable on their own.
- **Every killer eating its kill**, whatever its Attitude towards Carcasses (this ADR as first written). Dropped in #43: a herbivore that killed in self-defence was held beside the hunters for a Mouthful it kept little of, so Biting back was punished twice.
- **Bite adding Mass.** Rejected: Bite already pays its own per-tick Energy cost, and Mass would also widen a hunter's Turning Circle, so a stronger Bite would make it worse at catching anything. Mass stays what a Boid is made of: size and Toughness.

## Consequences

- A carnivore now has to kill, or find a Carcass, to eat. A kill feeds the killers at once and leaves a Carcass for anyone, so packs, lone hunters and Scavengers all live off the same Deaths.
- Killers are held by their Eating Time beside the kill, so a hunter that has just eaten is catchable, as a grazer is (ADR 0005).
- Only killers that chase Carcasses eat their kills, so a herbivore that kills by Biting back moves on at once, and its share stays in the Carcass for whoever scavenges it.
- A bigger or better-fed Boid makes a richer meal, and its Gut contents are never lost.
- Balance (K, Health per Mass, the healing rate, its exponent and its Energy cost, and meat per Mass) is tuned with the balance harness, as for ADR 0003. The Seeds' starting Toughness and K have to be tuned together.

_Amended in stage 4 by the trim ([the Feeding and breeding spec](../superpowers/specs/2026-12-29-feeding-and-breeding-design.md)): a kill is no longer eaten on the killing Tick. Its killers take no Mouthful of it at once, and there is no sharing of a kill by Bites: every Death leaves its whole worth as a Carcass, which its killers, touching it, eat from the next Tick by the Carcass rule, and it counts as their kill since the Carcass remembers its killers. The "Kill, then eat" section above describes the rule before this amendment._
