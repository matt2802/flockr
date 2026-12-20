import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import globals from "globals";
import tseslint from "typescript-eslint";

// Modules import each other only through their public entry point (docs/coding-standards.md).
const DEEP_MODULE_IMPORT = {
  regex: "^(\\.\\.?/)+(core|renderer|ui)/.",
  message: "Import another module only from its public entry point, e.g. '../core'.",
};

export default tseslint.config(
  { ignores: ["dist", "node_modules"] },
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
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            DEEP_MODULE_IMPORT,
            {
              group: [
                "pixi.js",
                "pixi.js/*",
                "@pixi/*",
                "react",
                "react/*",
                "react-dom",
                "react-dom/*",
              ],
              message:
                "The core is pure (ADR 0002): rendering and UI depend on it, never the reverse.",
            },
            {
              regex: "^(\\.\\.?/)+(renderer|ui)(/|$)",
              message:
                "The core is pure (ADR 0002): rendering and UI depend on it, never the reverse.",
            },
          ],
        },
      ],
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
);
