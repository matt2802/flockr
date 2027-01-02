# Flockr

An interactive 2D sandbox of flocking **Boids** whose behaviour evolves on its own while you watch and meddle. There are no goals, scores or fail states: the point is to be fun to watch and to mess with.

Each Boid carries a Genome of Traits that trade off through its Mass. Boids graze Food, hunt each other, breed with mutation, and split into new Species as they drift apart. Worlds are laid out by Landscapes (Classic, Oasis, Canyons, Archipelago and Riverlands), each with its own Food, Obstacles, Thicket and line-up of starting Species.

**Try it:** <https://matt2802.github.io/flockr/>

## Getting started

Needs Node 24 (what CI runs).

```sh
npm install
npm run dev
```

Then open the URL Vite prints.

## Commands

| Command                | What it does                                                         |
| ---------------------- | -------------------------------------------------------------------- |
| `npm run dev`          | Runs the app in a browser.                                           |
| `npm run build`        | Builds the app into `dist/`.                                         |
| `npm run test:fast`    | Every test but the slow seeded Landscape tests: the TDD loop.        |
| `npm test`             | The full suite, as CI runs it.                                       |
| `npm run typecheck`    | Type-checks with `tsc`.                                              |
| `npm run lint`         | Lints with ESLint.                                                   |
| `npm run format:check` | Checks formatting with Prettier (`npm run format` fixes it).         |
| `npm run balance`      | The headless balance harness. See `scripts/balance.mts` for options. |
| `npm run viability`    | Whether each way of life is viable. See `scripts/viability.mts`.     |
| `npm run long-run`     | Whether every Landscape keeps its Boids. See `scripts/longRun.mts`.  |

## How it's built

TypeScript, Vite, PixiJS, React and Vitest, in four modules:

- **`src/core`**: the simulation. Pure and deterministic: the same Random Seed and the same user actions replay the same World exactly.
- **`src/renderer`**: draws the World with PixiJS from the core's snapshots.
- **`src/story`**: reads how each Species lives, its Niche included, from the core's snapshots.
- **`src/ui`**: the React controls around it.

## Contributing

- [`GLOSSARY.md`](GLOSSARY.md): the domain language. Code, tests and docs use its terms.
- [`docs/coding-standards.md`](docs/coding-standards.md): the pure core, module seams and testing.
- [`docs/adr/`](docs/adr/): the decisions behind the design.
- [`CLAUDE.md`](CLAUDE.md): the workflow, from spec to plan to PR.

CI runs typecheck, lint, format check, tests and build on every PR, deploys a preview of each PR, and deploys `main` to GitHub Pages.
