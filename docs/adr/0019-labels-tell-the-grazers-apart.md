# Labels tell the grazers apart, and solo hunters from pack hunters

_Amends ADR 0014's roles, and what its Balance Bar counts._

ADR 0014 named every Species living on Food a grazer. The [seven ways of life](../superpowers/specs/2027-01-01-seven-ways-of-life-design.md) ask for herds, darters and tanks to be told apart, since a way of life the label can't name can't be measured or seen.

## Decision

- **A grazer is named by the first role that fits**: herd grazer (its Boids keep close together), darter (fast), tank grazer (large or tough), and otherwise grazer.
- **Bars and labels share one line.** A darter or a tank grazer is a Species whose bar stands out enough to earn its word on the Species Card (12.5 of 20), so the two have no cut-offs of their own, and the label and the card agree at a first reading, unless three other bars stand out further and the card leaves the word out. A Species that is both takes the higher bar's role, and darter on a tie.
- **Herding comes first**, because evolution works against it, so a grazer that keeps it has settled into it. A tough herd is a herd grazer and not a tank.
- **A label drops the word its role already says**: "herding" from every grazer's, and the size from a tank grazer's.
- **A hunter is a pack hunter when at least 45% of its kills are pack kills**, and otherwise a solo hunter. Over whole runs, 23 of 25 pack Species passed 45%, against 2 of 25 plain hunters.
- **Labels hold near a cut-off,** as ADR 0014 says. Between darter and tank grazer, the held one stays until the other's bar is clearly higher than its own.
- **The Balance Bar's three Niches must include a carnivore's.** With grazers told apart, three of them would otherwise pass a World on grazers alone.

## Considered Options

- **Cut-offs of their own for darters and tanks.** Rejected: the card could then call a Species Fast and its label not a darter, or the reverse.
- **Reading a tank before a herd.** Rejected: the rarer behaviour would be named for the commoner build.

## Consequences

- A change to the line at which a bar earns its word moves labels, and so the Balance Bar's count, as well as the card.
- A held label can differ from the card's words within the holding margin.
- Labels in baselines from before this one ("grazer", "hunter", "large herding grazer") were read by the old rules and can't be compared with new ones.
