Superseded by ADR 0009.

# Newcomers are acclimatised, not protected

A Species the user creates mid-run joins a World where selection has been at work for minutes. With the bare default Seed it starts at none of the places evolution has taken the Boids around it: it doesn't flee carnivores, and its speed, Toughness and Sight owe nothing to what this World has selected for. So a newcomer's Seed is now drawn from a Template the user picks, and then **acclimatised**: its speed, Toughness, Sight range and cone and Diet Attitude are drawn near the living averages of the World's herbivores, or of its carnivores for a carnivore Template, so that it starts where evolution has already got to. Its other Traits stay the Template's draw, so that a grazer or a scavenger keeps its character. With no living Boid of its kind, acclimatising leaves the draw as it is.

The draw and acclimatisation happen inside the core, as the stamped `createSpecies` action applies, from the World's generator and the living Boids at that tick, so the action replays exactly (ADR 0002). Landscapes draw their line-ups through the same step at tick 0, where no Boid lives yet and it changes nothing, so there is one way a Species' Seed is drawn from a Template.

## Considered Options

- **Protection**: making newcomers invulnerable, or invisible to carnivores, for a grace period after they are Spawned. Rejected: it is a role written into the model, which ADR 0001 rules out. Predators would learn nothing from the newcomers while they were protected, and the moment protection ends the newcomers face the same World with the same Seed.
- **Copying the living average Genome**: giving the newcomer every Trait of the average Boid of its kind. Rejected: the Template would then make no difference, and a newcomer would be a copy of what is already there rather than something new for selection to try.
- **Leaving the default Seed and relying on the starting Spread**. Rejected: Spread gives selection variation to work on within the newcomers, but around a Seed that may be far from anything that survives in this World.

## Consequences

- Newcomers get no help beyond their Seed and their starting Spread. Whether they survive is up to selection, and they may still go Extinct: acclimatisation gives them a starting point, not a guarantee.
- How near the averages an acclimatised Trait is drawn is a tunable, `ACCLIMATISED_JITTER`, set as a share of a Template's jitter.
- Acclimatisation reads the Boids' buffers at the tick the action applies, not the snapshot, so Boids removed earlier in that tick don't count.
