import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import globals from "globals";
import tseslint from "typescript-eslint";

// Modules import each other only through their public entry point (docs/coding-standards.md).
const DEEP_MODULE_IMPORT = {
  regex: "^(\\.\\.?/)+(core|renderer|ui)/.",
  message: "Import another module only from its public entry point, e.g. '../core'.",
};

const PURE_CORE_MESSAGE =
  "The core is pure (ADR 0002): rendering and UI depend on it, never the reverse.";
const CORE_IMPORTS = [
  DEEP_MODULE_IMPORT,
  {
    group: ["pixi.js", "pixi.js/*", "@pixi/*", "react", "react/*", "react-dom", "react-dom/*"],
    message: PURE_CORE_MESSAGE,
  },
  { regex: "^(\\.\\.?/)+(renderer|ui)(/|$)", message: PURE_CORE_MESSAGE },
];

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
      "no-restricted-globals": [
        "error",
        ...["Date", "performance", "window", "document", "globalThis", "self", "navigator"].map(
          (name) => ({
            name,
            message:
              "The core is pure (ADR 0002): count time in ticks and keep the DOM outside it.",
          }),
        ),
        ...["requestAnimationFrame", "setTimeout", "setInterval"].map((name) => ({
          name,
          message: "The core is pure (ADR 0002): time advances only by ticks.",
        })),
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message:
            "The core is pure (ADR 0002): draw randomness from the World's seeded generator.",
        },
      ],
    },
  },
  {
    files: ["src/core/**/*.test.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [...CORE_IMPORTS, CORE_INTERNAL_IMPORT] }],
    },
  },
);
