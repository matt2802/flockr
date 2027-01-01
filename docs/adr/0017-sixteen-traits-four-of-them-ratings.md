# A Genome has sixteen Traits, four of them Ratings

_Amends ADR 0010, whose Ratings were five, and ADR 0012, whose Divergence weighed Cruise speed._

The behaviour model redesign gave a Boid a Trait for nearly everything it does. Each is one more number for the user to read, for selection to find and for the balance to hold, and some earned little for it. The [seven ways of life](../superpowers/specs/2027-01-01-seven-ways-of-life-design.md) keeps the fewest Traits that still let all seven evolve. Four behavioural and physical Traits that did little become the same for every Boid, or for every Boid of a Diet.

## Decision

- **Sight shape goes.** Every Boid sees a plain Boid's 240° cone, and its Sight Rating alone sets how far.
- **Cruise speed goes.** A herbivore cruises at 0.9 of its Sprint speed, to find Food, and a carnivore at 0.6 of its own, saving Energy for the chase.
- **The Stamina Rating goes.** Every Boid has a plain Boid's pool, 90 ticks of sprinting. Sprinting still drains it and cruising still refills it.
- **The Player Attitude goes.** Every Boid flees the Player it sees, as strongly as a plain Boid did.
- **A plain Boid's Power stays 100.** The fifth of it that Stamina cost is charged to every Boid alike, so the four Ratings left (sprint speed, Sight, Bite and Toughness) keep their prices and trade off against each other as they did. Mutation's pull scales the Ratings alone, since the fixed share can't be scaled.

What is left is sixteen Traits: size, the four Ratings, Herding, the Alarm and Confidence responses, and eight Attitudes. The Hunger threshold, a seventeenth, goes when the spec replaces it with a rule.

## Considered Options

- **Keeping all four.** Rejected: none of the seven ways of life needs one to tell it from the others, and each makes a Genome longer and the balance harder to hold.
- **Taking out the Alarm and Confidence responses too.** Rejected: in the trials, Worlds with packs fell from 22 to 18 of 50 when they went along with the two others in their group.
- **Dropping Stamina's share of Power,** so that a plain Boid's is 80, or sharing it among the four Ratings. Rejected: either moves what every Rating costs against living, which would be a retune hidden inside a removal.
- **One Cruise speed for both Diets.** Rejected: a grazer has to cover ground to find Food, and a hunter spends most of its time between chases.

## Consequences

- **Fewer Worlds kept their carnivores.** In the trials, taking out Sight shape, Cruise speed and the Stamina Rating took Worlds with carnivores alive from 50 to 45 of 50, and Worlds with three or more kinds of Species from 44 to 40. The retune that ends the spec has to win that back. The Player Attitude was not in that trial.
- **No Species can evolve to like the Player, or learn to avoid it,** even in Hunt. Hunt still kills what it touches, so it still selects, but on speed and Sight.
- Niche labels lose "ambush" and "endurance", the words for how a hunter moves, which were read from Cruise speed and Stamina. The founding names that came from the removed Traits go too.
- A Species Card shows five bars, not six.
- The Divergence has four Traits fewer, one of them weighted, so the same gap in size or Sprint speed reads as a larger share of the whole. The Speciation threshold is left where it is until the retune.
- Removing Traits changes what every later draw of the random generator is spent on, so the same Random Seed no longer makes the same World.
