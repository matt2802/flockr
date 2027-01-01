# Flockr

An interactive 2D sandbox of flocking **Boids** whose behaviour evolves on its own while the user watches and meddles. TypeScript, Vite, PixiJS, React and Vitest.

## Before you start

- **Coding standards:** before writing or reviewing code, read `docs/coding-standards.md`: the pure sim core, module seams, the hot path, and testing through the seam.
- **Domain language:** read `GLOSSARY.md`. Use its terms in specs, plans, test names, commits and code, and never use a word a term lists under _Avoid_. A concept with no term gets an entry in `GLOSSARY.md` before it gets a name in code. If you reach for a term the glossary lacks, either you're inventing language the project doesn't use, or there's a real gap to fill.
- **Decisions:** read the ADRs in `docs/adr/` that touch the area you're working in. If a design contradicts one, say so explicitly rather than silently overriding it: _"Contradicts ADR 0003 (Traits trade off through Mass), but worth reopening because…"_. A decision that is hard to reverse, surprising without context, or a real trade-off gets a new ADR, numbered next, in the shape of the existing ones: a title stating the decision, the reasoning, then **Considered Options** and **Consequences**.

## Workflow

Work goes through the superpowers skills: brainstorming, then a spec, then a plan, then implementation by TDD.

- **Specs** go in `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`, and **plans** in `docs/superpowers/plans/YYYY-MM-DD-<topic>.md`.
- Each spec is built on its own branch, `feat/<topic>`, and goes up as one PR. A PR merges when typecheck, lint and tests are green in CI.
- **GitHub Issues** hold bugs and loose ideas; use the `gh` CLI. A PR that fixes an issue includes `Closes #N` in its body.
- **History:** earlier specs (up to #107) were written as GitHub issues, with sub-issues as tickets, and closed by their PRs. Those issues and PR bodies are the record of what each one delivered and what was left open. Read them when revisiting that work.

## Commands

- `npm run test:fast`: the TDD loop, every test but the slow seeded scenario tests.
- `npm test`: the full suite, as CI runs it. Run it before a merge.
- `npm run typecheck`, `npm run lint`, `npm run format:check`.
- `npm run balance`: the headless balance harness. See the header of `scripts/balance.mts` for its flags.
- `npm run viability`: whether each way of life is viable, in the harness. See the header of `scripts/viability.mts` for its flags.
- `npm run long-run`: whether every Landscape keeps its Boids for 30 minutes, in the harness. See the header of `scripts/longRun.mts` for its flags.
- `npm run dev`: the app in a browser.
