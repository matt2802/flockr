import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// Domain language stays exact (docs/coding-standards.md): code, tests, comments and harness
// output never use a word GLOSSARY.md lists under _Avoid_. The lists are read from the Glossary
// itself, so a new term or Avoid word needs no change here.

const ROOT = join(import.meta.dirname, "..");
const GLOSSARY = readFileSync(join(ROOT, "GLOSSARY.md"), "utf8");
const SOURCE_DIRECTORIES = ["src", "scripts", "tests"];
// This file names Avoid words in its fixtures and allowlist on purpose.
const THIS_FILE = "tests/glossary-avoid-words.test.ts";

/** Text that uses an Avoid word in a sense the Glossary doesn't mean, and why it may. */
interface Allowance {
  /** The allowed text, a global pattern: name the context too where the word alone is too broad. */
  readonly text: RegExp;
  /** The files it is allowed in, from the repository root; every source file when left out. */
  readonly files?: readonly string[];
  readonly reason: string;
}

const RENDERER = "src/renderer/index.ts";

// Words a few files use in another sense are allowed there; words used in many files are allowed
// only in a context that rules the avoided sense out, so that the avoided sense is still caught.
const ALLOWLIST: readonly Allowance[] = [
  // Names the language, the DOM, PixiJS or CSS defines, which can't be renamed.
  {
    text: /\bexport(?=\s+(?:const|let|function|interface|type|class|default|async|enum|\{|\*))/g,
    reason: "TypeScript's export keyword",
  },
  {
    text: /\btype(?=\s*[:=]|\s+[A-Z{])|(?<=\.)type\b/g,
    reason: "TypeScript's type keyword, an Action's type field and an input's type attribute",
  },
  { text: /\bMap(?=\s*[<(])|(?<=\.)map\b/g, reason: "JavaScript's Map and an array's map()" },
  {
    text: /\bwindow(?=\.)/g,
    reason: "the DOM's window global; avoided only for a Panel",
  },
  {
    text: /(?<=document\.)body\b/g,
    files: ["tests/lint-boundaries.test.ts"],
    reason: "the DOM's document.body",
  },
  {
    text: /\bno-restricted-globals\b/g,
    files: ["tests/lint-boundaries.test.ts"],
    reason: "an ESLint rule's name",
  },
  {
    text: /\bSprite\b/g,
    files: [
      RENDERER,
      "src/renderer/ground.ts",
      "src/renderer/obstacleLayer.ts",
      "src/renderer/thicket.ts",
    ],
    reason: "PixiJS's Sprite, which shows the trails and each baked Decoration texture",
  },
  { text: /\bcanvas\b/g, files: [RENDERER], reason: "the HTML canvas PixiJS draws on" },
  { text: /\bquality(?=:)/g, files: [RENDERER], reason: "an option of PixiJS's BlurFilter" },
  { text: /(?<=\.)create\b/g, files: [RENDERER], reason: "PixiJS's create()" },
  { text: /(?<=\.)add\b|"add"/g, files: [RENDERER], reason: "PixiJS's add() and add blend mode" },
  {
    text: /\bcursor(?=:)/g,
    files: ["src/ui/styles.ts", "src/ui/Panel.tsx"],
    reason: "CSS's cursor property",
  },
  {
    text: /\bstep\b/g,
    files: ["src/ui/EnvironmentPanel.tsx", "src/ui/ToolsPanel.tsx"],
    reason: "a range input's step attribute",
  },
  // Words the Glossary avoids in one sense only, used here in another.
  {
    text: /(?<!\b(?:each|every|per|next|this|last|one)\s+)\bturn\b(?!\s+rate\b)/gi,
    reason: "steering, as in Turning Circle, and 'in turn'; avoided for a Tick and in 'turn rate'",
  },
  {
    text: /\brange\b(?!\s+of\b)/gi,
    reason: "Sight range and a Trait's range; avoided for a Spread, as in 'the range of Diet'",
  },
  {
    text: /\bdisplay frames?\b/gi,
    reason: "a display frame (ADR 0002); avoided only for a Tick",
  },
  {
    text: /\bframe\b/gi,
    files: [
      RENDERER,
      "src/renderer/frameRate.ts",
      "src/renderer/frameRate.test.ts",
      "src/ui/App.tsx",
    ],
    reason: "outside the core every frame is a display frame (ADR 0002); avoided only for a Tick",
  },
  {
    text: /(?<!\bSpecies\s+(?:is|was|are|were)\s+)\bdead\b(?!\s+Species\b)/gi,
    reason: "a dead Boid, as Carcass says, and 'dead ahead'; avoided for an Extinct Species",
  },
  {
    text: /\bstate\b/g,
    files: ["src/core/random.ts"],
    reason: "the random generator's state; avoided only for a Drive",
  },
  {
    text: /\bcreate\b(?!\s+(?:\w+\s+){0,2}Boids?\b)/gi,
    files: ["src/ui/SpeciesPanel.tsx"],
    reason: "creating a Species, as Seed says; avoided for Spawning Boids",
  },
  {
    text: /\badd\b(?!\s+(?:\w+\s+){0,2}Boids?\b)/gi,
    reason: "the verb, as Bite says (Bites add up); avoided for Spawning Boids",
  },
  { text: /\bSpawning\b/g, reason: "the Spawn term, capitalised; avoided only for Reproduction" },
  { text: /\bin step\b/gi, reason: "the idiom 'in step with'; avoided only for a Tick" },
  {
    text: /\beach step\b/gi,
    reason: "each flockmate Alarm passes through, as Alarm says; avoided only for a Tick",
  },
  { text: /\bhalf-li(?:fe|ves)\b/gi, reason: "how fast Alarm fades; avoided only for Health" },
  { text: /\bscenario tests?\b/gi, reason: "a kind of test; avoided only for the Sandbox" },
  { text: /\bself-defence\b/gi, reason: "Biting back (ADR 0006); avoided only for Toughness" },
  { text: /\bFlocking Rule weight\b/gi, reason: "the Glossary's own name, in Trait" },
];

describe("Glossary Avoid words", () => {
  it("are found in source that uses one", () => {
    const source = "// A tough Boid grows armour.\n";
    expect(findAvoidWords(source, avoidWords(GLOSSARY))).toEqual([
      { line: 1, word: "armour", term: "Toughness" },
    ]);
  });

  it("match whole words and phrases, in any case", () => {
    const source = [
      "// Armoured Boids sip from Drainage.",
      'it("a Bite takes HIT',
      '  POINTS", () => {});',
      "const drain = 1;",
    ].join("\n");
    expect(findAvoidWords(source, avoidWords(GLOSSARY))).toEqual([
      { line: 2, word: "HIT\n  POINTS", term: "Health" },
      { line: 4, word: "drain", term: "Upkeep" },
    ]);
  });

  it("are read from every _Avoid_ list in the Glossary", () => {
    const words = avoidWords(GLOSSARY);
    expect(words).toContainEqual({ word: "Map", term: "World" });
    expect(words).toContainEqual({ word: "Generation", term: "Lineage Depth" });
    expect(words).toContainEqual({ word: "interaction matrix", term: "Food Web" });
    expect(words).toContainEqual({ word: "Tails", term: "Trails" });
  });

  it("skip a word the Glossary qualifies with the sense to avoid, since only judgement can tell", () => {
    // Mouthful lists "Bite (that wounds a live Boid)": Bite is a term in its own right.
    const words = avoidWords(GLOSSARY);
    expect(words.filter(({ word }) => /^(Bite|Seed|lineage)\b/.test(word))).toEqual([]);
    expect(findAvoidWords("// One Bite of a Seed's lineage.\n", words)).toEqual([]);
  });

  it("skip text an allowance names, and only that text", () => {
    const allowance = { text: /\bexport\b/g, reason: "TypeScript's keyword" };
    const source = "export const code = 1; // Export it as a Species Code.\n";
    expect(findAvoidWords(source, avoidWords(GLOSSARY), [allowance])).toEqual([
      { line: 1, word: "Export", term: "Species Code" },
    ]);
  });
});

describe("The allowlist", () => {
  const words = avoidWords(GLOSSARY);

  it.each([
    ["// Speciation leaves a dead Species behind.", "dead", "Extinct"],
    ["// The Species was dead by then.", "dead", "Extinct"],
    ["// Click to create Boids of a Species.", "create", "Spawn"],
    ["// Add 20 Boids where the pointer is.", "Add", "Spawn"],
    ["// Mass slows its turn rate.", "turn rate", "Turning Circle"],
    ["// Every turn, the Boids move.", "turn", "Tick"],
    ["// Each Food type feeds a Diet.", "Food type", "Diet"],
    ["// Draw the Map's edges.", "Map", "World"],
    ["// Export it to share the Species.", "Export", "Species Code"],
    ["// The range of Diet among its Boids.", "range", "Spread"],
    ["// Each frame the World advances.", "frame", "Tick"],
    ["// Hunger is a state.", "state", "Drive"],
    ["// Collapse the window to its title bar.", "window", "Panel"],
  ])("still catches the avoided sense: %s", (source, word, term) => {
    expect(findAvoidWords(source, words, allowancesFor("src/core/example.ts"))).toEqual([
      { line: 1, word, term },
    ]);
  });
});

describe("Source, scripts and tests", () => {
  const words = avoidWords(GLOSSARY);

  it("use no Glossary Avoid word outside the allowlist", () => {
    const uses = sourceFiles().flatMap((file) =>
      findAvoidWords(read(file), words, allowancesFor(file)).map(
        ({ line, word, term }) => `${file}:${line} "${word}" (use ${term})`,
      ),
    );
    expect(uses).toEqual([]);
  });

  it.each(ALLOWLIST.map((allowance) => [allowance.reason, allowance] as const))(
    "still need each allowance: %s",
    (_, allowance) => {
      const files = allowance.files ?? sourceFiles();
      expect(files.some((file) => new RegExp(allowance.text).test(read(file)))).toBe(true);
    },
  );
});

/** A word `GLOSSARY.md` lists under _Avoid_, and the term it lists it for. */
interface AvoidWord {
  readonly word: string;
  readonly term: string;
}

/** A use of an Avoid word: its line, the text as written there, and the term to use instead. */
interface AvoidWordMatch {
  readonly line: number;
  readonly word: string;
  readonly term: string;
}

/** Every word in every `_Avoid_:` list of `glossary`, with the term whose entry lists it. */
function avoidWords(glossary: string): AvoidWord[] {
  const words: AvoidWord[] = [];
  let term = "";
  for (const line of glossary.split("\n")) {
    const definition = /^\*\*(.+)\*\*:$/.exec(line);
    if (definition?.[1]) term = definition[1].replaceAll("**", "");
    const list = /^_Avoid_:(.*)$/.exec(line)?.[1];
    if (list === undefined) continue;
    for (const entry of list.split(",")) {
      const word = entry.trim();
      // "Bite (that wounds a live Boid)" names a sense to avoid, and only judgement can tell senses.
      if (word && !word.includes("(")) words.push({ word, term });
    }
  }
  return words;
}

/**
 * Every whole-word, case-insensitive use in `source` of one of `words`. A word inside a longer
 * phrase that is also found, such as "hit" in "hit points", counts only as the phrase.
 */
function findAvoidWords(
  source: string,
  words: readonly AvoidWord[],
  allowances: readonly Allowance[] = [],
): AvoidWordMatch[] {
  for (const { text } of allowances) {
    // Blank allowed text out, keeping line breaks so line numbers still hold.
    source = source.replace(new RegExp(text), (allowed) => allowed.replace(/[^\n]/g, " "));
  }
  const found: { start: number; end: number; term: string }[] = [];
  for (const { word, term } of words) {
    const pattern = new RegExp(`\\b${word.split(/\s+/).map(escapeRegExp).join("\\s+")}\\b`, "gi");
    for (const { index, 0: text } of source.matchAll(pattern)) {
      found.push({ start: index, end: index + text.length, term });
    }
  }
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const matches: AvoidWordMatch[] = [];
  let coveredTo = 0;
  for (const { start, end, term } of found) {
    if (start < coveredTo) continue;
    coveredTo = end;
    const line = source.slice(0, start).split("\n").length;
    matches.push({ line, word: source.slice(start, end), term });
  }
  return matches;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The allowances that apply in `file`. */
function allowancesFor(file: string): Allowance[] {
  return ALLOWLIST.filter(({ files }) => files === undefined || files.includes(file));
}

/** Every file under the source directories, from the repository root. */
function sourceFiles(): string[] {
  return SOURCE_DIRECTORIES.flatMap((directory) =>
    readdirSync(join(ROOT, directory), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => relative(ROOT, join(entry.parentPath, entry.name))),
  )
    .filter((file) => file !== THIS_FILE)
    .sort();
}

function read(file: string): string {
  return readFileSync(join(ROOT, file), "utf8");
}
