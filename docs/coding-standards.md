# Coding standards

Conventions that config files can't express. Formatting, lint rules and compiler strictness live in the Prettier, ESLint and TypeScript configs: those are the source of truth, and CI enforces them.

## Domain language

- Name things with the exact terms in `GLOSSARY.md`: `Boid`, `Species`, `Bite`, `Carcass`, `Attitude`, `Cue`. Never use the words a term lists under _Avoid_.
- A concept with no glossary term gets one in `GLOSSARY.md` in the same PR, before it gets a name in code.
- An Avoid word is banned as a name for the concept it is listed under, not in every sense: `tests/glossary-avoid-words.test.ts` checks code, tests and comments, and its allowlist holds each use in another sense, with its reason.

## The pure core

The sim core is **pure** (ADR 0002): a deterministic function of its seed and the user actions it has been given.

- The core imports only its own code and plain TypeScript. Rendering (PixiJS), UI (React) and the DOM sit outside it and depend on it, never the reverse.
- All randomness comes from the World's seeded generator. All time is counted in ticks. `Math.random`, `Date`, `performance` and frame deltas stay outside the core.
- User input enters the core only as actions stamped with a tick. The renderer and UI read snapshots and never change World state directly.
- Snapshots and actions are plain, serialisable data: objects, arrays, numbers, strings. Actions are a discriminated union on `type`.

## Modules

- There are four modules: **core**, **renderer**, **story** and **ui**. Each has a single public entry point, and other modules import only from that entry.
- **story** reads how Species live from the core's snapshots, outside the World (ADR 0014). It is as pure as the core, with time in ticks, and imports only from the core's entry point. The UI and the balance harness import it; the core and the renderer never do. Its own tests may import its files directly.
- Keep interfaces small and implementations deep. The core's interface is create a World, submit actions, advance ticks, read a snapshot. A feature grows the interface only when no existing action or snapshot field can carry it.

## TypeScript

- Use `unknown` at boundaries such as parsing a Species Code, and narrow it with a type guard. Leave no `any` behind.
- Type snapshots as `readonly` all the way down.
- Name units in identifiers whenever a number could be read more than one way: `fadeTicks`, `sightRange`, `headingRadians`. The core uses World units, ticks and radians. The UI converts to seconds and degrees for display.

## Tunables

- Every balance number lives in one place: Environment defaults, default Seeds, or a named constant beside them. Mechanics read tunables and contain no literal balance values.

## The hot path

- The core's per-tick loop over Boids is the **hot path**: about 2,000 Boids, 60 times a second. Inside it, reuse preallocated buffers, and use indexed `for` loops rather than `map`, `filter` or allocating closures.
- Everywhere else, write for clarity. Optimise outside the hot path only when a profile shows a problem.

## UI and rendering

- PixiJS drives its own frame loop, outside React's render cycle. React panels re-render from snapshots at a throttled rate (about 10 Hz), not every tick.
- Panel state, such as which Species is selected or which tool is active, lives in the UI. World state lives only in the core.

## Tests

- Test through the **seam**, the core's public interface: build a small World, submit actions, advance ticks, assert on the snapshot. Internals stay free to change.
- Each mechanic gets a test named for its behaviour in glossary terms, e.g. `"two Boids Biting one target take its Health faster than one"`.
- An acceptance test fails when the mechanic it names is removed. The reviewer checks this by mutation: switch the mechanic off and see the test go red.
- Every test is seeded and deterministic. Seeded scenario tests make coarse assertions, so that balance tuning doesn't break them.
- In the TDD loop, run `npm run test:fast`: every test but the slow seeded scenario tests, the default World's and each Landscape's. Name a slow scenario test file `*.scenario.test.ts` so that it leaves it out. Before a merge, run the full suite with `npm test`, as CI does.

## Comments

- Comments explain _why_: a trade-off, a gotcha, or a link to the ADR behind a choice. Code says _what_.
- Describe a tunable by how it relates to other tunables, such as "a few times Upkeep", never by a number computed from them, which goes stale on a retune. If a number matters, a test pins it.

## Dependencies

- The stack is TypeScript, Vite, PixiJS, React and Vitest. Propose any new runtime dependency in the spec or PR, with the reason it beats writing the code.

## Pull requests

- One spec, or one fix, per PR, on its own branch. When the PR fixes a GitHub issue, its body includes `Closes #N`.
- A PR merges when typecheck, lint and tests are green in CI.
