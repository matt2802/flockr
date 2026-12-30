# Niches are read outside the World, by one module

Only the balance harness read Niches, at the end of a run, by rules in its own scripts. The Species Card now needs them live ([the Species at a glance spec](../superpowers/specs/2026-12-30-species-at-a-glance-design.md)), and the user wants to balance the World on what the UI shows. If the two read Niches by different rules, a label on screen and a label in the harness could disagree about the same Species, and neither could be trusted to tune the other.

So Niches are read by a fourth module, **`story`**, beside core, renderer and ui. It reads the core's snapshots from outside the World, and the UI and the harness both take their labels from it.

- **It is pure, as the core is** (ADR 0002): a function of the snapshots it is given, with time counted in ticks. It imports only from the core's public entry point.
- **The core and the renderer never import it.** The World doesn't know its own Niches, and no Boid acts on one.
- **A Species' largest food source decides its role**: Food, kills, Carcasses, Swallowing or Drinking, a tie going to the earlier. The roles had asked for set shares of what a Species ate, and called whatever missed them an omnivore. A largest source always exists, so every Species that has eaten has a role that says what it mostly lives on.

## Considered Options

- **Inside the World**: every snapshot carries its Species' labels. Rejected: Niches are never stored in the World (Glossary), and it adds work to the sim that no Boid uses.
- **In the UI only**: the quickest to build. Rejected: the harness would keep its own rules, so the two could disagree.

## Consequences

- There is a fourth module to keep to its seam. ESLint enforces what it may import, and who may import it.
- A change to the label rules changes the card and the harness together. The Balance Bar counts Niches by their labels, so such a change can move the gate though the sim hasn't changed.
- The omnivore role goes, and so do the shares that made a Species a specialist, a swallower or a drinker. Labels in baselines and ADRs from before this one, such as "drinker hunter" in ADR 0013, were read by the old rules and can't be compared with new ones.
- A role doesn't say how mixed a Species' food is. Its food shares do, and `story` gives those too.
