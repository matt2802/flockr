import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const eslint = new ESLint();

async function lintRules(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((message) => message.ruleId ?? message.message);
}

describe("the pure core (ADR 0002)", () => {
  const corePath = "src/core/breach.ts";

  it.each([
    ['import { Application } from "pixi.js";', "pixi.js"],
    ['import { useState } from "react";', "react"],
    ['import { createRoot } from "react-dom/client";', "react-dom"],
    ['import { createRenderer } from "../renderer";', "the renderer module"],
    ['import { App } from "../ui";', "the ui module"],
    ['import { nicheOf } from "../story";', "the story module"],
  ])("fails lint when the core imports %s (%s)", async (code) => {
    expect(await lintRules(`${code}\nexport {};\n`, corePath)).toContain("no-restricted-imports");
  });

  it.each([
    ["export const now = Date.now();", "no-restricted-globals"],
    ["export const now = performance.now();", "no-restricted-globals"],
    ["export const el = document.body;", "no-restricted-globals"],
    ["export const roll = Math.random();", "no-restricted-properties"],
  ])("fails lint for `%s`", async (code, rule) => {
    expect(await lintRules(`${code}\n`, corePath)).toContain(rule);
  });

  it("allows plain core code", async () => {
    expect(
      await lintRules(
        'import { createRandom } from "./random";\nexport const r = createRandom(1);\n',
        corePath,
      ),
    ).toEqual([]);
  });
});

describe("core tests stay at the seam", () => {
  const coreTestPath = "src/core/breach.test.ts";

  it.each([
    'import { TUNABLES } from "./tunables";',
    'import { createWorld } from "./index";',
    'import { createWorld } from "../core/world";',
  ])("fails lint when a core test imports past the public entry point: %s", async (code) => {
    expect(await lintRules(`${code}\nexport {};\n`, coreTestPath)).toContain(
      "no-restricted-imports",
    );
  });

  it("allows a core test to import the core's public entry point", async () => {
    const code =
      'import { expect, it } from "vitest";\nimport { createWorld } from ".";\nit("runs", () => expect(createWorld).toBeDefined());\n';
    expect(await lintRules(code, coreTestPath)).toEqual([]);
  });

  it("still keeps core tests pure", async () => {
    const code = 'import { App } from "../ui";\nexport { App };\n';
    expect(await lintRules(code, coreTestPath)).toContain("no-restricted-imports");
  });
});

describe("the pure story module (ADR 0014)", () => {
  const storyPath = "src/story/breach.ts";

  it.each([
    ['import { Application } from "pixi.js";', "pixi.js"],
    ['import { useState } from "react";', "react"],
    ['import { createRenderer } from "../renderer";', "the renderer module"],
    ['import { App } from "../ui";', "the ui module"],
    ['import { createWorld } from "../core/world";', "past the core's public entry point"],
    ['import { inertTraits } from "../../scripts/inert";', "the harness's scripts"],
  ])("fails lint when story imports %s (%s)", async (code) => {
    expect(await lintRules(`${code}\nexport {};\n`, storyPath)).toContain("no-restricted-imports");
  });

  it.each([
    ["export const now = Date.now();", "no-restricted-globals"],
    ["export const now = performance.now();", "no-restricted-globals"],
    ["export const el = document.body;", "no-restricted-globals"],
    ["export const roll = Math.random();", "no-restricted-properties"],
  ])("fails lint for `%s`", async (code, rule) => {
    expect(await lintRules(`${code}\n`, storyPath)).toContain(rule);
  });

  it("allows importing the core's public entry point", async () => {
    const code = 'import { createWorld } from "../core";\nexport { createWorld };\n';
    expect(await lintRules(code, storyPath)).toEqual([]);
  });

  it("allows importing its own files", async () => {
    const code = 'import { nicheOf } from "./niches";\nexport { nicheOf };\n';
    expect(await lintRules(code, storyPath)).toEqual([]);
  });

  it("allows its own tests to import its files directly", async () => {
    const code = 'import { nicheOf } from "./niches";\nexport { nicheOf };\n';
    expect(await lintRules(code, "src/story/fine.test.ts")).toEqual([]);
  });
});

describe("module seams", () => {
  it.each([
    ["the renderer imports story", 'import { nicheOf } from "../story";', "src/renderer/breach.ts"],
    [
      "a module imports past story's public entry point",
      'import { nicheOf } from "../story/niches";',
      "src/ui/breach.ts",
    ],
    [
      "the renderer imports past the core's public entry point",
      'import { createWorld } from "../core/world";',
      "src/renderer/breach.ts",
    ],
  ])("fails lint when %s: %s", async (_case, code, path) => {
    expect(await lintRules(`${code}\nexport {};\n`, path)).toContain("no-restricted-imports");
  });

  it("allows the ui to import story's public entry point", async () => {
    const code = 'import { nicheOf } from "../story";\nexport { nicheOf };\n';
    expect(await lintRules(code, "src/ui/fine.ts")).toEqual([]);
  });

  it("fails lint when a module imports past another's public entry point", async () => {
    const code = 'import { createWorld } from "../core/world";\nexport { createWorld };\n';
    expect(await lintRules(code, "src/ui/breach.ts")).toContain("no-restricted-imports");
  });

  it("allows imports through a module's public entry point", async () => {
    const code = 'import { createWorld } from "../core";\nexport { createWorld };\n';
    expect(await lintRules(code, "src/ui/fine.ts")).toEqual([]);
  });
});
