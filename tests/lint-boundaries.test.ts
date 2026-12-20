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

describe("module seams", () => {
  it("fails lint when a module imports past another's public entry point", async () => {
    const code = 'import { createWorld } from "../core/world";\nexport { createWorld };\n';
    expect(await lintRules(code, "src/ui/breach.ts")).toContain("no-restricted-imports");
  });

  it("allows imports through a module's public entry point", async () => {
    const code = 'import { createWorld } from "../core";\nexport { createWorld };\n';
    expect(await lintRules(code, "src/ui/fine.ts")).toEqual([]);
  });
});
