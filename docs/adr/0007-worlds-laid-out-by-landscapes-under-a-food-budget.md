# Worlds are laid out by Landscapes from the Random Seed, under a fixed Food Budget

Every World used to start from the same fixed layout, with the Random Seed scattering only the Boids, so every visit looked and played alike. Varying the start is what makes different terrain select for different behaviour, but a careless random layout can starve a World or leave its carnivores nothing to catch. So a World is now laid out by a **Landscape**: a named recipe in the core that draws a World's Food Patches, Obstacles and starting Species from its Random Seed. The Landscape and the Random Seed together replay the whole World, layout and all, just as the Random Seed and the user's actions replay what happens in it (ADR 0002).

Every Landscape is balanced by construction against the **Food Budget**: its Food Patches regrow the same Food Energy per tick at regrowth rate 1 as Classic's, within a tenth either way. Regrowth depends on a Patch's area alone, never its Food Richness, so a Landscape is free to grow its Food in a few rich bushes or many scattered crumbs, near or far apart, while the Food regrowth rate means the same carrying capacity everywhere. A Landscape's starting counts follow from the share of the budget it regrows rather than being set per Landscape.

Classic, today's layout, is the first Landscape and the one the default World is. Its layout doesn't move with the Random Seed, so the tests and the balance harness's baseline keep running on it unchanged.

## Considered Options

- **Freeform randomness**: scattering Food Patches and Obstacles anywhere, with any sizes and richness. Rejected: most layouts would be hard to balance and hard to read, and some would starve the World in its first minutes. Named Landscapes with randomised details vary the World within a shape that can be balanced and recognised.
- **Simulate and reroll**: generating a layout, simulating it for a while, and rerolling until it survives. Rejected: it makes opening a World slow, ties how a World is laid out to the current balance of the simulation, and selects for layouts that happen to survive rather than ones that are balanced by design.

## Consequences

- A new Landscape must keep its Food Patches near the Food Budget, and pass the balance harness before it ships.
- Food that would grow under an Obstacle or beyond the World's edges is lost, but still counts against the budget, so a Landscape should keep its Food Patches clear of both.
- The Environment, the World's size and wraparound stay the same whichever Landscape lays a World out: the Environment is the user's dial, not the Landscape's.
- Retuning Classic's Food Patches retunes the Food Budget, and with it every Landscape's starting counts.
- Measuring a layout against the Food Budget is part of the Landscape seam: the core's entry exports `FOOD_BUDGET_PER_TICK` and `foodBudgetShareOf`, so a Landscape's tests, and anyone writing a new one, check its Food Patches against the budget the way the core does. How the budget measures a Patch's area stays inside the core.

_Amended: Line-ups are now plain, one Species from each Plain Seed, so Landscapes differ in terrain only (ADR 0009)._

_Amended in ADR 0011: each Landscape's Food mix leans a size (Archipelago small, Oasis big, Classic both, Canyons medium), and chance decides within it._
