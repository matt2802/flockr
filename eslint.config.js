import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import globals from "globals";
import tseslint from "typescript-eslint";

// Modules import each other only through their public entry point (docs/coding-standards.md).
const DEEP_MODULE_IMPORT = {
  regex: "^(\\.\\.?/)+(core|renderer|story|ui)/.",
  message: "Import another module only from its public entry point, e.g. '../core'.",
};

const RENDERING_LIBRARIES = [
  "pixi.js",
  "pixi.js/*",
  "@pixi/*",
  "react",
  "react/*",
  "react-dom",
  "react-dom/*",
];

/** Forbids importing any of `modules` at all, entry point included. */
const modulesBarred = (modules, message) => ({
  regex: `^(\\.\\.?/)+(${modules.join("|")})(/|$)`,
  message,
});

const PURE_CORE = "The core is pure (ADR 0002)";
const PURE_CORE_MESSAGE = `${PURE_CORE}: rendering, story and UI depend on it, never the reverse.`;
const CORE_IMPORTS = [
  DEEP_MODULE_IMPORT,
  { group: RENDERING_LIBRARIES, message: PURE_CORE_MESSAGE },
  modulesBarred(["renderer", "story", "ui"], PURE_CORE_MESSAGE),
];

const PURE_STORY = "The story module is pure (ADR 0014)";
const PURE_STORY_MESSAGE = `${PURE_STORY}: it imports only from '../core'.`;
const STORY_IMPORTS = [
  DEEP_MODULE_IMPORT,
  { group: RENDERING_LIBRARIES, message: PURE_STORY_MESSAGE },
  modulesBarred(["renderer", "ui"], PURE_STORY_MESSAGE),
];

// Everything but the core's entry point and story's own files, which are all in one folder.
const OUTSIDE_STORY_IMPORT = {
  regex: "^(?!\\.\\./core$|\\./[^.])",
  message: PURE_STORY_MESSAGE,
};

/** What a pure module may not reach for: the DOM, the wall clock and unseeded randomness. */
const pureRules = (purity) => ({
  "no-restricted-globals": [
    "error",
    ...["Date", "performance", "window", "document", "globalThis", "self", "navigator"].map(
      (name) => ({ name, message: `${purity}: count time in ticks and keep the DOM outside it.` }),
    ),
    ...["requestAnimationFrame", "setTimeout", "setInterval"].map((name) => ({
      name,
      message: `${purity}: time advances only by ticks.`,
    })),
  ],
  "no-restricted-properties": [
    "error",
    {
      object: "Math",
      property: "random",
      message: `${purity}: randomness comes only from the World's seeded generator.`,
    },
  ],
});

// Core tests test through the seam (docs/coding-standards.md: Tests), so they import the
// core only from its public entry point, "." — never a core file such as "./tunables".
const CORE_INTERNAL_IMPORT = {
  regex: "^\\./.",
  message: "Test the core through its seam: import only from its public entry point, '.'.",
};

export default tseslint.config(
  // .claude holds agent worktrees, each a whole copy of the repository.
  { ignores: ["dist", "node_modules", ".claude"] },
  js.configs.recommended,
  tseslint.configs.strict,
  prettier,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      "no-restricted-imports": ["error", { patterns: [DEEP_MODULE_IMPORT] }],
    },
  },
  {
    // The sim core is pure and deterministic (ADR 0002): no rendering, UI, DOM or wall clock.
    files: ["src/core/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: CORE_IMPORTS }],
      ...pureRules(PURE_CORE),
    },
  },
  {
    files: ["src/core/**/*.test.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [...CORE_IMPORTS, CORE_INTERNAL_IMPORT] }],
    },
  },
  {
    // Story reads the core's snapshots from outside the World, as purely as the core runs (ADR 0014).
    files: ["src/story/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: STORY_IMPORTS }],
      ...pureRules(PURE_STORY),
    },
  },
  {
    // Its tests also import Vitest, so only the rest is held to the core and its own files.
    files: ["src/story/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [OUTSIDE_STORY_IMPORT] }],
    },
  },
  {
    files: ["src/renderer/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            DEEP_MODULE_IMPORT,
            modulesBarred(
              ["story"],
              "The renderer draws the World; only the UI and the harness read its story.",
            ),
          ],
        },
      ],
    },
  },
);
