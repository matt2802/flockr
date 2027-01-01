# Emergent behaviour through continuous, energy-based selection

Flockr's appeal is a world that changes on its own: red _learns_ to hunt blue, rather than being told to. So nothing about who hunts whom is configured. Every Boid carries its own Genome. Its Attitudes, Diet, Herding and physical Ratings (speed, Sight, Bite and Toughness) are evolved Traits. _(Amended in stage 3, the Movement and Drives spec: the Drives are built, and they change steering and sprinting only. Responding to Cues, never Species, is unchanged: a Drive scales how a Boid acts on its Attitudes, and what it reads of another Boid is still its size and Diet.)_ _(Amended in ADR 0010: the physical Traits are Ratings priced by Power, Herding replaces the cohesion and alignment weights as the Flocking Rules, separation is a law every Boid follows rather than a Trait, and the Cues are relative size, through the size bands, and Diet.)_ Selection is continuous and runs on Energy: Boids reproduce when they have gathered enough and die when they run out, or when Bites wear their Health away (ADR 0006). There are no generations, no fitness function and no resets.

A Boid recognises its own Species and nothing else. Its Attitudes towards other Boids respond to visible Cues (the other's relative size, through the size bands, and its Diet), never to Species identity. So "red hunts blue" is never stored anywhere: it is observed behaviour, measured and shown to the user. Predator, Prey, pack hunter and solo hunter are labels for what we observe, not types in the model.

_Amended in ADR 0016: Diet is no longer an evolved Trait. A Boid is a herbivore or a carnivore for good, as its Species' Seed says, and a herbivore never chases a Boid. Whom a carnivore hunts, and how, still evolves through Attitudes that respond to Cues, never to Species._

## Considered Options

- **Fixed roles** (Predator and Prey as distinct kinds of Boid, or user-declared relationships between Species). Rejected: simpler, but nothing could emerge.
- **Attitudes keyed by Species** ("red → blue: chase 0.7" stored as a Trait). Rejected despite being the most directly readable option. A newly Spawned Species would start out neutral to everyone, and a Species Code pasted into another World would lose every Attitude that referred to a Species absent there. Cue-based Attitudes generalise: a red that learned to hunt smaller plant-eaters hunts any new one on sight, and Species Codes stay fully portable. The cost is that "who hunts whom" has to be measured rather than read off, and that seeding "hunts blue" becomes seeding "hunts smaller herbivores".
- **Generational evolution** (run for a fixed period, score, breed the best, restart). Rejected: the visible resets make it feel like a training run instead of a living world.
- **Size decides predation** (big eats small). Rejected: many real herbivores are larger than their predators, and it rules out pack hunting. Instead, Diet decides what a Boid gains from eating, and whether a kill succeeds depends on enough Bites, each reduced by the target's Toughness, wearing its Health down to 0 (ADR 0006).
- **Within-lifetime learning** (reinforcement-style). Rejected: too hard to make readable on screen.

## Consequences

- Balance is hard to guarantee: Species can go Extinct or stagnate. The levers for this are Environment controls, Seeds and Templates, and re-Spawning Extinct Species, never hard-coded roles. _(Amended: Templates are gone; Worlds and Newcomers start from Plain Seeds (ADR 0009).)_
- Everything interesting is a measured population statistic, so readability depends on the Species Card, Population Graph and Event Feed. These are core to the product, not polish.
- User sliders cannot simply "set Herding", because that would fight evolution. Users act through a deliberate Species Edit, by changing the Environment, or by placing in-World things such as Food Patches, Hazards and Shelter. There is no magic lever.
