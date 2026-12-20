# Headless, deterministic simulation core

The simulation is a pure engine with no rendering, DOM or UI code: it advances the World by fixed-length ticks, and all of its randomness comes from a seeded generator. The renderer (PixiJS) and the panels (React) only read World state and send user actions in; they never change the simulation directly. We chose this so that evolution can be unit-tested, so that a strange outcome can be replayed exactly from its seed and the user's actions, so that time controls are just "more or fewer ticks per frame", and so that the core can move into a Web Worker if 2,000 Boids strain the main thread.

## Consequences

- No `Math.random()`, `Date.now()` or frame-time-dependent logic inside the core. Code that "just adds" behaviour in the render loop breaks reproducibility, even when it looks harmless.
- User actions (Spawn, painting Food Patches, Species Edits, Environment changes, Player movement) enter the core as inputs stamped with a tick, never as direct mutations.
