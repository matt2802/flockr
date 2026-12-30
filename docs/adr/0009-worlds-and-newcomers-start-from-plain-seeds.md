# Worlds and Newcomers start from Plain Seeds

Every Landscape used to draw its Line-up from Templates: a grazer, a darter, a hunter or a scavenger, each a Seed already leaning towards a Niche. That defeats the success test for the behaviour-model redesign: start basic Boids off and, after ten minutes, see clear Niches form. If a World starts with the Niches written into its Seeds, whatever it ends with owes something to the Templates and not to evolution and Speciation, and every Landscape starts alike under the Templates it favours.

So every Landscape starts from the two **Plain Seeds**: the plain herbivore, which is the default Seed, and the plain carnivore, the same build with just enough to live on meat. Neither leans towards a Niche, and Landscapes differ in terrain only. A Landscape's Line-up is one Species from each, named and coloured from the palette by its Random Seed; Classic's names stay fixed, as Skimmer and Quill.

Acclimatisation (ADR 0008) existed because residents outgrew any Newcomer: a fresh Template Seed met Boids selection had been at work on for minutes. Under the Power budget the redesign brings, a Newcomer joins as an equal, so it needs no acclimatising. A Newcomer's Seed is drawn near the Plain Seed of its kind, and gets no help beyond that.

## Considered Options

- **Keep Templates for Line-ups**: leave each Landscape favouring the Templates its terrain suits. Rejected: it starts Species already leaning towards a Niche, which defeats the success test, and it tells the World what to become.
- **Keep Acclimatisation**: keep drawing a Newcomer near the living averages. Rejected: under a Power budget a Newcomer is no weaker than the Boids around it, and acclimatising would copy what is already there rather than give selection something new to try.
- **Start from one Species only**: a single plain herbivore, letting Speciation make the rest. Rejected: a World with no carnivore has no hunting to select for, and no Niche that depends on it.

## Consequences

- Landscapes differ in terrain only: their Food Patches, Obstacles and Thicket, not which Species start there.
- Carnivores may die out more often until stage 3 of the redesign, when hunting is reshaped; the stage gate in the spec judges this. The plain carnivore's Attitudes are provisional until stage 2 reshapes every Attitude.
- Newcomers get no help beyond a Seed near a Plain Seed. Whether they survive is up to selection. _(Amended in ADR 0010: a Newcomer takes the full pull to Power 100 once drawn, so it joins as an equal, as the next bullet awaited.)_
- Until stage 2 brings the Power budget, a Newcomer is not yet an equal: it faces residents that selection has been at work on for minutes, with no help, so it is likely to struggle. Acclimatisation is gone and the budget has not arrived, so this gap is accepted for stage 1 only. _(Amended in ADR 0010: stage 2 brought the Power budget, and Newcomers take the full pull to Power 100.)_
- Templates and Acclimatisation go from the core, and with them the Template picker on the new-Species form.
