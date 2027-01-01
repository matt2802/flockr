# Niches are read outside the World, by one module

_Amended by ADR 0019: the grazers are told apart, and a hunter is a solo or a pack hunter._

Only the balance harness read Niches, at the end of a run, by rules in its own scripts. The Species Card now needs them live ([the Species at a glance spec](../superpowers/specs/2026-12-30-species-at-a-glance-design.md)), and the user wants to balance the World on what the UI shows. If the two read Niches by different rules, a label on screen and a label in the harness could disagree about the same Species, and neither could be trusted to tune the other.

So Niches are read by a fourth module, **`story`**, beside core, renderer and ui. It reads the core's snapshots from outside the World, and the UI and the harness both take their labels from it, so they share one set of rules.

- **It is pure, as the core is** (ADR 0002): a function of the snapshots it is given, with time counted in ticks. It imports only from the core's public entry point.
- **The core and the renderer never import it.** The World doesn't know its own Niches, and no Boid acts on one.
- **A Species' largest food source decides its role**: Food, kills, Carcasses or Swallowing (and Drinking, until the drinker role went with Feeding style), a tie going to the earlier. The roles had asked for set shares of what a Species ate, and called whatever missed them an omnivore. A largest source always exists, so every Species that has eaten has a role that says what it mostly lives on.
- **A label holds near a cut-off.** Read afresh each time, a Species near one changed its label at almost every reading. So a word changes only when its Species is clearly past the cut-off, and a role only when another food source clearly leads. A Species Spawned again after Extinction starts afresh.

## Considered Options

- **Inside the World**: every snapshot carries its Species' labels. Rejected: Niches are never stored in the World (Glossary), and it adds work to the sim that no Boid uses.
- **In the UI only**: the quickest to build. Rejected: the harness would keep its own rules, so the two could disagree.
- **Averaging the readings over the window, in place of holding labels**: a label would depend only on the last two minutes. Rejected: it still flickered, and Oasis failed the Balance Bar with it.

## Consequences

- There is a fourth module to keep to its seam. ESLint enforces what it may import, and who may import it.
- A change to the label rules changes the card and the harness together. The Balance Bar counts Niches by their labels, so such a change can move the gate though the sim hasn't changed.
- The omnivore role goes, and so do the shares that made a Species a specialist, a swallower or a drinker. Labels in baselines and ADRs from before this one, such as "drinker hunter" in ADR 0013, were read by the old rules and can't be compared with new ones.
- A held label depends a little on what its Species was before: two Species alike today can have different labels near a cut-off, and so can one Species followed from different ticks. The harness and the UI both follow a World from its start, but take their readings at different ticks, so a Species near a cut-off can occasionally be labelled differently by each. At normal speed this was about 2% of comparisons (23 of 1,298, four Landscapes, Random Seeds 1-3).
- A role doesn't say how mixed a Species' food is. Its food shares do, and `story` gives those too.
